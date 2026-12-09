const assert = require('node:assert/strict');
const a = require('../lib/aggregate');

// toPath: bỏ host (www/apex), query, hash, dấu / cuối; gộp www và không www về một path
assert.equal(a.toPath('https://www.activefox.vn/blog/zone-2-la-gi/'), '/blog/zone-2-la-gi');
assert.equal(a.toPath('https://activefox.vn/blog/zone-2-la-gi?utm_source=x#h'), '/blog/zone-2-la-gi');
assert.equal(a.toPath('/blog/a'), '/blog/a');
assert.equal(a.toPath('https://www.activefox.vn/'), '/');

// GSC: gộp www/apex, vị trí tính trọng số theo impressions, bỏ trang không phải blog
const g = a.gscByPath([
  { keys: ['https://www.activefox.vn/blog/a'], clicks: 10, impressions: 100, position: 5 },
  { keys: ['https://activefox.vn/blog/a'], clicks: 5, impressions: 300, position: 9 },
  { keys: ['https://www.activefox.vn/dich-vu/gym'], clicks: 99, impressions: 999, position: 1 },
]);
assert.equal(g.size, 1);
const ga = g.get('/blog/a');
assert.equal(ga.clicks, 15);
assert.equal(ga.impressions, 400);
assert.equal(Math.round(ga.position * 100) / 100, 8); // (5*100 + 9*300)/400
assert.equal(Math.round(ga.ctr * 10000) / 10000, 0.0375);

// Từ khóa: top theo clicks, tối đa N
const q = a.topQueriesByPath(
  [
    { keys: ['https://www.activefox.vn/blog/a', 'zone 2'], clicks: 3, impressions: 50, position: 4 },
    { keys: ['https://www.activefox.vn/blog/a', 'nhịp tim'], clicks: 8, impressions: 80, position: 6 },
    { keys: ['https://www.activefox.vn/blog/a', 'chạy bộ'], clicks: 1, impressions: 10, position: 12 },
  ],
  2
);
assert.deepEqual(q.get('/blog/a').map((x) => x.query), ['nhịp tim', 'zone 2']);

// GA4 + AI
const rowsGa = [
  { dimensionValues: [{ value: '/blog/a/' }, { value: 'current' }], metricValues: [{ value: '100' }, { value: '60' }, { value: '3000' }, { value: '150' }] },
  { dimensionValues: [{ value: '/blog/a' }, { value: 'previous' }], metricValues: [{ value: '50' }, { value: '20' }, { value: '500' }, { value: '70' }] },
  { dimensionValues: [{ value: '/dich-vu/gym' }, { value: 'current' }], metricValues: [{ value: '9' }, { value: '9' }, { value: '9' }, { value: '9' }] },
];
const gaAgg = a.gaByPath(rowsGa);
assert.equal(gaAgg.current.get('/blog/a').sessions, 100);
assert.equal(gaAgg.current.has('/dich-vu/gym'), false);
const ai = a.aiSessionsByPath([
  { dimensionValues: [{ value: '/blog/a' }, { value: 'current' }], metricValues: [{ value: '7' }] },
  { dimensionValues: [{ value: '/' }, { value: 'current' }], metricValues: [{ value: '2' }] },
  { dimensionValues: [{ value: '/blog/a' }, { value: 'previous' }], metricValues: [{ value: '1' }] },
]);
assert.equal(ai.total.current, 9);
assert.equal(ai.byPath.current.get('/blog/a'), 7);

// Leads: tính theo landing page + khoảng thời gian
const L = a.leadsByBlogPath(
  [
    { pageUrl: 'https://www.activefox.vn/blog/a?utm_source=x', ts: 1000 },
    { pageUrl: 'https://www.activefox.vn/', ts: 1500 },
    { pageUrl: 'https://www.activefox.vn/blog/a', ts: 9000 },
  ],
  0,
  5000
);
assert.equal(L.total, 2);
assert.equal(L.fromBlog, 1);
assert.equal(L.byPath.get('/blog/a'), 1);

// Xu hướng
assert.equal(a.trendOf(20, 10), 'up');
assert.equal(a.trendOf(5, 10), 'down');
assert.equal(a.trendOf(10, 10), 'flat');
assert.equal(a.trendOf(3, 0), 'new');
assert.equal(a.trendOf(0, 0), 'none');

// buildPages: ghép nguồn, sắp theo clicks
const pages = a.buildPages({
  gscCur: g, gscPrev: new Map(), queries: q,
  gaCur: gaAgg.current, gaPrev: gaAgg.previous,
  aiCur: ai.byPath.current, aiPrev: ai.byPath.previous,
  leadsCur: L.byPath, leadsPrev: new Map(),
});
assert.equal(pages.length, 1);
assert.equal(pages[0].slug, 'a');
assert.equal(pages[0].ga.engagementRate, 0.6);
assert.equal(pages[0].ga.avgEngagementSec, 30);
assert.equal(pages[0].leads, 1);
assert.equal(pages[0].trend, 'new');

