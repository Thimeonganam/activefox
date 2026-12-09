// Chạy:  node --test functions/test/webchat.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const w = require('../lib/webchat');

// Firestore giả: collection().doc() + runTransaction (đủ cho webchat.js)
function fakeDb() {
  const store = new Map();
  const ref = (path) => ({ path });
  return {
    store,
    collection: (c) => ({ doc: (id) => ref(`${c}/${id}`) }),
    runTransaction: async (fn) => fn({
      get: async (r) => ({ exists: store.has(r.path), data: () => ({ ...store.get(r.path) }) }),
      set: (r, data, opts) => { store.set(r.path, opts && opts.merge ? { ...(store.get(r.path) || {}), ...data } : { ...data }); },
    }),
  };
}

const SID = 'abcdefghijklmnop1234';
const NOW = Date.UTC(2026, 10, 12, 3);
const body = (over = {}) => ({ sessionId: SID, message: 'Tập thử bao nhiêu tiền?', consent: { data: true, version: '2026-11-02' }, page: 'https://activefox.vn/', ...over });
function deps(over = {}) {
  const calls = { fox: [], leads: [] };
  return {
    calls,
    d: {
      db: over.db || fakeDb(), now: () => NOW, dailyCap: over.dailyCap,
      foxmateChat: async (a) => { calls.fox.push(a); return over.fox ?? { reply: 'Dạ tập thử 200.000đ ạ.', handoff: false, leadSaved: false }; },
      saveLead: async (doc) => { if (over.saveFail) throw new Error('firestore down'); calls.leads.push(doc); },
    },
  };
}

test('originAllowed: activefox.vn, www, kênh xem thử và địa chỉ mặc định của đúng project; còn lại bị chặn', () => {
  const o = { allowed: ['https://activefox.vn', 'https://www.activefox.vn'], projectId: 'project-fd90e58a-0f88-4e35-885' };
  for (const ok of ['https://activefox.vn', 'https://www.activefox.vn', 'https://project-fd90e58a-0f88-4e35-885.web.app',
    'https://project-fd90e58a-0f88-4e35-885--foxmate-chat-abc123.web.app', 'https://project-fd90e58a-0f88-4e35-885.firebaseapp.com']) {
    assert.equal(w.originAllowed(ok, o), true, ok);
  }
  for (const bad of ['', undefined, 'http://activefox.vn', 'https://activefox.vn.evil.com', 'https://evil.com',
    'https://other-project--x.web.app', 'https://project-fd90e58a-0f88-4e35-885.evil.com', 'https://evilproject-fd90e58a-0f88-4e35-885.web.app']) {
    assert.equal(w.originAllowed(bad, o), false, String(bad));
  }
});

test('cleanMessage: bỏ ký tự điều khiển, gọn khoảng trắng, cắt 500, không phải chuỗi thì rỗng', () => {
  assert.equal(w.cleanMessage('  xin\u0000  chào\u0007  '), 'xin chào');
  assert.equal(w.cleanMessage('a'.repeat(900)).length, 500);
  assert.equal(w.cleanMessage(42), '');
  assert.equal(w.cleanMessage('   '), '');
  assert.equal(w.cleanMessage('dòng 1\ndòng 2'), 'dòng 1\ndòng 2');
});

test('ipHash: băm, không lộ IP, cùng IP cùng mã', () => {
  const h = w.ipHash({ headers: { 'x-forwarded-for': '1.2.3.4, 10.0.0.1' } });
  assert.equal(h, w.ipHash({ headers: { 'x-forwarded-for': '1.2.3.4' } }));
  assert.notEqual(h, w.ipHash({ headers: { 'x-forwarded-for': '1.2.3.5' } }));
  assert.ok(!h.includes('1.2.3.4'));
});

test('chat thường: gọi FoxMate với conversationId web:<phiên>, trả reply; không lộ lead/SĐT ra trình duyệt', async () => {
  const { d, calls } = deps();
  const r = await w.handleChat({ body: body(), ip: 'ip1', deps: d });
  assert.deepEqual(r, { status: 200, body: { reply: 'Dạ tập thử 200.000đ ạ.', handoff: false, leadSaved: false } });
  assert.deepEqual(calls.fox, [{ conversationId: `web:${SID}`, message: 'Tập thử bao nhiêu tiền?' }]);
});

test('thiếu đồng ý / phiên sai / tin rỗng -> 400 và KHÔNG gọi FoxMate, không trừ hạn mức', async () => {
  const { d, calls } = deps();
  for (const b of [body({ consent: { data: false } }), body({ consent: undefined }), body({ sessionId: 'ngan' }), body({ message: '  ' }), body({ message: 5 })]) {
    assert.equal((await w.handleChat({ body: b, ip: 'ip1', deps: d })).status, 400);
  }
  assert.equal(calls.fox.length, 0);
  assert.equal(d.db.store.size, 0);
});

