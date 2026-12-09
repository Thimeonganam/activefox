// Đồng bộ danh sách admin của CMS (collection `admins` trong Firestore) sang custom claim `cmsAdmin`
// trên Firebase Auth. Storage Rules không đọc được Firestore có tên riêng, nhưng đọc được claim trong
// token đăng nhập, nên quyền tải ảnh dựa vào claim này. Nguồn sự thật duy nhất vẫn là collection `admins`:
// thêm/xóa document ở đó thì tối đa ~10 phút sau claim tự cập nhật theo (người dùng đăng nhập lại để nhận).

const CLAIM = 'cmsAdmin';

async function syncAdminClaims({ db, auth }) {
  const snap = await db.collection('admins').get();
  const adminUids = new Set(snap.docs.map((d) => d.id));
  const out = { admins: adminUids.size, granted: 0, alreadyOk: 0, revoked: 0, missingUsers: [] };

  // 1) Cấp claim cho mọi admin
  for (const uid of adminUids) {
    let user;
    try {
      user = await auth.getUser(uid);
    } catch (e) {
      if (e && e.code === 'auth/user-not-found') { out.missingUsers.push(uid); continue; }
      throw e;
    }
    const claims = user.customClaims || {};
    if (claims[CLAIM] === true) { out.alreadyOk++; continue; }
    await auth.setCustomUserClaims(uid, { ...claims, [CLAIM]: true });
    out.granted++;
  }

  // 2) Gỡ claim của ai không còn trong `admins` (quét toàn bộ user, phân trang 1000/lần)
  let pageToken;
  do {
    const page = await auth.listUsers(1000, pageToken);
    for (const u of page.users) {
      const claims = u.customClaims || {};
      if (claims[CLAIM] === true && !adminUids.has(u.uid)) {
        const { [CLAIM]: _removed, ...rest } = claims;
        await auth.setCustomUserClaims(u.uid, Object.keys(rest).length ? rest : null);
        out.revoked++;
      }
    }
    pageToken = page.pageToken;
  } while (pageToken);

  return out;
}

module.exports = { syncAdminClaims, CLAIM };
