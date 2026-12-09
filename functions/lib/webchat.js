// Lõi của hàm cổng foxmateWebChat: khách trên website chat với FoxMate (đối tượng "khách mới").
// Không phụ thuộc Firebase/mạng: Firestore, fetch, đồng hồ đều được truyền vào để test.
//
// Vì sao cần một hàm cổng thay vì để trình duyệt gọi thẳng FoxMate: khóa API và IAM của FoxMate không được lộ ra trang
// công khai; và trang công khai cần trần chi phí (ai cũng gọi được) — hạn mức theo phiên, theo IP và theo ngày nằm ở đây.
const crypto = require('node:crypto');

const MAX_MESSAGE = 500; // khách gõ tư vấn, không cần dài hơn
const SESSION_LIMIT = 30; // số tin tối đa mỗi phiên chat
const IP_HOURLY_LIMIT = 40; // số tin tối đa mỗi IP mỗi giờ
const DEFAULT_DAILY_CAP = 1500; // tổng số tin trả lời mỗi ngày của cả website (trần chi phí AI)
const SESSION_ID = /^[A-Za-z0-9_-]{16,64}$/;

/** Danh sách origin được gọi: activefox.vn, www, và các kênh xem thử / địa chỉ mặc định của đúng project Firebase này. */
function originAllowed(origin, { allowed = [], projectId = '' } = {}) {
  if (!origin || typeof origin !== 'string') return false;
  if (allowed.includes(origin)) return true;
  if (!projectId) return false;
  const esc = projectId.replace(/[^a-z0-9-]/gi, '');
  // https://<project>.web.app, https://<project>.firebaseapp.com, https://<project>--<kênh>-<hash>.web.app
  return new RegExp(`^https://${esc}(--[a-z0-9-]+)?\\.(web\\.app|firebaseapp\\.com)$`, 'i').test(origin);
}

/** Làm sạch tin của khách: bỏ ký tự điều khiển, gọn khoảng trắng, cắt độ dài. Trả '' nếu rỗng. */
function cleanMessage(v) {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, MAX_MESSAGE);
}

/** Địa chỉ IP khách (từ X-Forwarded-For của Google Frontend) -> băm, KHÔNG lưu IP thô. */
function ipHash(req) {
  const fwd = String((req.headers && req.headers['x-forwarded-for']) || '').split(',')[0].trim();
  const ip = fwd || (req.ip || '');
  return crypto.createHash('sha256').update(`webchat:${ip}`).digest('hex').slice(0, 24);
}

const dayKey = (now) => new Date(now + 7 * 3600 * 1000).toISOString().slice(0, 10); // ngày giờ Việt Nam
const hourKey = (now) => new Date(now + 7 * 3600 * 1000).toISOString().slice(0, 13);

/**
 * Trừ hạn mức một lượt: phiên, IP/giờ, tổng/ngày. Hết hạn mức nào thì trả { ok:false, reason } và KHÔNG trừ gì cả
 * (khách bị chặn không làm cạn hạn mức của người khác).
 */
async function consumeQuota({ db, now, sessionId, ip, dailyCap }) {
  const t = now();
  const refs = {
    session: db.collection('webchat_quota').doc(`s_${sessionId}`),
    ip: db.collection('webchat_quota').doc(`i_${ip}_${hourKey(t)}`),
    day: db.collection('webchat_quota').doc(`d_${dayKey(t)}`),
  };
  return db.runTransaction(async (tx) => {
    const [s, i, d] = await Promise.all([tx.get(refs.session), tx.get(refs.ip), tx.get(refs.day)]);
    const n = (snap) => (snap.exists ? Number(snap.data().count) || 0 : 0);
    if (n(d) >= dailyCap) return { ok: false, reason: 'daily' };
    if (n(i) >= IP_HOURLY_LIMIT) return { ok: false, reason: 'ip' };
    if (n(s) >= SESSION_LIMIT) return { ok: false, reason: 'session' };
    tx.set(refs.session, { count: n(s) + 1, updatedAt: t }, { merge: true });
    tx.set(refs.ip, { count: n(i) + 1, updatedAt: t }, { merge: true });
    tx.set(refs.day, { count: n(d) + 1, updatedAt: t }, { merge: true });
    return { ok: true };
  });
}

