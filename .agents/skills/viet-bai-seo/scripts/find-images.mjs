#!/usr/bin/env node
/**
 * Tìm ảnh trong danh mục BẰNG CHỮ (không tốn token nhìn ảnh).
 *   node .agents/skills/viet-bai-seo/scripts/find-images.mjs massage "group training" --limit 12
 * Khớp từ khóa (không phân biệt hoa/thường/dấu) với: tên thư mục, tag, caption, tên file.
 * Thêm --sheet để tạo 1 tấm contact sheet các ảnh tìm được (blog-drafts/_catalog/find-sheet.jpg)
 * cho agent xem 1 lần rồi chọn, thay vì mở từng ảnh.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const limitIdx = args.indexOf('--limit');
const limit = limitIdx >= 0 ? Number(args[limitIdx + 1]) : 12;
const sheet = args.includes('--sheet');
const words = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--limit');
const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

const OUT = path.resolve('blog-drafts', '_catalog');
const file = path.join(OUT, 'catalog.json');
if (!fs.existsSync(file)) { console.error('Chưa có catalog.json. Chạy catalog-images.mjs trước.'); process.exit(1); }
const { images } = JSON.parse(fs.readFileSync(file, 'utf8'));
if (!words.length) { console.error('Cách dùng: find-images.mjs <từ khóa> [<từ khóa>...] [--limit N] [--sheet]'); process.exit(1); }

const ws = words.map(norm);
const scored = images.map((i) => {
  const hay = { folder: norm(i.folder), tags: norm((i.tags || []).join(' ')), caption: norm(i.caption || ''), name: norm(path.basename(i.rel)) };
  let score = 0;
  for (const w of ws) {
    if (hay.folder.includes(w)) score += 3;
    if (hay.tags.includes(w)) score += 2;
    if (hay.caption.includes(w)) score += 2;
    if (hay.name.includes(w)) score += 1;
  }
  return { i, score };
}).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.i.id - b.i.id).slice(0, limit);

if (!scored.length) { console.log('Không có ảnh nào khớp. Thử từ khóa khác hoặc xem tên thư mục: catalog-images.mjs <gốc> --list-folders'); process.exit(0); }
for (const { i, score } of scored) console.log(`#${i.id} | ${i.folder || '(gốc)'} | ${i.caption || '(chưa có caption)'} | ${i.width}x${i.height} | điểm ${score}`);

if (sheet) {
  const COLS = 4, CW = 360, CH = 270, rows = Math.ceil(scored.length / COLS);
  const comps = [];
  for (let k = 0; k < scored.length; k++) {
    const id = scored[k].i.id;
    const img = scored[k].i;
    const tp = path.join(OUT, 'thumbs', `${String(id).padStart(4, '0')}.jpg`);
    // Ảnh trên thư viện CMS: tải về một bản thu nhỏ (nhẹ) chỉ cho ảnh được xem
    if (img.url && !fs.existsSync(tp)) {
      fs.mkdirSync(path.dirname(tp), { recursive: true });
      await sharp(Buffer.from(await (await fetch(img.url)).arrayBuffer())).resize({ width: 480, height: 480, fit: 'inside' }).jpeg({ quality: 70 }).toFile(tp);
    }
    const t = await sharp(tp).resize({ width: CW - 6, height: CH - 6, fit: 'contain', background: '#222' }).toBuffer();
    const x = (k % COLS) * CW, y = Math.floor(k / COLS) * CH;
    comps.push({ input: t, left: x + 3, top: y + 3 });
    comps.push({ input: Buffer.from(`<svg width="90" height="34" xmlns="http://www.w3.org/2000/svg"><rect width="90" height="34" rx="6" fill="#000" fill-opacity=".75"/><text x="45" y="24" font-size="22" font-family="Arial" font-weight="bold" fill="#fff" text-anchor="middle">#${id}</text></svg>`), left: x + 8, top: y + 8 });
  }
  const out = path.join(OUT, 'find-sheet.jpg');
  await sharp({ create: { width: COLS * CW, height: rows * CH, channels: 3, background: '#111' } }).composite(comps).jpeg({ quality: 78 }).toFile(out);
  console.log(`Đã tạo ${out} (xem 1 lần để chọn ảnh).`);
}
