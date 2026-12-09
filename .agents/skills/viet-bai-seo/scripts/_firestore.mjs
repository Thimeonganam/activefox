// Đọc Firestore qua REST công khai (collection siteCache cho phép đọc, không cần đăng nhập).
const PROJECT = 'project-fd90e58a-0f88-4e35-885';
const DB = 'ai-studio-143366a6-207e-493c-8503-9e0301a77524';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/${DB}/documents/siteCache`;

export function dec(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)]));
  return null;
}

export async function getSiteCacheDoc(name) {
  const r = await fetch(`${BASE}/${name}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Đọc ${name} lỗi ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return Object.fromEntries(Object.entries(j.fields || {}).map(([k, v]) => [k, dec(v)]));
}