/** Lead từ chatbot, cùng hình dạng với form đăng ký của website (RegistrationContext.tsx) để CSKH không phải xem thêm chỗ nào. */
function buildLead({ lead, page, utm = {}, consentVersion, now }) {
  const clean = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  return {
    timestamp: new Date(now()).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
    name: clean(lead.name, 100),
    phone: clean(lead.phone, 20),
    service: 'Tư vấn qua chatbot',
    classInterest: clean(lead.note, 300),
    branch: 'Chưa chọn chi nhánh',
    source: 'Chatbot FoxMate (website)',
    pageUrl: clean(page, 300),
    utmSource: clean(utm.source, 100) || 'Website',
    utmMedium: clean(utm.medium, 100) || 'Chatbot',
    utmCampaign: clean(utm.campaign, 100),
    utmTerm: clean(utm.term, 100),
    utmContent: clean(utm.content, 100),
    // Khách đã tick ô đồng ý xử lý dữ liệu trước khi chat (widget chặn gửi nếu chưa tick). Marketing: KHÔNG tự động tick.
    consentData: 'Có',
    consentMarketing: 'Không',
    consentPolicyVersion: clean(consentVersion, 20),
  };
}

/**
 * Xử lý một tin của khách. Trả { status, body } cho hàm HTTP gửi đi.
 * deps: { db, now, foxmateChat({conversationId, message}) -> {reply, handoff, leadSaved, lead?, degraded?}, saveLead(doc), dailyCap }
 */
async function handleChat({ body, ip, deps }) {
  const sessionId = body && typeof body.sessionId === 'string' ? body.sessionId : '';
  if (!SESSION_ID.test(sessionId)) return { status: 400, body: { error: 'Phiên chat không hợp lệ.' } };
  const message = cleanMessage(body.message);
  if (!message) return { status: 400, body: { error: 'Bạn chưa nhập nội dung.' } };
  // Đồng ý xử lý dữ liệu cá nhân là điều kiện để chat (Luật 91/2025): luôn kiểm ở server, không chỉ ở widget.
  if (!body.consent || body.consent.data !== true) return { status: 400, body: { error: 'Cần đồng ý chính sách bảo vệ dữ liệu cá nhân để chat.' } };

  const quota = await consumeQuota({ db: deps.db, now: deps.now, sessionId, ip, dailyCap: deps.dailyCap || DEFAULT_DAILY_CAP });
  if (!quota.ok) {
    // `daily` / `session` / `ip`: widget hiện lời mời gọi hotline hoặc nhắn Zalo thay vì báo lỗi.
    return { status: 429, body: { error: 'limit', reason: quota.reason } };
  }

  let r;
  try {
    r = await deps.foxmateChat({ conversationId: `web:${sessionId}`, message });
  } catch (e) {
    console.error('webchat: FoxMate lỗi:', String((e && e.message) || e).slice(0, 120)); // cắt ngắn: thông báo lỗi của thư viện có thể kèm giá trị header
    return { status: 503, body: { error: 'busy' } };
  }
  // degraded: nhà cung cấp AI quá tải / hết hạn mức. Không đưa câu "quá tải" của bot cho khách.
  if (!r || r.degraded) return { status: 503, body: { error: 'busy' } };

  if (r.leadSaved && r.lead) {
    try {
      await deps.saveLead(buildLead({ lead: r.lead, page: body.page, utm: body.utm, consentVersion: body.consent.version, now: deps.now }));
    } catch (e) {
      // Bot đã nói "đã ghi nhận" nên lỗi ghi lead phải để lại dấu vết rõ ràng để CSKH nhập tay.
      console.error('webchat: KHÔNG ghi được lead (cần nhập tay):', JSON.stringify({ name: r.lead.name, phone: r.lead.phone }), e && e.message);
    }
  }
  return { status: 200, body: { reply: String(r.reply || ''), handoff: r.handoff === true, leadSaved: r.leadSaved === true } };
}

module.exports = {
  MAX_MESSAGE, SESSION_LIMIT, IP_HOURLY_LIMIT, DEFAULT_DAILY_CAP,
  originAllowed, cleanMessage, ipHash, consumeQuota, buildLead, handleChat, dayKey, hourKey,
};
