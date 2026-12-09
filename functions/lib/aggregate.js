// Gom dữ liệu Search Console / GA4 / leads thành một bản ghi theo từng bài blog.
// Tách riêng thành hàm thuần để test được mà không cần gọi API.

const BLOG_PREFIX = '/blog/';

// URL bất kỳ -> đường dẫn chuẩn (không host, không query/hash, không dấu / cuối).
function toPath(url) {
  if (!url) return '';
  let p = String(url);
  try {
    p = new URL(p, 'https://www.activefox.vn').pathname;
  } catch (_) {
    p = p.split('?')[0].split('#')[0];
  }
  p = decodeURIComponent(p);
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p;
}

const slugOf = (path) => (path.startsWith(BLOG_PREFIX) ? path.slice(BLOG_PREFIX.length) : '');

function emptyGsc() {
  return { clicks: 0, impressions: 0, posSum: 0 };
}

// rows: [{ keys:[pageUrl,...], clicks, impressions, position }] -> Map<path, {clicks, impressions, position}>
function gscByPath(rows) {
  const acc = new Map();
  for (const r of rows || []) {
    const path = toPath(r.keys[0]);
    if (!path.startsWith(BLOG_PREFIX)) continue;
    const a = acc.get(path) || emptyGsc();
    a.clicks += r.clicks || 0;
    a.impressions += r.impressions || 0;
    a.posSum += (r.position || 0) * (r.impressions || 0); // trọng số theo lượt hiển thị
    acc.set(path, a);
  }
  const out = new Map();
  for (const [path, a] of acc) {
    out.set(path, {
      clicks: a.clicks,
      impressions: a.impressions,
      ctr: a.impressions ? a.clicks / a.impressions : 0,
      position: a.impressions ? a.posSum / a.impressions : 0,
    });
  }
  return out;
}

// rows có keys [pageUrl, query] -> Map<path, [{query, clicks, impressions, position}]> top N theo clicks
function topQueriesByPath(rows, limit = 5) {
  const by = new Map();
  for (const r of rows || []) {
    const path = toPath(r.keys[0]);
    if (!path.startsWith(BLOG_PREFIX)) continue;
    const q = r.keys[1];
    const list = by.get(path) || new Map();
    const cur = list.get(q) || { query: q, clicks: 0, impressions: 0, posSum: 0 };
    cur.clicks += r.clicks || 0;
    cur.impressions += r.impressions || 0;
    cur.posSum += (r.position || 0) * (r.impressions || 0);
    list.set(q, cur);
    by.set(path, list);
  }
  const out = new Map();
  for (const [path, list] of by) {
    const arr = [...list.values()]
      .map((q) => ({
        query: q.query,
        clicks: q.clicks,
        impressions: q.impressions,
        position: q.impressions ? Math.round((q.posSum / q.impressions) * 10) / 10 : 0,
      }))
      .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
      .slice(0, limit);
    out.set(path, arr);
  }
  return out;
}

// GA4 rows: dimensionValues[0]=pagePath, [1]=dateRange (current|previous); metricValues theo thứ tự metrics
function gaByPath(rows) {
  const out = { current: new Map(), previous: new Map() };
  for (const r of rows || []) {
    const path = toPath(r.dimensionValues[0].value);
    const range = r.dimensionValues[1].value; // 'current' | 'previous'
    if (!out[range] || !path.startsWith(BLOG_PREFIX)) continue;
    const m = r.metricValues.map((v) => Number(v.value) || 0);
    const a = out[range].get(path) || { sessions: 0, engagedSessions: 0, engagementSec: 0, views: 0 };
    a.sessions += m[0];
    a.engagedSessions += m[1];
    a.engagementSec += m[2];
    a.views += m[3];
    out[range].set(path, a);
  }
  return out;
}

// Phiên từ công cụ AI: rows dimensionValues[0]=landingPage, [1]=dateRange, metric[0]=sessions
function aiSessionsByPath(rows) {
  const out = { current: new Map(), previous: new Map() };
  let totalCurrent = 0;
  let totalPrevious = 0;
  for (const r of rows || []) {
    const path = toPath(r.dimensionValues[0].value);
    const range = r.dimensionValues[1].value;
    const n = Number(r.metricValues[0].value) || 0;
    if (range === 'current') totalCurrent += n;
    else if (range === 'previous') totalPrevious += n;
    if (!out[range]) continue;
    out[range].set(path, (out[range].get(path) || 0) + n);
  }
  return { byPath: out, total: { current: totalCurrent, previous: totalPrevious } };
}