console.log('aggregate: tất cả test đạt');

// ---- buildDaily ----
const dd = a.buildDaily({
  dates: ['2026-11-01', '2026-11-02', '2026-11-03'],
  gscRows: [
    { keys: ['2026-11-01', 'https://www.activefox.vn/blog/a'], clicks: 2, impressions: 100, position: 5 },
    { keys: ['2026-11-01', 'https://activefox.vn/blog/a'], clicks: 1, impressions: 300, position: 9 },
    { keys: ['2026-11-03', 'https://www.activefox.vn/dich-vu'], clicks: 9, impressions: 9, position: 1 },
  ],
  gaPageRows: [
    { dimensionValues: [{ value: '20261102' }, { value: '/blog/a/' }], metricValues: [{ value: '10' }, { value: '300' }] },
    { dimensionValues: [{ value: '20260901' }, { value: '/blog/a' }], metricValues: [{ value: '99' }, { value: '9' }] },
  ],
  gaAiRows: [{ dimensionValues: [{ value: '20261103' }, { value: '/blog/b' }], metricValues: [{ value: '4' }] }],
  gaChannelRows: [
    { dimensionValues: [{ value: '20261101' }, { value: 'Organic Search' }], metricValues: [{ value: '7' }] },
    { dimensionValues: [{ value: '20261102' }, { value: 'Direct' }], metricValues: [{ value: '2' }] },
  ],
  leads: [
    { pageUrl: 'https://www.activefox.vn/blog/a?utm=1', ts: Date.parse('2026-11-02T10:00:00+07:00') },
    { pageUrl: 'https://www.activefox.vn/', ts: Date.parse('2026-11-03T23:30:00+07:00') },
  ],
});
assert.deepEqual(Object.keys(dd.pages).sort(), ['/blog/a', '/blog/b']);
assert.deepEqual(dd.pages['/blog/a'].c, [3, 0, 0]);
assert.deepEqual(dd.pages['/blog/a'].i, [400, 0, 0]);
assert.equal(dd.pages['/blog/a'].p[0], 8); // (5*100 + 9*300)/400
assert.deepEqual(dd.pages['/blog/a'].s, [0, 10, 0]);
assert.deepEqual(dd.pages['/blog/a'].e, [0, 300, 0]);
assert.deepEqual(dd.pages['/blog/b'].a, [0, 0, 4]);
assert.deepEqual(dd.pages['/blog/a'].l, [0, 1, 0]);
assert.deepEqual(dd.leadsAll, [0, 1, 1]);
assert.deepEqual(dd.channels['Organic Search'], [7, 0, 0]);
console.log('buildDaily: đạt');

// ---- buildBreakdown / buildTotals ----
const bd = a.buildBreakdown([
  { dimensionValues: [{ value: '20261101' }, { value: 'mobile' }], metricValues: [{ value: '8' }] },
  { dimensionValues: [{ value: '20261102' }, { value: 'mobile' }], metricValues: [{ value: '2' }] },
  { dimensionValues: [{ value: '20261101' }, { value: 'desktop' }], metricValues: [{ value: '3' }] },
  { dimensionValues: [{ value: '20261101' }, { value: 'tablet' }], metricValues: [{ value: '1' }] },
  { dimensionValues: [{ value: '20261101' }, { value: '(not set)' }], metricValues: [{ value: '1' }] },
  { dimensionValues: [{ value: '20250101' }, { value: 'mobile' }], metricValues: [{ value: '99' }] },
], ['2026-11-01', '2026-11-02'], 2);
assert.deepEqual(Object.keys(bd), ['mobile', 'desktop', 'Khác']);
assert.deepEqual(bd.mobile, [8, 2]);
assert.deepEqual(bd['Khác'], [2, 0]); // tablet 1 + (không xác định) 1 gộp vào Khác
const tt = a.buildTotals([
  { dimensionValues: [{ value: '20261102' }], metricValues: [{ value: '5' }, { value: '2' }] },
  { dimensionValues: [{ value: '20261102' }], metricValues: [{ value: '1' }, { value: '1' }] },
], ['2026-11-01', '2026-11-02'], ['sessions', 'users']);
assert.deepEqual(tt.sessions, [0, 6]);
assert.deepEqual(tt.users, [0, 3]);
console.log('breakdown/totals: đạt');

