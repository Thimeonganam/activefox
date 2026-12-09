// Chuyển bản soạn dạng chữ (.md đơn giản) thành blog-drafts/<slug>/article.json, đỡ phải tự thoát ký tự JSON.
//   node .agents/skills/viet-bai-seo/scripts/md2article.mjs <file.md>
//
// Phần đầu: các dòng "khóa: giá trị" (slug, title, category, excerpt, readTime, metaTitle, metaDesc, focusKeyword)
//           và "cover: <catalogId> | <alt> | <caption>"
// Dòng chỉ gồm "---" ngăn phần đầu với phần thân. Phần thân gồm các khối bắt đầu bằng "@@":
//   @@tldr            (nội dung ở các dòng sau)
//   @@h2 Tiêu đề      /  @@h3 Tiêu đề
//   @@text            (đoạn văn, danh sách "- ", dòng trống = ngắt đoạn)
//   @@img <id> | <small|medium|full> | <alt> | <caption>
//   @@table           (mỗi dòng một hàng, các ô cách nhau bằng " | ", dòng đầu là tiêu đề cột)
//   @@quote           (nội dung)
//   @@faq Câu hỏi?    (câu trả lời ở các dòng sau)
import fs from 'node:fs';
import path from 'node:path';

const file = process.argv[2];
if (!file) { console.error('Cách dùng: node md2article.mjs <file.md>'); process.exit(1); }
const src = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const cut = src.indexOf('\n---\n');
if (cut < 0) { console.error('Thiếu dòng --- ngăn phần đầu và thân'); process.exit(1); }
const head = src.slice(0, cut).split('\n');
const body = src.slice(cut + 5).split('\n');

const art = { slug: '', title: '', category: '', excerpt: '', readTime: '', metaTitle: '', metaDesc: '', focusKeyword: '', cover: null, blocks: [] };
for (const line of head) {
  const m = line.match(/^(\w+):\s*(.*)$/);
  if (!m) continue;
  const [, k, v] = m;
  if (k === 'cover') {
    const [id, alt, caption] = v.split('|').map(s => s.trim());
    art.cover = { catalogId: Number(id), alt, caption: caption || '', source: 'Active Fox' };
  } else if (k in art) art[k] = v.trim();
}

const blocks = [];
let cur = null;
const flush = () => { if (cur) { cur.text = cur.lines.join('\n').trim(); blocks.push(cur); cur = null; } };
for (const line of body) {
  const m = line.match(/^@@(\w+)\s*(.*)$/);
  if (m) { flush(); cur = { kind: m[1], arg: m[2].trim(), lines: [] }; } else if (cur) cur.lines.push(line);
}
flush();

for (const b of blocks) {
  if (b.kind === 'tldr') art.blocks.push({ type: 'tldr', value: b.text });
  else if (b.kind === 'h2' || b.kind === 'h3') art.blocks.push({ type: 'heading', headingType: b.kind, value: b.arg });
  else if (b.kind === 'text') art.blocks.push({ type: 'text', value: b.text });
  else if (b.kind === 'quote') art.blocks.push({ type: 'quote', value: b.text });
  else if (b.kind === 'img') {
    const [id, width, alt, caption] = b.arg.split('|').map(s => s.trim());
    art.blocks.push({ type: 'image', alt, caption: caption || '', source: 'Active Fox', width: width || 'medium', alignment: 'center', catalogId: Number(id) });
  } else if (b.kind === 'table') {
    const rows = b.text.split('\n').filter(r => r.trim() && !/^\s*\|?\s*:?-{2,}/.test(r))
      .map(r => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim()));
    art.blocks.push({ type: 'table', table: { header: rows[0], rows: rows.slice(1) } });
  } else if (b.kind === 'faq') art.blocks.push({ type: 'faq', value: b.arg, answer: b.text });
  else { console.error('Khối lạ: @@' + b.kind); process.exit(1); }
}

for (const k of ['slug', 'title', 'category', 'excerpt', 'readTime', 'metaTitle', 'metaDesc', 'focusKeyword']) {
  if (!art[k]) { console.error('Thiếu: ' + k); process.exit(1); }
}
if (!art.cover) { console.error('Thiếu cover'); process.exit(1); }
const dir = path.resolve('blog-drafts', art.slug);
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'article.json'), JSON.stringify(art, null, 2) + '\n');
const words = art.blocks.map(b => [b.value, b.answer, ...(b.table ? b.table.rows.flat() : [])].filter(Boolean).join(' ')).join(' ').split(/\s+/).length;
console.log(`OK ${art.slug}: ${art.blocks.length} khối, ~${words} chữ -> ${path.relative(process.cwd(), dir)}\\article.json`);
