const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { syncAdminClaims } = require('./lib/adminClaims');
const ssr = require('./lib/blogSsr');
const { runSync, runRealtime } = require('./lib/sync');

initializeApp();

// Cấu hình đọc từ functions/.env (không phải bí mật): database Firestore của website và GA4 property.
const DB_ID = process.env.FIRESTORE_DATABASE_ID || '(default)';
const GA4_PROPERTY_ID = process.env.GA4_PROPERTY_ID || '542593064';
// Phải là hằng số: đọc từ process.env lúc deploy sẽ ra undefined (.env nạp sau khi CLI phân tích code),
// khiến function chạy bằng tài khoản mặc định thay vì seo-reader (tài khoản đã được cấp quyền Search Console/GA).
const SERVICE_ACCOUNT = 'seo-reader@project-fd90e58a-0f88-4e35-885.iam.gserviceaccount.com';
const REGION = 'asia-southeast1';

const db = () => getFirestore(DB_ID);

const common = {
  region: REGION,
  timeoutSeconds: 300,
  memory: '512MiB',
  ...(SERVICE_ACCOUNT ? { serviceAccount: SERVICE_ACCOUNT } : {}),
};

// Mỗi ngày 03:00 giờ Việt Nam.
exports.syncSeoStats = onSchedule({ ...common, schedule: '0 3 * * *', timeZone: 'Asia/Ho_Chi_Minh' }, async () => {
  const r = await runSync({ db: db(), propertyId: GA4_PROPERTY_ID });
  console.log('syncSeoStats', JSON.stringify(r));
});

// Nút "Cập nhật ngay" trong CMS. Chỉ admin (có document admins/{uid}) mới gọi được.
exports.refreshSeoStats = onCall(common, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Cần đăng nhập.');
  const admin = await db().collection('admins').doc(request.auth.uid).get();
  if (!admin.exists) throw new HttpsError('permission-denied', 'Chỉ admin được cập nhật.');
  // Thời gian thực: không ghi gì, chỉ trả số liệu 30 phút gần nhất.
  if (request.data && request.data.mode === 'realtime') return runRealtime({ propertyId: GA4_PROPERTY_ID });
  const result = await runSync({ db: db(), propertyId: GA4_PROPERTY_ID });
  console.log('refreshSeoStats', JSON.stringify({ pages: result.pages, daily: result.daily, audience: result.audience, insights: result.insights, errors: result.errors }));
  return result;
});

// Mỗi 10 phút: đồng bộ collection `admins` -> custom claim `cmsAdmin` (Storage Rules dùng claim này để cho
// admin tải ảnh). Cố ý KHÔNG dùng `common` (không gắn seo-reader): việc đặt claim cần quyền quản lý Firebase Auth,
// chạy bằng tài khoản mặc định của project.
exports.syncAdminClaims = onSchedule(
  { region: REGION, schedule: 'every 10 minutes', timeZone: 'Asia/Ho_Chi_Minh', timeoutSeconds: 120, memory: '256MiB' },
  async () => {
    const r = await syncAdminClaims({ db: db(), auth: getAuth() });
    console.log('syncAdminClaims', JSON.stringify(r));
  }
);

// ---------------------------------------------------------------------------------------------
// Bài blog mới xuất bản (chưa có file dựng sẵn từ lần deploy gần nhất) và sitemap động.
// Hosting chỉ chuyển /blog/* tới đây khi KHÔNG có file tĩnh trùng đường dẫn, nên 60+ bài đã dựng sẵn
// vẫn do Hosting phục vụ như cũ. Chạy bằng tài khoản mặc định (có quyền đọc Firestore).
// ---------------------------------------------------------------------------------------------
const SSR_OPTS = { region: REGION, invoker: 'public', memory: '256MiB', timeoutSeconds: 30, maxInstances: 10 };

// app-shell.html đang chạy (tên file script/CSS đổi sau mỗi lần deploy nên phải lấy bản mới, giữ cache ngắn)
let shellCache = { at: 0, html: '' };
async function getShell() {
  if (shellCache.html && Date.now() - shellCache.at < 5 * 60 * 1000) return shellCache.html;
  const r = await fetch(`${ssr.SITE}/app-shell.html`, { redirect: 'follow' });
  if (!r.ok) throw new Error(`Không lấy được app-shell (${r.status})`);
  const html = await r.text();
  if (!html.includes('<div id="root"></div>')) throw new Error('app-shell không đúng dạng');
  shellCache = { at: Date.now(), html };
  return html;
}

exports.blogPage = onRequest(SSR_OPTS, async (req, res) => {
  const m = /^\/blog\/([^/]+?)\/?$/.exec(req.path || '');
  const slug = m ? decodeURIComponent(m[1]).toLowerCase() : '';
  let shell;
  try { shell = await getShell(); } catch (e) {
    console.error('blogPage shell', e.message);
    res.set('Retry-After', '60').status(503).send('Tạm thời chưa phục vụ được, thử lại sau ít phút.');
    return;
  }
  let post = null;
  if (ssr.SLUG_RE.test(slug)) {
    try {
      const snap = await db().collection('pages').doc('blog').collection('blocks').doc(slug).get();
      post = snap.exists ? ssr.parsePost(slug, snap.data()) : null;
    } catch (e) { console.error('blogPage read', slug, e.message); res.status(502).send('Lỗi đọc dữ liệu.'); return; }
  }
  const html = post ? ssr.renderPostPage(shell, post) : null;
  if (post && html) {
    res.set('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=600');
    res.status(200).type('html').send(html);
    return;
  }
  // Không có bài (hoặc là bản nháp / đã gỡ): 404 thật + noindex, vẫn trả shell để ứng dụng hiện thông báo
  res.set('Cache-Control', 'public, max-age=0, s-maxage=120');
  res.status(404).type('html').send(ssr.renderNotFoundPage(shell));
});

exports.sitemapXml = onRequest(SSR_OPTS, async (req, res) => {
  try {
    const [staticRes, idxSnap] = await Promise.all([
      fetch(`${ssr.SITE}/sitemap-static.xml`).then((r) => (r.ok ? r.text() : '')).catch(() => ''),
      db().collection('siteCache').doc('blogIndex').get(),
    ]);
    const rows = idxSnap.exists && Array.isArray(idxSnap.data().posts) ? idxSnap.data().posts : [];
    res.set('Cache-Control', 'public, max-age=0, s-maxage=600');
    res.status(200).type('application/xml').send(ssr.mergeSitemap(staticRes, rows));
  } catch (e) {
    console.error('sitemapXml', e.message);
    res.status(502).send('Lỗi tạo sitemap.');
  }
});

// Chat tư vấn FoxMate trên website (foxmateWebChat) — xem functions/webchat.js và docs/foxmate-web-chat.md.
Object.assign(exports, require('./webchat'));
