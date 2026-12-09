const { google } = require('googleapis');
const { Timestamp } = require('firebase-admin/firestore');
const agg = require('./aggregate');

const AI_SOURCES = ['chatgpt', 'openai', 'perplexity', 'gemini', 'copilot', 'claude'];

const pad = (n) => String(n).padStart(2, '0');
// Ngày theo giờ Việt Nam (UTC+7), dạng YYYY-MM-DD, cộng/trừ offset ngày.
function vnDate(offsetDays = 0) {
  const d = new Date(Date.now() + 7 * 3600 * 1000 + offsetDays * 86400 * 1000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

// Search Console trễ ~2-3 ngày: kết thúc kỳ ở hôm nay-3 để số liệu đã ổn định.
function periods() {
  const end = vnDate(-3);
  const curStart = vnDate(-3 - 27);
  const prevEnd = vnDate(-3 - 28);
  const prevStart = vnDate(-3 - 55);
  return { cur: { start: curStart, end }, prev: { start: prevStart, end: prevEnd } };
}

async function pickSite(sc) {
  const { data } = await sc.sites.list();
  const sites = (data.siteEntry || []).filter(
    (s) => /activefox\.vn/.test(s.siteUrl) && s.permissionLevel !== 'siteUnverifiedUser'
  );
  if (!sites.length) {
    throw new Error('Service account chưa được thêm vào Search Console (không thấy thuộc tính activefox.vn nào).');
  }
  // Ưu tiên thuộc tính Tên miền (gồm cả www lẫn không www).
  return (sites.find((s) => s.siteUrl.startsWith('sc-domain:')) || sites[0]).siteUrl;
}

async function gscQuery(sc, siteUrl, body) {
  const rows = [];
  const pageSize = 25000;
  for (let startRow = 0; ; startRow += pageSize) {
    const { data } = await sc.searchanalytics.query({
      siteUrl,
      requestBody: { dataState: 'final', ...body, rowLimit: pageSize, startRow },
    });
    const got = data.rows || [];
    rows.push(...got);
    if (got.length < pageSize || rows.length >= 100000) break;
  }
  return rows;
}

const blogFilter = [{ filters: [{ dimension: 'page', operator: 'contains', expression: '/blog/' }] }];

async function pullGsc(auth, per) {
  const sc = google.searchconsole({ version: 'v1', auth });
  const siteUrl = await pickSite(sc);
  const [curPages, prevPages, queryRows, totalsCur, totalsPrev, daily] = await Promise.all([
    gscQuery(sc, siteUrl, { startDate: per.cur.start, endDate: per.cur.end, dimensions: ['page'], dimensionFilterGroups: blogFilter }),
    gscQuery(sc, siteUrl, { startDate: per.prev.start, endDate: per.prev.end, dimensions: ['page'], dimensionFilterGroups: blogFilter }),
    gscQuery(sc, siteUrl, { startDate: per.cur.start, endDate: per.cur.end, dimensions: ['page', 'query'], dimensionFilterGroups: blogFilter }),
    gscQuery(sc, siteUrl, { startDate: per.cur.start, endDate: per.cur.end, dimensionFilterGroups: blogFilter }),
    gscQuery(sc, siteUrl, { startDate: per.prev.start, endDate: per.prev.end, dimensionFilterGroups: blogFilter }),
    gscQuery(sc, siteUrl, { startDate: vnDate(-3 - 89), endDate: per.cur.end, dimensions: ['date'], dimensionFilterGroups: blogFilter }),
  ]);
  const tot = (rows) => {
    const r = rows[0] || {};
    return { clicks: r.clicks || 0, impressions: r.impressions || 0, ctr: r.ctr || 0, position: r.position || 0 };
  };
  return {
    siteUrl,
    gscCur: agg.gscByPath(curPages),
    gscPrev: agg.gscByPath(prevPages),
    queries: agg.topQueriesByPath(queryRows, 5),
    totals: { cur: tot(totalsCur), prev: tot(totalsPrev) },
    daily: daily.map((r) => ({ date: r.keys[0], clicks: r.clicks || 0, impressions: r.impressions || 0 })).sort((a, b) => a.date.localeCompare(b.date)),
  };
}

async function pullGa(auth, propertyId, per) {
  const ga = google.analyticsdata({ version: 'v1beta', auth });
  const property = `properties/${propertyId}`;
  const dateRanges = [
    { startDate: per.cur.start, endDate: per.cur.end, name: 'current' },
    { startDate: per.prev.start, endDate: per.prev.end, name: 'previous' },
  ];
  const pageReport = await ga.properties.runReport({
    property,
    requestBody: {
      dateRanges,
      dimensions: [{ name: 'pagePath' }],
      metrics: [{ name: 'sessions' }, { name: 'engagedSessions' }, { name: 'userEngagementDuration' }, { name: 'screenPageViews' }],
      dimensionFilter: { filter: { fieldName: 'pagePath', stringFilter: { matchType: 'BEGINS_WITH', value: '/blog/' } } },
      limit: 10000,
    },
  });
  const aiReport = await ga.properties.runReport({
    property,
    requestBody: {
      dateRanges,
      dimensions: [{ name: 'landingPage' }],
      metrics: [{ name: 'sessions' }],
      dimensionFilter: {
        filter: { fieldName: 'sessionSource', stringFilter: { matchType: 'PARTIAL_REGEXP', value: AI_SOURCES.join('|'), caseSensitive: false } },
      },
      limit: 10000,
    },
  });
  // Truy cập tự nhiên (Organic Search) vào các bài blog theo ngày, 90 ngày gần nhất.
  // GA4 có lịch sử dài hơn Search Console (Search Console chỉ có dữ liệu từ lúc thuộc tính được thêm).
  const dailyReport = await ga.properties.runReport({
    property,
    requestBody: {
      dateRanges: [{ startDate: vnDate(-90), endDate: vnDate(-1) }],
      dimensions: [{ name: 'date' }],
      metrics: [{ name: 'sessions' }],
      dimensionFilter: {
        andGroup: {
          expressions: [
            { filter: { fieldName: 'pagePath', stringFilter: { matchType: 'BEGINS_WITH', value: '/blog/' } } },
            { filter: { fieldName: 'sessionDefaultChannelGroup', stringFilter: { matchType: 'EXACT', value: 'Organic Search' } } },
          ],
        },
      },
      limit: 1000,
    },
  });
  const gaDaily = (dailyReport.data.rows || [])
    .map((r) => {
      const d = r.dimensionValues[0].value; // YYYYMMDD
      return { date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, sessions: Number(r.metricValues[0].value) || 0 };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  // Khi có 2 dateRanges, GA4 thêm dimension 'dateRange' vào cuối dimensionValues.
  const ga4 = agg.gaByPath(pageReport.data.rows);
  const ai = agg.aiSessionsByPath(aiReport.data.rows);
  return { gaCur: ga4.current, gaPrev: ga4.previous, aiCur: ai.byPath.current, aiPrev: ai.byPath.previous, aiTotal: ai.total, gaDaily };
}

async function pullLeads(db, per) {
  const fromMs = Date.parse(`${per.prev.start}T00:00:00+07:00`);
  const toMs = Date.parse(`${per.cur.end}T23:59:59+07:00`) + 1000;
  const snap = await db.collection('registrations').where('createdAt', '>=', Timestamp.fromMillis(fromMs)).get();
  const leads = [];
  snap.forEach((d) => {
    const x = d.data();
    const ts = x.createdAt && x.createdAt.toMillis ? x.createdAt.toMillis() : 0;
    leads.push({ pageUrl: x.pageUrl || '', ts });
  });
  const curFrom = Date.parse(`${per.cur.start}T00:00:00+07:00`);
  return {
    cur: agg.leadsByBlogPath(leads, curFrom, toMs),
    prev: agg.leadsByBlogPath(leads, fromMs, curFrom),
  };
}


// ---- Dữ liệu theo ngày (180 ngày) cho dashboard chọn khoảng thời gian ----
const DAILY_DAYS = 180;
const DOC_LIMIT = 850000; // giới hạn document Firestore 1MiB, chừa dư

function dateList(endStr, days) {
  const [y, m, d] = endStr.split('-').map(Number);
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const t = new Date(Date.UTC(y, m - 1, d - i));
    out.push(`${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`);
  }
  return out;
}

async function gaRunAll(ga, property, requestBody) {
  const rows = [];
  const limit = 100000;
  for (let offset = 0; ; offset += limit) {
    const { data } = await ga.properties.runReport({ property, requestBody: { ...requestBody, limit, offset } });
    const got = data.rows || [];
    rows.push(...got);
    if (got.length < limit || rows.length >= 500000) break;
  }
  return rows;
}

const blogPathFilter = { filter: { fieldName: 'pagePath', stringFilter: { matchType: 'BEGINS_WITH', value: '/blog/' } } };

async function pullDailyAll({ auth, siteUrl, propertyId, db, queries, errors }) {
  const end = vnDate(-2); // lùi 2 ngày: dữ liệu Search Console gần như đủ
  const start = vnDate(-2 - (DAILY_DAYS - 1));
  const dateRanges = [{ startDate: start, endDate: end }];
  const property = `properties/${propertyId}`;

  const safe = async (source, fn) => {
    try { return await fn(); } catch (e) { errors.push({ source, message: String(e.message || e) }); return null; }
  };

  const gscRows = siteUrl
    ? await safe('searchConsole', async () => {
        const sc = google.searchconsole({ version: 'v1', auth });
        return gscQuery(sc, siteUrl, { startDate: start, endDate: end, dimensions: ['date', 'page'], dimensionFilterGroups: blogFilter, dataState: 'all' });
      })
    : null;

  const ga = google.analyticsdata({ version: 'v1beta', auth });
  const gaPageRows = await safe('analytics', () =>
    gaRunAll(ga, property, {
      dateRanges, dimensions: [{ name: 'date' }, { name: 'pagePath' }],
      metrics: [{ name: 'sessions' }, { name: 'userEngagementDuration' }], dimensionFilter: blogPathFilter,
    }));
  const gaAiRows = await safe('analytics', () =>
    gaRunAll(ga, property, {
      dateRanges, dimensions: [{ name: 'date' }, { name: 'landingPage' }], metrics: [{ name: 'sessions' }],
      dimensionFilter: { filter: { fieldName: 'sessionSource', stringFilter: { matchType: 'PARTIAL_REGEXP', value: AI_SOURCES.join('|'), caseSensitive: false } } },
    }));
  const gaChannelRows = await safe('analytics', () =>
    gaRunAll(ga, property, {
      dateRanges, dimensions: [{ name: 'date' }, { name: 'sessionDefaultChannelGroup' }], metrics: [{ name: 'sessions' }],
      dimensionFilter: blogPathFilter,
    }));

  const leadsRaw = await safe('leads', async () => {
    const fromMs = Date.parse(`${start}T00:00:00+07:00`);
    const snap = await db.collection('registrations').where('createdAt', '>=', Timestamp.fromMillis(fromMs)).get();
    const out = [];
    snap.forEach((d) => {
      const x = d.data();
      out.push({ pageUrl: x.pageUrl || '', ts: x.createdAt && x.createdAt.toMillis ? x.createdAt.toMillis() : 0 });
    });
    return out;
  });

  const queryObj = {};
  if (queries) for (const [path, list] of queries) queryObj[path] = list;

  let days = DAILY_DAYS;
  let doc;
  for (;;) {
    const d = agg.buildDaily({
      dates: dateList(end, days), gscRows, gaPageRows, gaAiRows, gaChannelRows, leads: leadsRaw,
    });
    doc = { generatedAt: Date.now(), siteUrl, range: { start: d.dates[0], end }, ...d, queries: queryObj, queriesRange: periods().cur, errors };
    if (JSON.stringify(doc).length <= DOC_LIMIT || days <= 60) break;
    days -= 30; // quá lớn: rút ngắn lịch sử
  }
  await db.collection('seoStats').doc('daily').set(doc);
  return { days, pages: Object.keys(doc.pages).length };
}

// ---- Số liệu "người dùng" kiểu Google Analytics: thiết bị, địa lý, nguồn, người dùng mới/cũ... ----
const AUDIENCE_DIMS = [
  { key: 'device', dim: 'deviceCategory', top: 6 },
  { key: 'os', dim: 'operatingSystem', top: 8 },
  { key: 'browser', dim: 'browser', top: 8 },
  { key: 'country', dim: 'country', top: 15 },
  { key: 'city', dim: 'city', top: 20 },
  { key: 'source', dim: 'sessionSourceMedium', top: 15 },
  { key: 'newret', dim: 'newVsReturning', top: 4 },
  { key: 'language', dim: 'language', top: 8 },
  { key: 'events', dim: 'eventName', top: 15, metric: 'eventCount' },
  { key: 'keyEvents', dim: 'eventName', top: 10, metric: 'keyEvents' },
];
const TOTAL_METRICS = ['sessions', 'totalUsers', 'newUsers', 'engagedSessions', 'userEngagementDuration', 'screenPageViews', 'eventCount'];
const TOTAL_NAMES = ['sessions', 'users', 'newUsers', 'engaged', 'engSec', 'views', 'events'];

async function pullAudience({ auth, propertyId, db, errors }) {
  const end = vnDate(-2);
  const dates = dateList(end, DAILY_DAYS);
  const dateRanges = [{ startDate: dates[0], endDate: end }];
  const property = `properties/${propertyId}`;
  const ga = google.analyticsdata({ version: 'v1beta', auth });
  const scopes = {};

  for (const scope of ['blog', 'site']) {
    const dimensionFilter = scope === 'blog' ? blogPathFilter : undefined;
    const out = {};
    const run = async (label, req) => {
      try {
        return await gaRunAll(ga, property, { dateRanges, ...(dimensionFilter ? { dimensionFilter } : {}), ...req });
      } catch (e) {
        errors.push({ source: `analytics:${scope}:${label}`, message: String(e.message || e) });
        return null;
      }
    };
    const totalsRows = await run('totals', { dimensions: [{ name: 'date' }], metrics: TOTAL_METRICS.map((name) => ({ name })) });
    out.totals = agg.buildTotals(totalsRows, dates, TOTAL_NAMES);
    for (const d of AUDIENCE_DIMS) {
      const rows = await run(d.key, { dimensions: [{ name: 'date' }, { name: d.dim }], metrics: [{ name: d.metric || 'sessions' }] });
      out[d.key] = agg.buildBreakdown(rows, dates, d.top);
    }
    if (scope === 'site') {
      const rows = await run('landing', { dimensions: [{ name: 'date' }, { name: 'landingPage' }], metrics: [{ name: 'sessions' }] });
      out.landing = agg.buildBreakdown(rows, dates, 30);
      // Tất cả các trang của website: lượt xem, phiên, thời gian tương tác theo ngày
      const pageRows = await run('pages', {
        dimensions: [{ name: 'date' }, { name: 'pagePath' }],
        metrics: [{ name: 'screenPageViews' }, { name: 'sessions' }, { name: 'userEngagementDuration' }],
      });
      out.pages = agg.buildMulti(pageRows, dates, 60, ['v', 's', 'e']);
    }
    // Giờ trong ngày x thứ trong tuần (28 và 90 ngày gần nhất)
    out.heat = {};
    for (const [key, days] of [['p28', 28], ['p90', 90]]) {
      try {
        const { data } = await ga.properties.runReport({
          property,
          requestBody: {
            dateRanges: [{ startDate: vnDate(-days), endDate: vnDate(-1) }],
            ...(dimensionFilter ? { dimensionFilter } : {}),
            dimensions: [{ name: 'dayOfWeek' }, { name: 'hour' }], metrics: [{ name: 'sessions' }], limit: 200,
          },
        });
        out.heat[key] = agg.buildHeat(data.rows);
      } catch (e) {
        errors.push({ source: `analytics:${scope}:heat`, message: String(e.message || e) });
      }
    }
    scopes[scope] = out;
  }

  // ---- Nhân khẩu học (cần bật Google Signals trong Analytics; Google ẩn số liệu quá ít) ----
  const extra = {};
  try {
    const dr = [{ startDate: vnDate(-90), endDate: vnDate(-1) }];
    const kv = async (dim, top) => {
      const { data } = await ga.properties.runReport({ property, requestBody: { dateRanges: dr, dimensions: [{ name: dim }], metrics: [{ name: 'activeUsers' }], limit: 100 } });
      return agg.buildKv(data.rows, top);
    };
    extra.demo = { range: { start: dr[0].startDate, end: dr[0].endDate }, age: await kv('userAgeBracket', 8), gender: await kv('userGender', 4), interests: await kv('brandingInterest', 10) };
  } catch (e) {
    errors.push({ source: 'analytics:demo', message: String(e.message || e) });
  }

  // ---- Phễu chuyển đổi (v1alpha) ----
  // Trường pagePath không dùng được trong bước phễu, nên thử lần lượt các trường được hỗ trợ.
  try {
    // Thư viện googleapis chưa có hàm runFunnelReport nên gọi thẳng REST (v1alpha) bằng cùng danh tính của function.
    const client = await auth.getClient();
    const ev = (eventName) => ({ funnelEventFilter: { eventName } });
    const stepsFor = (attempt) => [
      { name: 'Vào website', filterExpression: ev('session_start') },
      {
        name: attempt.field ? 'Xem trang dịch vụ / bộ môn' : 'Xem trang',
        filterExpression: attempt.field
          ? { andGroup: { expressions: [ev('page_view'), { funnelFieldFilter: { fieldName: attempt.field, stringFilter: { matchType: 'PARTIAL_REGEXP', value: attempt.value } } }] } }
          : ev('page_view'),
      },
      { name: 'Bắt đầu điền form', filterExpression: ev('form_start') },
      { name: 'Gửi form đăng ký', filterExpression: ev('form_submit') },
    ];
    const attempts = [
      { field: 'pageLocation', value: 'activefox\.vn/(dich-vu|bo-mon)' },
      { field: 'unifiedPagePathScreen', value: '^/(dich-vu|bo-mon)' },
      { field: null, value: null },
    ];
    let funnel = null;
    let lastError = null;
    for (const attempt of attempts) {
      try {
        const steps = stepsFor(attempt);
        const result = {};
        for (const [key, days] of [['p28', 28], ['p90', 90]]) {
          const { data } = await client.request({
            url: `https://analyticsdata.googleapis.com/v1alpha/${property}:runFunnelReport`,
            method: 'POST',
            data: { dateRanges: [{ startDate: vnDate(-days), endDate: vnDate(-1) }], funnel: { steps } },
          });
          const byStep = new Map((data.funnelTable?.rows || []).map((r) => [r.dimensionValues[0].value, Number(r.metricValues[0].value) || 0]));
          result[key] = steps.map((st, k) => ({ name: st.name, users: byStep.get(`${k + 1}. ${st.name}`) ?? byStep.get(st.name) ?? 0 }));
        }
        funnel = result;
        break;
      } catch (e) {
        lastError = e;
      }
    }
    if (funnel) extra.funnel = funnel;
    else errors.push({ source: 'analytics:funnel', message: String((lastError && lastError.message) || lastError) });
  } catch (e) {
    errors.push({ source: 'analytics:funnel', message: String(e.message || e) });
  }

  // ---- Giữ chân người dùng theo tuần (8 nhóm tuần gần nhất) ----
  try {
    const cohorts = Array.from({ length: 8 }, (_, k) => {
      const endOff = -2 - (7 - k) * 7;
      return { name: vnDate(endOff - 6), dimension: 'firstSessionDate', dateRange: { startDate: vnDate(endOff - 6), endDate: vnDate(endOff) } };
    });
    const { data } = await ga.properties.runReport({
      property,
      requestBody: {
        cohortSpec: { cohorts, cohortsRange: { granularity: 'WEEKLY', startOffset: 0, endOffset: 7 } },
        dimensions: [{ name: 'cohort' }, { name: 'cohortNthWeek' }], metrics: [{ name: 'cohortActiveUsers' }],
      },
    });
    extra.retention = agg.buildRetention(data.rows, cohorts.map((c) => c.name));
  } catch (e) {
    errors.push({ source: 'analytics:retention', message: String(e.message || e) });
  }

  let doc = { generatedAt: Date.now(), dates, scopes, ...extra };
  if (JSON.stringify(doc).length > DOC_LIMIT) {
    // quá lớn: bỏ bớt thành phố và số trang cho vừa giới hạn Firestore (1MiB)
    for (const sc of Object.values(scopes)) { delete sc.city; }
    if (scopes.site.pages) scopes.site.pages = Object.fromEntries(Object.entries(scopes.site.pages).slice(0, 30));
    doc = { generatedAt: Date.now(), dates, scopes, ...extra };
  }
  await db.collection('seoStats').doc('audience').set(doc);
  return { scopes: Object.keys(scopes), bytes: JSON.stringify(doc).length };
}

// Gợi ý việc cần làm: phân tích 28 ngày truy vấn x trang từ Search Console.
async function pullInsights({ auth, siteUrl, db, errors }) {
  if (!siteUrl) return null;
  const per = periods();
  try {
    const sc = google.searchconsole({ version: 'v1', auth });
    const rows = await gscQuery(sc, siteUrl, { startDate: per.cur.start, endDate: per.cur.end, dimensions: ['query', 'page'] });
    const insights = agg.buildInsights(rows);
    await db.collection('seoStats').doc('insights').set({ generatedAt: Date.now(), range: per.cur, siteUrl, rowsAnalyzed: rows.length, ...insights });
    return { rows: rows.length, ctr: insights.ctr.length, push: insights.push.length, gaps: insights.gaps.length, cannibal: insights.cannibal.length };
  } catch (e) {
    errors.push({ source: 'insights', message: String(e.message || e) });
    return null;
  }
}

// Thời gian thực (30 phút gần nhất) — gọi trực tiếp, không lưu.
async function runRealtime({ propertyId }) {
  const auth = new google.auth.GoogleAuth({ scopes: ['https://www.googleapis.com/auth/analytics.readonly'] });
  const ga = google.analyticsdata({ version: 'v1beta', auth });
  const property = `properties/${propertyId}`;
  const rt = async (dimension, limit) => {
    const { data } = await ga.properties.runRealtimeReport({
      property,
      requestBody: {
        ...(dimension ? { dimensions: [{ name: dimension }] } : {}),
        metrics: [{ name: 'activeUsers' }], limit,
        ...(dimension && dimension !== 'minutesAgo' ? { orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }] } : {}),
      },
    });
    return data.rows || [];
  };
  const kv = (rows) => rows.map((r) => ({ name: r.dimensionValues[0].value || '(không xác định)', users: Number(r.metricValues[0].value) || 0 }));
  const [total, minutes, pages, countries, devices, cities] = await Promise.all([
    rt(null, 1), rt('minutesAgo', 30), rt('unifiedScreenName', 10), rt('country', 8), rt('deviceCategory', 5), rt('city', 8),
  ]);
  const perMinute = new Array(30).fill(0);
  for (const r of minutes) perMinute[Number(r.dimensionValues[0].value)] = Number(r.metricValues[0].value) || 0;
  return {
    at: Date.now(),
    activeUsers: total[0] ? Number(total[0].metricValues[0].value) || 0 : 0,
    perMinute, // [0] = phút hiện tại, [29] = 29 phút trước
    pages: kv(pages), countries: kv(countries), devices: kv(devices), cities: kv(cities),
  };
}

async function runSync({ db, propertyId }) {
  const per = periods();
  const auth = new google.auth.GoogleAuth({
    scopes: ['https://www.googleapis.com/auth/webmasters.readonly', 'https://www.googleapis.com/auth/analytics.readonly'],
  });
  const errors = [];

  let gsc = null;
  try { gsc = await pullGsc(auth, per); } catch (e) { errors.push({ source: 'searchConsole', message: String(e.message || e) }); }
  let gaData = null;
  try { gaData = await pullGa(auth, propertyId, per); } catch (e) { errors.push({ source: 'analytics', message: String(e.message || e) }); }
  let leads = null;
  try { leads = await pullLeads(db, per); } catch (e) { errors.push({ source: 'leads', message: String(e.message || e) }); }

  const empty = new Map();
  const pages = agg.buildPages({
    gscCur: gsc ? gsc.gscCur : empty,
    gscPrev: gsc ? gsc.gscPrev : empty,
    queries: gsc ? gsc.queries : empty,
    gaCur: gaData ? gaData.gaCur : empty,
    gaPrev: gaData ? gaData.gaPrev : empty,
    aiCur: gaData ? gaData.aiCur : empty,
    aiPrev: gaData ? gaData.aiPrev : empty,
    leadsCur: leads ? leads.cur.byPath : empty,
    leadsPrev: leads ? leads.prev.byPath : empty,
  });

  const doc = {
    generatedAt: Date.now(),
    periods: per,
    siteUrl: gsc ? gsc.siteUrl : null,
    totals: {
      gsc: gsc ? gsc.totals : null,
      aiSessions: gaData ? gaData.aiTotal : null,
      leads: leads ? { total: leads.cur.total, fromBlog: leads.cur.fromBlog, prevTotal: leads.prev.total, prevFromBlog: leads.prev.fromBlog } : null,
    },
    daily: gsc ? gsc.daily : [],
    dailyGa: gaData ? gaData.gaDaily : [],
    pages,
    errors,
  };
  await db.collection('seoStats').doc('latest').set(doc);
  let dailyInfo = null;
  try {
    dailyInfo = await pullDailyAll({ auth, siteUrl: gsc ? gsc.siteUrl : null, propertyId, db, queries: gsc ? gsc.queries : null, errors });
  } catch (e) {
    errors.push({ source: 'daily', message: String(e.message || e) });
  }
  let audienceInfo = null;
  try {
    audienceInfo = await pullAudience({ auth, propertyId, db, errors });
  } catch (e) {
    errors.push({ source: 'audience', message: String(e.message || e) });
  }
  const insightsInfo = await pullInsights({ auth, siteUrl: gsc ? gsc.siteUrl : null, db, errors });
  // errors có thể được bổ sung sau khi đã ghi: cập nhật lại bản daily để dashboard hiện đủ cảnh báo
  try { await db.collection('seoStats').doc('daily').set({ errors }, { merge: true }); } catch (_) { /* bỏ qua */ }
  return { pages: pages.length, daily: dailyInfo, audience: audienceInfo, insights: insightsInfo, errors };
}

module.exports = { runSync, runRealtime, periods };
