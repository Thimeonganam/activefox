#!/usr/bin/env node
/**
 * Lập danh mục ảnh để AI chọn ảnh cho bài blog.
 *
 *   # 1. Xem tên các thư mục con (nhanh, KHÔNG đọc nội dung ảnh):
 *   node .agents/skills/viet-bai-seo/scripts/catalog-images.mjs "<thư mục ảnh gốc>" --list-folders
 *
 *   # 2. Chỉ lập danh mục cho các thư mục con được chọn (khớp tên, không phân biệt hoa/thường/dấu):
 *   node .agents/skills/viet-bai-seo/scripts/catalog-images.mjs "<thư mục ảnh gốc>" --only "ĐỘ KHỚP,FOX RUN,DỊCH VỤ"
 *
 *   # (bỏ --only = quét toàn bộ, chỉ nên dùng khi thư mục nhỏ)
 *
 * Vì sao phải lọc: thư mục Google Drive đồng bộ ở chế độ "Stream" chỉ tải file về khi bị đọc.
 * Quét cả thư mục hàng nghìn ảnh sẽ tải hàng GB. Hãy chọn thư mục con theo chủ đề bài.
 *
 * - Tạo thumbnail 480px + "contact sheet" (12 ảnh/tấm, có số #id) trong blog-drafts/_catalog/.
 * - Ghi blog-drafts/_catalog/catalog.json. Chạy nhiều lần được: id ảnh được GIỮ ỔN ĐỊNH (khớp
 *   theo đường dẫn tương đối), caption/tags đã điền không mất, ảnh của các lần chạy trước vẫn còn.
 * - Ảnh có caption rỗng sẽ được in ra danh sách sheet cần xem để điền caption.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const root = args.find((a) => !a.startsWith('--'));
const flag = (n) => args.includes(n);
const opt = (n) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : null;
};
if (!root || !fs.existsSync(root)) {
  console.error('Cách dùng: node catalog-images.mjs "<thư mục ảnh gốc>" [--list-folders | --only "TÊN1,TÊN2"] [--max 300]');
  process.exit(1);
}
const ROOT = path.resolve(root);
const EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

// Đếm ảnh trong 1 thư mục (đệ quy) — chỉ đọc tên file, không mở ảnh.
function listImages(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listImages(p, out);
    else if (EXT.has(path.extname(e.name).toLowerCase())) out.push(p);
  }
  return out;
}

if (flag('--list-folders')) {
  const rows = [];
  for (const e of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (e.isDirectory()) rows.push([e.name, listImages(path.join(ROOT, e.name)).length]);
  }
  const rootImgs = fs.readdirSync(ROOT).filter((f) => EXT.has(path.extname(f).toLowerCase())).length;
  rows.sort((a, b) => a[0].localeCompare(b[0], 'vi'));
  console.log(`Thư mục con của ${ROOT}:`);
  for (const [n, c] of rows) console.log(`  ${String(c).padStart(5)} ảnh  |  ${n}`);
  if (rootImgs) console.log(`  ${String(rootImgs).padStart(5)} ảnh  |  (nằm ngay ở thư mục gốc)`);
  process.exit(0);
}

const OUT = path.resolve('blog-drafts', '_catalog');
fs.mkdirSync(path.join(OUT, 'thumbs'), { recursive: true });

// Chọn file theo --only (so khớp tên thư mục cấp 1, chứa chuỗi, bỏ dấu/hoa thường).
const only = (opt('--only') || '').split(',').map((s) => norm(s.trim())).filter(Boolean);
let files = [];
for (const e of fs.readdirSync(ROOT, { withFileTypes: true })) {
  if (e.isDirectory()) {
    if (only.length === 0 || only.some((o) => norm(e.name).includes(o))) listImages(path.join(ROOT, e.name), files);
  } else if (only.length === 0 && EXT.has(path.extname(e.name).toLowerCase())) {
    files.push(path.join(ROOT, e.name));
  }
}
files.sort();
const MAX = Number(opt('--max') || 400);
if (files.length > MAX) {
  console.error(`Chọn ra ${files.length} ảnh, vượt giới hạn ${MAX}. Hãy thu hẹp --only hoặc tăng --max.`);
  process.exit(1);
}

const catalogPath = path.join(OUT, 'catalog.json');
const prev = fs.existsSync(catalogPath) ? JSON.parse(fs.readFileSync(catalogPath, 'utf8')) : { images: [] };
const byRel = new Map(prev.images.map((i) => [i.rel, i]));
let nextId = prev.images.reduce((m, i) => Math.max(m, i.id), 0) + 1;

let added = 0;
for (const f of files) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/');
  if (byRel.has(rel)) continue;
  const id = nextId++;
  const thumb = path.join(OUT, 'thumbs', `${String(id).padStart(4, '0')}.jpg`);
  try {
    const meta = await sharp(f).metadata();
    await sharp(f).rotate().resize({ width: 480, height: 480, fit: 'inside' }).jpeg({ quality: 70 }).toFile(thumb);
    const folder = path.dirname(rel) === '.' ? '' : path.dirname(rel);
    // Tag mặc định = tên các thư mục chứa ảnh (không dấu), nên chỉ cần xếp ảnh vào đúng thư mục là tìm được, không cần AI nhìn ảnh.
    byRel.set(rel, { id, rel, path: f, folder, width: meta.width, height: meta.height, caption: '', tags: folder.split('/').filter(Boolean).map(norm) });
    added++;
  } catch (e) {
    console.warn(`Bỏ qua ảnh lỗi: ${rel} (${e.message})`);
  }
}
const images = [...byRel.values()].sort((a, b) => a.id - b.id);

// Contact sheet: lưới 4x3, mỗi ô 360x270, có nhãn số id. Chỉ dựng lại các sheet chứa ảnh chưa có caption.
const COLS = 4, ROWS = 3, CW = 360, CH = 270, PER = COLS * ROWS;
const need = [];
for (let s = 0; s * PER < images.length; s++) {
  const chunk = images.slice(s * PER, (s + 1) * PER);
  const sheetPath = path.join(OUT, `sheet-${String(s + 1).padStart(3, '0')}.jpg`);
  const hasUncaptioned = chunk.some((i) => !i.caption);
  if (!hasUncaptioned && fs.existsSync(sheetPath)) continue;
  const comps = [];
  for (let i = 0; i < chunk.length; i++) {
    const img = chunk[i];
    const x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH;
    const t = await sharp(path.join(OUT, 'thumbs', `${String(img.id).padStart(4, '0')}.jpg`))
      .resize({ width: CW - 6, height: CH - 6, fit: 'contain', background: '#222' })
      .toBuffer();
    comps.push({ input: t, left: x + 3, top: y + 3 });
    const label = Buffer.from(
      `<svg width="90" height="34" xmlns="http://www.w3.org/2000/svg"><rect width="90" height="34" rx="6" fill="#000" fill-opacity=".75"/><text x="45" y="24" font-size="22" font-family="Arial" font-weight="bold" fill="#fff" text-anchor="middle">#${img.id}</text></svg>`
    );
    comps.push({ input: label, left: x + 8, top: y + 8 });
  }
  await sharp({ create: { width: COLS * CW, height: ROWS * CH, channels: 3, background: '#111' } })
    .composite(comps)
    .jpeg({ quality: 78 })
    .toFile(sheetPath);
  if (hasUncaptioned) need.push(path.basename(sheetPath));
}

fs.writeFileSync(catalogPath, JSON.stringify({ root: ROOT, images }, null, 2), 'utf8');
const missing = images.filter((i) => !i.caption).length;
console.log(`Danh mục có ${images.length} ảnh (thêm mới ${added}); ${missing} ảnh chưa có caption.`);
if (need.length) console.log(`Cần xem và điền caption: ${need.join(', ')}  (trong ${OUT})`);
