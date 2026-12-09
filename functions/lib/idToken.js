// Token danh tính Google (OIDC) để gọi Cloud Run RIÊNG TƯ của FoxMate (project khác). Lấy từ metadata server của Cloud Functions;
// service account chạy hàm cần roles/run.invoker trên dịch vụ FoxMate. Token sống 1 giờ, giữ 50 phút trong bộ nhớ instance.
const TTL_MS = 50 * 60 * 1000;
const cache = new Map();

async function getIdToken(audience, now = Date.now()) {
  const hit = cache.get(audience);
  if (hit && hit.expires > now) return hit.token;
  const url = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity'
    + `?audience=${encodeURIComponent(audience)}`;
  const r = await fetch(url, { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`metadata server ${r.status}`);
  const token = (await r.text()).trim();
  cache.set(audience, { token, expires: now + TTL_MS });
  return token;
}

module.exports = { getIdToken, TTL_MS };