// leads: [{ pageUrl, ts(ms) }] -> Map<path, n> theo khoảng [from,to)
function leadsByBlogPath(leads, fromMs, toMs) {
  const out = new Map();
  let total = 0;
  let fromBlog = 0;
  for (const l of leads) {
    if (l.ts < fromMs || l.ts >= toMs) continue;
    total++;
    const path = toPath(l.pageUrl);
    if (!path.startsWith(BLOG_PREFIX)) continue;
    fromBlog++;
    out.set(path, (out.get(path) || 0) + 1);
  }
  return { byPath: out, total, fromBlog };
}

// Xu hướng: so clicks kỳ này với kỳ trước.
function trendOf(cur, prev) {
  if (!prev && !cur) return 'none';
  if (!prev && cur) return 'new';
  const d = (cur - prev) / prev;
  if (d >= 0.15) return 'up';
  if (d <= -0.15) return 'down';
  return 'flat';
}

function round(n, k = 1) {
  const f = 10 ** k;
  return Math.round(n * f) / f;
}

// Ghép mọi nguồn theo path. Trả danh sách bài + tổng.
function buildPages({ gscCur, gscPrev, queries, gaCur, gaPrev, aiCur, aiPrev, leadsCur, leadsPrev }) {
  const paths = new Set([
    ...gscCur.keys(), ...gscPrev.keys(), ...gaCur.keys(), ...gaPrev.keys(), ...leadsCur.keys(), ...leadsPrev.keys(),
  ]);
  const pages = [];
  for (const path of paths) {
    const gc = gscCur.get(path) || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    const gp = gscPrev.get(path) || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    const ac = gaCur.get(path) || { sessions: 0, engagedSessions: 0, engagementSec: 0, views: 0 };
    const ap = gaPrev.get(path) || { sessions: 0, engagedSessions: 0, engagementSec: 0, views: 0 };
    pages.push({
      path,
      slug: slugOf(path),
      gsc: {
        clicks: gc.clicks, impressions: gc.impressions, ctr: round(gc.ctr, 4), position: round(gc.position, 1),
        prevClicks: gp.clicks, prevImpressions: gp.impressions, prevPosition: round(gp.position, 1),
      },
      ga: {
        sessions: ac.sessions,
        prevSessions: ap.sessions,
        engagementRate: ac.sessions ? round(ac.engagedSessions / ac.sessions, 3) : 0,
        avgEngagementSec: ac.sessions ? Math.round(ac.engagementSec / ac.sessions) : 0,
        aiSessions: aiCur.get(path) || 0,
        prevAiSessions: aiPrev.get(path) || 0,
      },
      leads: leadsCur.get(path) || 0,
      prevLeads: leadsPrev.get(path) || 0,
      queries: queries.get(path) || [],
      trend: trendOf(gc.clicks, gp.clicks),
    });
  }
  pages.sort((a, b) => b.gsc.clicks - a.gsc.clicks || b.gsc.impressions - a.gsc.impressions);
  return pages;
}

// ---- Dữ liệu THEO NGÀY cho dashboard chọn khoảng thời gian tùy ý ----
const DAILY_KEYS = ['c', 'i', 'p', 's', 'e', 'a', 'l']; // clicks, impressions, position, sessions, engagementSec, ai, leads

