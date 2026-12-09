// foxmateWebChat — chat tư vấn FoxMate cho khách trên website activefox.vn (widget src/components/FoxmateChat.tsx).
// Hàm cổng: kiểm origin, đồng ý dữ liệu, hạn mức (phiên / IP / ngày), rồi gọi FoxMate (đối tượng "khách mới") và ghi lead vào
// Firestore `registrations` (cùng đường với form đăng ký). Logic nằm ở lib/webchat.js (có test). Cách bật: docs/foxmate-web-chat.md.
//
// Tắt khẩn cấp: WEBCHAT_ENABLED khác "true" rồi deploy lại — hàm trả 503 "off", widget hiện hotline/Zalo thay cho khung chat.
const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getIdToken } = require('./lib/idToken');
const { handleChat, originAllowed, ipHash, DEFAULT_DAILY_CAP } = require('./lib/webchat');

if (getApps().length === 0) initializeApp();

const WEBCHAT_ENABLED = defineString('WEBCHAT_ENABLED', { default: '' });
// Danh sách origin được gọi, ngăn cách bằng dấu phẩy. Kênh xem thử và địa chỉ mặc định của project luôn được phép (xem originAllowed).
const WEBCHAT_ALLOWED_ORIGINS = defineString('WEBCHAT_ALLOWED_ORIGINS', { default: 'https://activefox.vn,https://www.activefox.vn' });
const WEBCHAT_DAILY_CAP = defineString('WEBCHAT_DAILY_CAP', { default: String(DEFAULT_DAILY_CAP) });
// Địa chỉ Google Sheet webhook của form đăng ký (cùng giá trị VITE_GOOGLE_SHEETS_WEBHOOK). Rỗng = chỉ ghi Firestore.
const WEBCHAT_SHEETS_WEBHOOK = defineString('WEBCHAT_SHEETS_WEBHOOK', { default: '' });
const FOXMATE_URL = defineString('FOXMATE_URL', { default: '' });
const FOXMATE_IAM_AUTH = defineString('FOXMATE_IAM_AUTH', { default: '' });
// Khóa API của FoxMate cấp riêng cho website (CMS FoxMate > Khóa API, đối tượng "Khách mới").
const FOXMATE_WEB_API_KEY = defineSecret('FOXMATE_WEB_API_KEY');

const FOXMATE_TIMEOUT_MS = 50000;
const PROJECT_ID = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || '';
const DB_ID = process.env.FIRESTORE_DATABASE_ID || '(default)';
const db = () => getFirestore(DB_ID);

const allowedOrigins = () => String(WEBCHAT_ALLOWED_ORIGINS.value() || '').split(',').map((s) => s.trim()).filter(Boolean);

async function callFoxmate({ conversationId, message }) {
  const base = String(FOXMATE_URL.value() || '').trim().replace(/\/+$/, '');
  if (!base) throw new Error('FOXMATE_URL chưa đặt');
  // Khóa dán từ clipboard/terminal hay dính ký tự xuống dòng: cắt bớt, và KHÔNG bao giờ để giá trị sai lọt vào header hay log.
  const apiKey = String(FOXMATE_WEB_API_KEY.value() || '').trim();
  if (!/^fm_[A-Za-z0-9_-]{20,64}$/.test(apiKey)) throw new Error('FOXMATE_WEB_API_KEY sai định dạng (phải là khóa fm_… tạo trong CMS FoxMate, đối tượng Khách mới)');
  const headers = { 'Content-Type': 'application/json', 'X-Api-Key': apiKey };
  if (String(FOXMATE_IAM_AUTH.value() || '').trim().toLowerCase() === 'true') {
    headers['X-Serverless-Authorization'] = `Bearer ${await getIdToken(base)}`;
  }
  const r = await fetch(`${base}/v1/chat`, {
    method: 'POST', headers, signal: AbortSignal.timeout(FOXMATE_TIMEOUT_MS),
    body: JSON.stringify({ audience: 'new', conversationId, message }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`FoxMate http ${r.status}`);
  return data;
}

async function saveLead(doc) {
  await db().collection('registrations').add({ ...doc, status: 'new', createdAt: FieldValue.serverTimestamp() });
  const hook = String(WEBCHAT_SHEETS_WEBHOOK.value() || '').trim();
  if (hook) {
    // Google Apps Script nhận text/plain; lỗi Sheet không được làm mất lead đã ghi ở Firestore.
    await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(doc), signal: AbortSignal.timeout(10000) })
      .catch((e) => console.error('webchat: ghi Google Sheet lỗi (lead vẫn ở Firestore):', e && e.message));
  }
}

exports.foxmateWebChat = onRequest(
  {
    region: 'asia-southeast1', invoker: 'public', secrets: [FOXMATE_WEB_API_KEY],
    timeoutSeconds: 60, memory: '256MiB', maxInstances: 5, // trần chi phí: tối đa 5 tin xử lý cùng lúc
  },
  async (req, res) => {
    const origin = req.headers.origin;
    const okOrigin = originAllowed(origin, { allowed: allowedOrigins(), projectId: PROJECT_ID });
    if (okOrigin) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Vary', 'Origin');
      res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type');
      res.set('Access-Control-Max-Age', '3600');
    }
    if (req.method === 'OPTIONS') return res.status(okOrigin ? 204 : 403).end();
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    // Trình duyệt luôn gửi Origin khi gọi chéo; không có hoặc lạ thì không phục vụ (curl tự do đốt hạn mức).
    if (!okOrigin) return res.status(403).json({ error: 'forbidden' });
    if (String(WEBCHAT_ENABLED.value() || '').trim().toLowerCase() !== 'true') return res.status(503).json({ error: 'off' });

    const capRaw = Number(WEBCHAT_DAILY_CAP.value());
    const r = await handleChat({
      body: req.body, ip: ipHash(req),
      deps: { db: db(), now: Date.now, dailyCap: Number.isFinite(capRaw) && capRaw > 0 ? capRaw : DEFAULT_DAILY_CAP, foxmateChat: callFoxmate, saveLead },
    });
    return res.status(r.status).json(r.body);
  },
);