test('lead: ghi vào registrations đúng hình dạng form, kèm bằng chứng đồng ý; marketing KHÔNG tự tick', async () => {
  const { d, calls } = deps({ fox: { reply: 'Dạ em ghi nhận ạ', handoff: false, leadSaved: true, lead: { name: 'Lan', phone: '0901234567', note: 'Tập thử Group' } } });
  const r = await w.handleChat({
    body: body({ utm: { source: 'facebook', campaign: 'tet' } }), ip: 'ip1', deps: d,
  });
  assert.equal(r.body.leadSaved, true);
  assert.ok(!JSON.stringify(r.body).includes('0901234567'));
  assert.equal(calls.leads.length, 1);
  assert.deepEqual(calls.leads[0], {
    timestamp: calls.leads[0].timestamp, name: 'Lan', phone: '0901234567', service: 'Tư vấn qua chatbot', classInterest: 'Tập thử Group',
    branch: 'Chưa chọn chi nhánh', source: 'Chatbot FoxMate (website)', pageUrl: 'https://activefox.vn/',
    utmSource: 'facebook', utmMedium: 'Chatbot', utmCampaign: 'tet', utmTerm: '', utmContent: '',
    consentData: 'Có', consentMarketing: 'Không', consentPolicyVersion: '2026-11-02',
  });
});

test('ghi lead lỗi: khách vẫn nhận được trả lời (lỗi chỉ ghi log để CSKH nhập tay)', async () => {
  const { d } = deps({ saveFail: true, fox: { reply: 'Dạ em ghi nhận ạ', handoff: false, leadSaved: true, lead: { name: 'Lan', phone: '0901234567', note: '' } } });
  const r = await w.handleChat({ body: body(), ip: 'ip1', deps: d });
  assert.equal(r.status, 200);
  assert.equal(r.body.reply, 'Dạ em ghi nhận ạ');
});

test('handoff: chuyển tiếp cờ để widget mời gọi hotline/Zalo', async () => {
  const { d } = deps({ fox: { reply: 'Dạ em xin phép chuyển...', handoff: true, leadSaved: false } });
  const r = await w.handleChat({ body: body(), ip: 'ip1', deps: d });
  assert.equal(r.body.handoff, true);
});

test('FoxMate lỗi hoặc degraded (hết hạn mức AI) -> 503 "busy", không đưa câu của bot cho khách', async () => {
  const { d } = deps({ fox: { reply: 'Hệ thống quá tải', handoff: false, leadSaved: false, degraded: true } });
  assert.deepEqual(await w.handleChat({ body: body(), ip: 'ip1', deps: d }), { status: 503, body: { error: 'busy' } });
  const bad = deps();
  bad.d.foxmateChat = async () => { throw new Error('FoxMate http 502'); };
  assert.equal((await w.handleChat({ body: body(), ip: 'ip1', deps: bad.d })).status, 503);
});

test('hạn mức phiên: tin thứ 31 của cùng phiên bị chặn (reason session)', async () => {
  const { d } = deps();
  for (let i = 0; i < w.SESSION_LIMIT; i++) {
    // đổi IP mỗi lần để không chạm trần IP
    assert.equal((await w.handleChat({ body: body(), ip: `ip${i}`, deps: d })).status, 200, `tin ${i + 1}`);
  }
  const r = await w.handleChat({ body: body(), ip: 'ipX', deps: d });
  assert.deepEqual(r, { status: 429, body: { error: 'limit', reason: 'session' } });
});

test('hạn mức IP: một IP mở nhiều phiên vẫn bị chặn sau 40 tin/giờ', async () => {
  const { d } = deps();
  for (let i = 0; i < w.IP_HOURLY_LIMIT; i++) {
    const sid = `session${String(i).padStart(12, '0')}`;
    assert.equal((await w.handleChat({ body: body({ sessionId: sid }), ip: 'same-ip', deps: d })).status, 200);
  }
  const r = await w.handleChat({ body: body({ sessionId: 'sessionNEWNEWNEW0000' }), ip: 'same-ip', deps: d });
  assert.deepEqual(r.body, { error: 'limit', reason: 'ip' });
});

test('trần ngày: hết thì mọi khách bị chặn (reason daily), và tin bị chặn KHÔNG trừ hạn mức', async () => {
  const { d, calls } = deps({ dailyCap: 3 });
  for (let i = 0; i < 3; i++) assert.equal((await w.handleChat({ body: body({ sessionId: `session${String(i).padStart(12, '0')}` }), ip: `ip${i}`, deps: d })).status, 200);
  const blocked = await w.handleChat({ body: body({ sessionId: 'sessionZZZZZZZZ0000' }), ip: 'ipZ', deps: d });
  assert.deepEqual(blocked.body, { error: 'limit', reason: 'daily' });
  assert.equal(calls.fox.length, 3);
  assert.equal(d.db.store.get(`webchat_quota/d_${w.dayKey(NOW)}`).count, 3);
  assert.equal(d.db.store.has('webchat_quota/s_sessionZZZZZZZZ0000'), false);
});
