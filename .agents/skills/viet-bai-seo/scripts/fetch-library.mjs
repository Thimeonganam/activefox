#!/usr/bin/env node
/**
 * Lấy danh sách ảnh từ THƯ VIỆN ẢNH TRÊN CMS (Firebase), không tải ảnh về máy.
 *   node .agents/skills/viet-bai-seo/scripts/fetch-library.mjs
 * Chỉ giữ ảnh đã tick "được phép đăng". Ghi blog-drafts/_catalog/catalog.json cùng định dạng với
 * catalog-images.mjs (nhưng ảnh có `url` thay vì `path` trên ổ cứng), để find-images.mjs và
 * package-draft.mjs dùng được ngay. Ảnh chỉ được tải về lúc đóng gói bài (đúng những ảnh được chọn).
 * Đọc qua REST công khai của Firestore (collection siteCache cho phép đọc), không cần đăng nhập.
 */
import fs from 'node:fs';
import path from 'node:path';

const PROJECT = 'project-fd90e58a-0f88-4e35-885';
const DB = 'ai-studio-143366a6-207e-493c-8503-9e0301a77524';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/${DB}/documents/siteCache`;

// Giải mã giá trị kiểu Firestore REST ({stringValue}, {integerValue}, {arrayValue}, {mapValue}...)
function dec(v) {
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
async function getDocFields(name) {
  const r = await fetch(`${BASE}/${name}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Đọc ${name} lỗi ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return Object.fromEntries(Object.entries(j.fields || {}).map(([k, v]) => [k, dec(v)]));
}

const meta = await getDocFields('imgLib_meta');
if (!meta || !meta.shards) {
  console.log('Thư viện ảnh trên CMS chưa có ảnh nào. Nhờ người phụ trách tải ảnh lên CMS > Thư viện ảnh.');
} else {
await run(meta);
}

async function run(meta) {
const all = [];
for (let k = 0; k < meta.shards; k++) {
  const d = await getDocFields(`imgLib_${k}`);
  all.push(...((d && d.items) || []));
}
const OUT = path.resolve('blog-drafts', '_catalog');
fs.mkdirSync(OUT, { recursive: true });
const approved = all.filter((i) => i && i.approved && i.url).sort((a, b) => a.at - b.at);

// id ổn định theo id thư viện: giữ id đã cấp trước đó, cấp id mới cho ảnh mới
const file = path.join(OUT, 'catalog.json');
const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).images : [];
const byLib = new Map(prev.filter((i) => i.libId).map((i) => [i.libId, i]));
let next = prev.reduce((m, i) => Math.max(m, i.id), 0) + 1;
const images = approved.map((i) => {
  const old = byLib.get(i.id);
  return {
    id: old ? old.id : next++, libId: i.id, rel: `${i.folder}/${i.name}`, path: null, url: i.url,
    folder: i.folder, width: i.w, height: i.h,
    caption: i.caption || '', tags: [...new Set([...(i.tags || []), ...String(i.folder).split('-')])],
  };
});
fs.writeFileSync(file, JSON.stringify({ root: 'cms-library', images }, null, 2), 'utf8');
console.log(`Thư viện CMS: ${all.length} ảnh, ${images.length} ảnh được phép đăng. Đã ghi ${file}`);
const byFolder = {};
for (const i of images) byFolder[i.folder] = (byFolder[i.folder] || 0) + 1;
console.log('Theo thư mục: ' + Object.entries(byFolder).map(([f, n]) => `${f} (${n})`).join(', '));
}
