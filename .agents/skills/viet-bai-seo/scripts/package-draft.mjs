#!/usr/bin/env node
/**
 * Đóng gói bài đã viết thành thư mục sẵn sàng nhập vào CMS.
 *
 *   node .agents/skills/viet-bai-seo/scripts/package-draft.mjs blog-drafts/<slug>/article.json
 *
 * article.json tham chiếu ảnh bằng "catalogId" (số id trong catalog.json) hoặc "rel"
 * (đường dẫn tương đối trong thư mục ảnh). Script sẽ:
 *   1. kiểm tra bài (validate-article.mjs) — dừng nếu có lỗi nghiêm trọng;
 *   2. nén ảnh được dùng (tối đa 1600px cạnh dài, JPEG ~q80) vào cùng thư mục với bài;
 *   3. ghi lại article.json với "file" trỏ tới ảnh đã nén (tên file không dấu).
 * Kết quả: blog-drafts/<slug>/ gồm article.json + các ảnh -> vào CMS bấm "Nhập bài từ AI",
 * chọn tất cả file trong thư mục đó.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const articlePath = process.argv[2];
if (!articlePath || !fs.existsSync(articlePath)) {
  console.error('Cách dùng: node package-draft.mjs blog-drafts/<slug>/article.json');
  process.exit(1);
}
const here = path.dirname(fileURLToPath(import.meta.url));

try {
  execFileSync('node', [path.join(here, 'validate-article.mjs'), articlePath], { stdio: 'inherit' });
} catch {
  console.error('\nBài còn lỗi nghiêm trọng, sửa theo thông báo trên rồi chạy lại.');
  process.exit(1);
}

const dir = path.dirname(path.resolve(articlePath));
const art = JSON.parse(fs.readFileSync(articlePath, 'utf8'));
const catalog = JSON.parse(fs.readFileSync(path.resolve('blog-drafts', '_catalog', 'catalog.json'), 'utf8'));
const byId = new Map(catalog.images.map((i) => [i.id, i]));
const byRel = new Map(catalog.images.map((i) => [i.rel, i]));

const slugify = (s) =>
  String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const used = new Set();
async function pack(ref, hint) {
  const src = ref.catalogId != null ? byId.get(Number(ref.catalogId)) : byRel.get(ref.rel);
  if (!src) throw new Error(`Không tìm thấy ảnh trong catalog: ${JSON.stringify({ catalogId: ref.catalogId, rel: ref.rel })}`);
  let name = `${slugify(hint || path.parse(src.rel).name)}.jpg`;
  for (let n = 2; used.has(name); n++) name = `${slugify(hint || path.parse(src.rel).name)}-${n}.jpg`;
  used.add(name);
  const input = src.url ? Buffer.from(await (await fetch(src.url)).arrayBuffer()) : src.path;
  await sharp(input).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toFile(path.join(dir, name));
  return name;
}

if (art.cover && (art.cover.catalogId != null || art.cover.rel)) {
  art.cover.file = await pack(art.cover, `${art.slug}-cover`);
}
let n = 1;
for (const b of art.blocks) {
  if (b.type === 'image' && (b.catalogId != null || b.rel)) {
    b.file = await pack(b, `${art.slug}-${n++}`);
  }
}
// Checklist cho người duyệt (validate-article.mjs ghi review-notes.json). CMS đọc reviewNotes và
// bắt buộc người duyệt tick từng mục + ghi tên trước khi cho Xuất bản.
try {
  const rn = JSON.parse(fs.readFileSync(path.join(dir, 'review-notes.json'), 'utf8'));
  art.reviewNotes = Array.isArray(rn.notes) ? rn.notes : [];
} catch { art.reviewNotes = []; }
fs.writeFileSync(articlePath, JSON.stringify(art, null, 2), 'utf8');
const total = fs.readdirSync(dir).filter((f) => f.endsWith('.jpg')).reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0);
console.log(`\nĐã đóng gói: ${dir}`);
console.log(`  ${used.size} ảnh, tổng ${(total / 1024).toFixed(0)} KB. Vào CMS > Nhập bài từ AI, chọn tất cả file trong thư mục này.`);