function vnDay(ts) {
  const d = new Date(ts + 7 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

// dates: ['YYYY-MM-DD', ...]. Mọi chuỗi số trả về có cùng độ dài với dates.
function buildDaily({ dates, gscRows, gaPageRows, gaAiRows, gaChannelRows, leads }) {
  const idx = new Map(dates.map((d, i) => [d, i]));
  const n = dates.length;
  const pages = new Map();
  const slot = (path) => {
    let p = pages.get(path);
    if (!p) {
      p = {};
      for (const k of DAILY_KEYS) p[k] = new Array(n).fill(0);
      pages.set(path, p);
    }
    return p;
  };

  // GSC: keys = [date, pageUrl]
  for (const r of gscRows || []) {
    const i = idx.get(r.keys[0]);
    const path = toPath(r.keys[1]);
    if (i === undefined || !path.startsWith(BLOG_PREFIX)) continue;
    const p = slot(path);
    p.c[i] += r.clicks || 0;
    const prevImpr = p.i[i];
    const impr = r.impressions || 0;
    // vị trí trong ngày của trang = trung bình có trọng số theo hiển thị (gộp www/apex)
    p.p[i] = prevImpr + impr ? Math.round(((p.p[i] * prevImpr + (r.position || 0) * impr) / (prevImpr + impr)) * 10) / 10 : 0;
    p.i[i] = prevImpr + impr;
  }
  // GA: dimensionValues = [date(YYYYMMDD), pagePath]
  const gaDate = (v) => `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
  for (const r of gaPageRows || []) {
    const i = idx.get(gaDate(r.dimensionValues[0].value));
    const path = toPath(r.dimensionValues[1].value);
    if (i === undefined || !path.startsWith(BLOG_PREFIX)) continue;
    const p = slot(path);
    p.s[i] += Number(r.metricValues[0].value) || 0;
    p.e[i] += Number(r.metricValues[1].value) || 0;
  }
  for (const r of gaAiRows || []) {
    const i = idx.get(gaDate(r.dimensionValues[0].value));
    const path = toPath(r.dimensionValues[1].value);
    if (i === undefined || !path.startsWith(BLOG_PREFIX)) continue;
    slot(path).a[i] += Number(r.metricValues[0].value) || 0;
  }
  // Kênh: dimensionValues = [date, channelGroup]
  const channels = new Map();
  for (const r of gaChannelRows || []) {
    const i = idx.get(gaDate(r.dimensionValues[0].value));
    if (i === undefined) continue;
    const name = r.dimensionValues[1].value || '(khác)';
    if (!channels.has(name)) channels.set(name, new Array(n).fill(0));
    channels.get(name)[i] += Number(r.metricValues[0].value) || 0;
  }
  const topChannels = [...channels.entries()]
    .sort((a, b) => b[1].reduce((x, y) => x + y, 0) - a[1].reduce((x, y) => x + y, 0))
    .slice(0, 8);
  // Leads: [{pageUrl, ts}]
  const leadsAll = new Array(n).fill(0);
  for (const l of leads || []) {
    const i = idx.get(vnDay(l.ts));
    if (i === undefined) continue;
    leadsAll[i] += 1;
    const path = toPath(l.pageUrl);
    if (path.startsWith(BLOG_PREFIX)) slot(path).l[i] += 1;
  }
  // Bỏ các bài hoàn toàn không có số liệu nào.
  const out = {};
  for (const [path, p] of pages) {
    if (DAILY_KEYS.some((k) => p[k].some((v) => v))) out[path] = p;
  }
  return { dates, pages: out, channels: Object.fromEntries(topChannels), leadsAll };
}

// Gom báo cáo GA4 dạng [date, giá trị chiều] -> { tên: [số theo ngày] }, giữ top N theo tổng.
function buildBreakdown(rows, dates, topN, metricIdx = 0) {
  const idx = new Map(dates.map((d, i) => [d, i]));
  const n = dates.length;
  const acc = new Map();
  for (const r of rows || []) {
    const v = r.dimensionValues[0].value;
    const i = idx.get(`${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`);
    if (i === undefined) continue;
    let name = r.dimensionValues[1] ? r.dimensionValues[1].value : '(tất cả)';
    if (!name || name === '(not set)') name = '(không xác định)';
    if (!acc.has(name)) acc.set(name, new Array(n).fill(0));
    acc.get(name)[i] += Number(r.metricValues[metricIdx].value) || 0;
  }
  const total = (arr) => arr.reduce((x, y) => x + y, 0);
  const sorted = [...acc.entries()].sort((a, b) => total(b[1]) - total(a[1]));
  const top = sorted.slice(0, topN);
  const rest = sorted.slice(topN);
  const out = Object.fromEntries(top);
  if (rest.length) {
    const other = new Array(n).fill(0);
    for (const [, arr] of rest) arr.forEach((x, k) => { other[k] += x; });
    out['Khác'] = other;
  }
  return out;
}

// Chuỗi tổng theo ngày: mỗi metric một mảng. Tên metric theo thứ tự `names`.
function buildTotals(rows, dates, names) {
  const idx = new Map(dates.map((d, i) => [d, i]));
  const out = Object.fromEntries(names.map((nm) => [nm, new Array(dates.length).fill(0)]));
  for (const r of rows || []) {
    const v = r.dimensionValues[0].value;
    const i = idx.get(`${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`);
    if (i === undefined) continue;
    names.forEach((nm, m) => { out[nm][i] += Number(r.metricValues[m].value) || 0; });
  }
  return out;
}

// Nhiều chỉ số theo ngày cho từng giá trị chiều: rows [date, name] -> { name: { v:[], s:[], e:[] } }, top N theo chỉ số đầu.
function buildMulti(rows, dates, topN, keys) {
  const idx = new Map(dates.map((d, i) => [d, i]));
  const n = dates.length;
  const acc = new Map();
  for (const r of rows || []) {
    const v = r.dimensionValues[0].value;
    const i = idx.get(`${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`);
    if (i === undefined) continue;
    const name = r.dimensionValues[1].value;
    if (!acc.has(name)) acc.set(name, Object.fromEntries(keys.map((k) => [k, new Array(n).fill(0)])));
    const slot = acc.get(name);
    keys.forEach((k, m) => { slot[k][i] += Number(r.metricValues[m].value) || 0; });
  }
  const total = (o) => o[keys[0]].reduce((x, y) => x + y, 0);
  return Object.fromEntries([...acc.entries()].sort((a, b) => total(b[1]) - total(a[1])).slice(0, topN));
}

// Bản đồ nhiệt: rows [dayOfWeek(0=CN), hour] -> ma trận 7 x 24
function buildHeat(rows) {
  const m = Array.from({ length: 7 }, () => new Array(24).fill(0));
  for (const r of rows || []) {
    const d = Number(r.dimensionValues[0].value);
    const h = Number(r.dimensionValues[1].value);
    if (d >= 0 && d < 7 && h >= 0 && h < 24) m[d][h] += Number(r.metricValues[0].value) || 0;
  }
  return m;
}

// Một chiều đơn: rows [name] -> { name: số } top N, bỏ (not set)
function buildKv(rows, topN) {
  const acc = new Map();
  for (const r of rows || []) {
    const name = r.dimensionValues[0].value;
    if (!name || name === '(not set)' || name === 'unknown') continue;
    acc.set(name, (acc.get(name) || 0) + (Number(r.metricValues[0].value) || 0));
  }
  return Object.fromEntries([...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN));
}

// Giữ chân người dùng: rows [cohort, cohortNthWeek] metric cohortActiveUsers -> [{label, size, weeks:[]}]
function buildRetention(rows, cohortNames) {
  const by = new Map(cohortNames.map((nme) => [nme, new Array(8).fill(null)]));
  for (const r of rows || []) {
    const nme = r.dimensionValues[0].value;
    const w = Number(r.dimensionValues[1].value);
    if (!by.has(nme) || !(w >= 0 && w < 8)) continue;
    by.get(nme)[w] = Number(r.metricValues[0].value) || 0;
  }
  return cohortNames.map((label) => {
    const weeks = by.get(label);
    return { label, size: weeks[0] || 0, weeks };
  });
}

// ---- Gợi ý việc cần làm từ dữ liệu Search Console (query x trang) ----
const BRAND = /active\s*fox|activefox/i;
// CTR kỳ vọng theo vị trí (ước lượng chung của ngành), dùng để biết title/description có đang "kém hút" không.
const EXPECTED_CTR = [0.28, 0.15, 0.1, 0.07, 0.05, 0.04, 0.03, 0.025, 0.02, 0.018];
const expectedCtr = (pos) => (pos <= 10 ? EXPECTED_CTR[Math.max(0, Math.round(pos) - 1)] : pos <= 20 ? 0.01 : 0.004);

// rows: [{keys:[query, pageUrl], clicks, impressions, position}] trong 28 ngày.
function buildInsights(rows, opts = {}) {
  const top = opts.top || 30;
  const r1 = (n) => Math.round(n * 10) / 10;
  const queries = new Map(); // query -> { impr, clicks, pages: Map(path -> {impr, clicks, posW}) }
  for (const r of rows || []) {
    const query = String(r.keys[0] || '').trim().toLowerCase();
    const path = toPath(r.keys[1]);
    if (!query || !path) continue;
    let q = queries.get(query);
    if (!q) { q = { query, impr: 0, clicks: 0, pages: new Map() }; queries.set(query, q); }
    const impr = r.impressions || 0;
    q.impr += impr;
    q.clicks += r.clicks || 0;
    const pg = q.pages.get(path) || { path, impr: 0, clicks: 0, posW: 0 };
    pg.impr += impr;
    pg.clicks += r.clicks || 0;
    pg.posW += (r.position || 0) * impr;
    q.pages.set(path, pg);
  }
  const ctr = [], push = [], gaps = [], cannibal = [];
  for (const q of queries.values()) {
    if (BRAND.test(q.query)) continue;
    const pages = [...q.pages.values()].map((p) => ({ ...p, pos: p.impr ? p.posW / p.impr : 0, ctr: p.impr ? p.clicks / p.impr : 0 }));
    const blog = pages.filter((p) => p.path.startsWith(BLOG_PREFIX)).sort((a, b) => a.pos - b.pos);
    for (const p of blog) {
      const exp = expectedCtr(p.pos);
      if (p.pos <= 10 && p.impr >= 80 && p.ctr < exp / 1.4) {
        ctr.push({ query: q.query, page: p.path, impressions: p.impr, clicks: p.clicks, ctr: Math.round(p.ctr * 10000) / 10000, position: r1(p.pos), expectedCtr: exp, potential: Math.round(p.impr * (exp - p.ctr)) });
      } else if (p.pos > 10 && p.pos <= 25 && p.impr >= 60) {
        const gain = p.impr * (0.04 - p.ctr);
        if (gain > 0) push.push({ query: q.query, page: p.path, impressions: p.impr, clicks: p.clicks, ctr: Math.round(p.ctr * 10000) / 10000, position: r1(p.pos), potential: Math.round(gain) });
      }
    }
    // Khoảng trống nội dung: nhiều người tìm nhưng không có bài blog nào xếp hạng tốt
    const bestBlog = blog[0];
    if (q.impr >= 40 && (!bestBlog || bestBlog.pos > 25)) {
      const best = [...pages].sort((a, b) => a.pos - b.pos)[0];
      gaps.push({ query: q.query, impressions: q.impr, clicks: q.clicks, bestPosition: best ? r1(best.pos) : null, bestPage: best ? best.path : null, hasBlog: !!bestBlog, potential: Math.round(q.impr * 0.05) });
    }
    // Hai bài blog cùng tranh một từ khóa
    const blogImpr = blog.reduce((t, p) => t + p.impr, 0);
    const rivals = blog.filter((p) => p.impr >= 20 && p.impr >= blogImpr * 0.25);
    if (rivals.length >= 2 && blogImpr >= 60) {
      cannibal.push({ query: q.query, impressions: blogImpr, pages: rivals.map((p) => ({ page: p.path, impressions: p.impr, clicks: p.clicks, position: r1(p.pos) })) });
    }
  }
  const by = (k) => (a, b) => b[k] - a[k];
  return {
    ctr: ctr.sort(by('potential')).slice(0, top),
    push: push.sort(by('potential')).slice(0, top),
    gaps: gaps.sort(by('impressions')).slice(0, top),
    cannibal: cannibal.sort(by('impressions')).slice(0, 15),
    queriesSeen: queries.size,
  };
}

module.exports = {
  buildInsights, expectedCtr,
  buildMulti, buildHeat, buildKv, buildRetention,
  buildBreakdown, buildTotals,
  buildDaily, vnDay, toPath, slugOf, gscByPath, topQueriesByPath, gaByPath, aiSessionsByPath, leadsByBlogPath, trendOf, buildPages };
