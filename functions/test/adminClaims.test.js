const assert = require('node:assert/strict');
const { syncAdminClaims } = require('../lib/adminClaims');

// Firestore giả: collection admins gồm a1, a2, a3
const db = { collection: (name) => { assert.equal(name, 'admins'); return { get: async () => ({ docs: ['a1', 'a2', 'a3'].map((id) => ({ id })) }) }; } };

function fakeAuth(users) {
  const set = [];
  return {
    set,
    getUser: async (uid) => { if (!users[uid]) { const e = new Error('nf'); e.code = 'auth/user-not-found'; throw e; } return { uid, customClaims: users[uid].claims }; },
    setCustomUserClaims: async (uid, claims) => { set.push([uid, claims]); users[uid].claims = claims || undefined; },
    listUsers: async () => ({ users: Object.entries(users).map(([uid, u]) => ({ uid, customClaims: u.claims })), pageToken: undefined }),
  };
}

(async () => {
  const users = {
    a1: { claims: undefined },                       // chưa có claim -> cấp
    a2: { claims: { cmsAdmin: true } },              // đã có -> giữ nguyên
    // a3: không tồn tại trong Auth -> ghi nhận thiếu
    old: { claims: { cmsAdmin: true, role: 'x' } },  // đã bị xóa khỏi admins -> gỡ claim, giữ claim khác
    old2: { claims: { cmsAdmin: true } },            // gỡ hết -> null
    other: { claims: { role: 'y' } },                // không liên quan -> không đụng
  };
  const auth = fakeAuth(users);
  const r = await syncAdminClaims({ db, auth });
  assert.deepEqual(r, { admins: 3, granted: 1, alreadyOk: 1, revoked: 2, missingUsers: ['a3'] });
  assert.deepEqual(users.a1.claims, { cmsAdmin: true });
  assert.deepEqual(users.old.claims, { role: 'x' });
  assert.equal(users.old2.claims, undefined);
  assert.deepEqual(users.other.claims, { role: 'y' });

  // chạy lại lần nữa: không còn gì để đổi
  const r2 = await syncAdminClaims({ db, auth });
  assert.equal(r2.granted, 0);
  assert.equal(r2.revoked, 0);
  console.log('adminClaims.test.js OK');
})();