// ---- buildMulti / buildHeat / buildKv / buildRetention ----
const mu = a.buildMulti([
  { dimensionValues: [{ value: '20261101' }, { value: '/a' }], metricValues: [{ value: '5' }, { value: '2' }] },
  { dimensionValues: [{ value: '20261102' }, { value: '/a' }], metricValues: [{ value: '1' }, { value: '1' }] },
  { dimensionValues: [{ value: '20261101' }, { value: '/b' }], metricValues: [{ value: '9' }, { value: '4' }] },
  { dimensionValues: [{ value: '20261101' }, { value: '/c' }], metricValues: [{ value: '1' }, { value: '1' }] },
], ['2026-11-01', '2026-11-02'], 2, ['v', 's']);
assert.deepEqual(Object.keys(mu), ['/b', '/a']);
assert.deepEqual(mu['/a'].v, [5, 1]);
assert.deepEqual(mu['/a'].s, [2, 1]);
const hm = a.buildHeat([
  { dimensionValues: [{ value: '1' }, { value: '09' }], metricValues: [{ value: '4' }] },
  { dimensionValues: [{ value: '1' }, { value: '09' }], metricValues: [{ value: '2' }] },
  { dimensionValues: [{ value: '0' }, { value: '23' }], metricValues: [{ value: '7' }] },
]);
assert.equal(hm[1][9], 6);
assert.equal(hm[0][23], 7);
assert.equal(hm.length, 7);
const kv = a.buildKv([
  { dimensionValues: [{ value: '25-34' }], metricValues: [{ value: '10' }] },
  { dimensionValues: [{ value: '(not set)' }], metricValues: [{ value: '99' }] },
  { dimensionValues: [{ value: '18-24' }], metricValues: [{ value: '4' }] },
], 5);
assert.deepEqual(Object.keys(kv), ['25-34', '18-24']);
const rt = a.buildRetention([
  { dimensionValues: [{ value: 'T1' }, { value: '0000' }], metricValues: [{ value: '100' }] },
  { dimensionValues: [{ value: 'T1' }, { value: '0001' }], metricValues: [{ value: '40' }] },
  { dimensionValues: [{ value: 'T2' }, { value: '0000' }], metricValues: [{ value: '50' }] },
], ['T1', 'T2']);
assert.equal(rt[0].size, 100);
assert.equal(rt[0].weeks[1], 40);
assert.equal(rt[1].weeks[1], null);
console.log('multi/heat/kv/retention: đạt');

// ---- buildInsights ----
const W = 'https://www.activefox.vn';
const ins = a.buildInsights([
  // CTR thấp dù hạng 3 (kỳ vọng 10%, thực tế 2%)
  { keys: ['massage thể thao', `${W}/blog/massage-the-thao-la-gi`], clicks: 4, impressions: 200, position: 3 },
  // Hạng 14, nhiều hiển thị -> đẩy lên trang 1
  { keys: ['zone 2 là gì', `${W}/blog/zone-2-la-gi`], clicks: 1, impressions: 300, position: 14 },
  // Khoảng trống: chỉ trang chủ xếp hạng, không có bài blog
  { keys: ['phục hồi sau chạy bộ', `${W}/`], clicks: 0, impressions: 90, position: 18 },
  // Từ khóa thương hiệu: bỏ qua
  { keys: ['active fox sala', `${W}/`], clicks: 50, impressions: 60, position: 1 },
  // Hai bài tranh nhau một từ khóa
  { keys: ['hyrox là gì', `${W}/blog/hyrox-la-gi`], clicks: 20, impressions: 400, position: 5 },
  { keys: ['hyrox là gì', `${W}/blog/bai-tap-hyrox-cho-nguoi-moi`], clicks: 6, impressions: 250, position: 9 },
  // CTR tốt: không gợi ý
  { keys: ['vo2 max', `${W}/blog/vo2-max-la-gi`], clicks: 60, impressions: 200, position: 3 },
]);
assert.equal(ins.ctr.length, 1);
assert.equal(ins.ctr[0].query, 'massage thể thao');
assert.equal(ins.ctr[0].potential, Math.round(200 * (0.1 - 0.02)));
assert.equal(ins.push.length, 1);
assert.equal(ins.push[0].page, '/blog/zone-2-la-gi');
assert.equal(ins.gaps.length, 1);
assert.equal(ins.gaps[0].query, 'phục hồi sau chạy bộ');
assert.equal(ins.gaps[0].hasBlog, false);
assert.equal(ins.cannibal.length, 1);
assert.equal(ins.cannibal[0].pages.length, 2);
assert.equal(a.expectedCtr(1), 0.28);
assert.equal(a.expectedCtr(15), 0.01);
console.log('buildInsights: đạt');
