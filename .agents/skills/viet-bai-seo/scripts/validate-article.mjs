#!/usr/bin/env node
/**
 * Kiểm tra article.json trước khi đóng gói. Thoát mã 1 nếu có LỖI (không có cảnh báo cũng được qua).
 * Ngoài cấu trúc, còn kiểm: trùng bài đã đăng, link /blog/... có thật, câu quá dài, khẳng định tuyệt đối về
 * sức khỏe, số liệu thiếu nguồn, nhắc giá/ưu đãi. Ghi review-notes.json (cạnh article.json) = các điểm người duyệt phải xem.
 *   node .agents/skills/viet-bai-seo/scripts/validate-article.mjs blog-drafts/<slug>/article.json
 */
import fs from 'node:fs';
import path from 'node:path';

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.error('Cách dùng: node validate-article.mjs <article.json>');
  process.exit(1);
}
const art = JSON.parse(fs.readFileSync(file, 'utf8'));
const errors = [];
const warns = [];
const err = (m) => errors.push(m);
const warn = (m) => warns.push(m);

// Trang nội bộ hợp lệ (đồng bộ với INTERNAL_PAGES trong src/cms/CMSBlogManager.tsx).
const PAGES = new Set([
  '/', '/bo-mon/fox-strength', '/bo-mon/fox-run', '/bo-mon/do-khop', '/bo-mon/hybrid-training', '/bo-mon/hyrox',
  '/bo-mon/next-gen-foundation', '/dich-vu', '/dich-vu/group-training', '/dich-vu/gym', '/dich-vu/massage-tri-lieu',
  '/dich-vu/ice-bath', '/dich-vu/cong-nghe-cao', '/tri-lieu', '/huan-luyen-vien', '/lich-tap', '/blog',
]);
const CATS = ['TẬP LUYỆN', 'MASSAGE', 'PHỤC HỒI'];
const TYPES = ['text', 'image', 'heading', 'quote', 'card_grid', 'faq', 'tldr', 'table'];

const strip = (s) => String(s || '').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`#>]/g, ' ').replace(/\s+/g, ' ').trim();

// Danh sách bài đã đăng (fetch-posts.mjs). Không có thì chỉ cảnh báo, không chặn.
let POSTS = null;
try {
  const pf = path.resolve('blog-drafts', '_catalog', 'posts.json');
  if (fs.existsSync(pf)) POSTS = JSON.parse(fs.readFileSync(pf, 'utf8')).posts;
} catch { /* bỏ qua */ }
const POST_SLUGS = new Set((POSTS || []).map((p) => p.slug));
// Các bản nháp khác đang soạn trên máy (cùng đợt viết): link tới chúng hợp lệ, nhưng phải đăng cùng đợt.
const DRAFT_SLUGS = new Set();
try {
  const root = path.resolve('blog-drafts');
  const self = path.dirname(path.resolve(file));
  for (const d of fs.readdirSync(root)) {
    const dir = path.join(root, d);
    if (d.startsWith('_') || path.resolve(dir) === self || !fs.existsSync(path.join(dir, 'article.json'))) continue;
    try { const a = JSON.parse(fs.readFileSync(path.join(dir, 'article.json'), 'utf8')); if (a.slug) DRAFT_SLUGS.add(a.slug); } catch { /* bỏ qua */ }
  }
} catch { /* chưa có thư mục blog-drafts */ }
const draftLinks = new Set();
const normKw = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const reviewNotes = [];
const note = (m) => reviewNotes.push(m);

if (!art.slug || !/^[a-z0-9-]+$/.test(art.slug)) err('slug phải là chữ thường không dấu, nối bằng dấu gạch ngang.');
if (!art.title) err('Thiếu title.');
else if (art.title.length > 90) warn(`title dài ${art.title.length} ký tự (nên ≤ 70).`);
if (!CATS.includes(art.category)) err(`category phải là một trong: ${CATS.join(' | ')}.`);
if (!art.excerpt) err('Thiếu excerpt (mô tả ngắn hiện ở danh sách blog).');
else if (art.excerpt.length > 300) warn('excerpt dài hơn 300 ký tự.');
if (!art.metaTitle) err('Thiếu metaTitle.');
else if (art.metaTitle.length > 60) err(`metaTitle dài ${art.metaTitle.length} ký tự, tối đa 60.`);
if (!art.metaDesc) err('Thiếu metaDesc.');
else if (art.metaDesc.length > 160) err(`metaDesc dài ${art.metaDesc.length} ký tự, tối đa 160.`);
if (!art.focusKeyword) err('Thiếu focusKeyword.');
if (POSTS) {
  if (POST_SLUGS.has(art.slug)) err(`slug "${art.slug}" đã có bài đăng trên website (sẽ ghi đè bài cũ). Đổi slug hoặc cập nhật bài cũ.`);
  const k = normKw(art.focusKeyword);
  const same = k && POSTS.find((p) => p.slug !== art.slug && normKw(p.focusKeyword) === k);
  if (same) warn(`Từ khóa chính "${art.focusKeyword}" đã là từ khóa của bài /blog/${same.slug}. Hai bài cùng từ khóa sẽ tranh thứ hạng; chạy find-posts.mjs để cân nhắc.`);
} else {
  warn('Chưa có posts.json nên chưa kiểm được trùng bài và link /blog/. Chạy fetch-posts.mjs trước.');
}
if (!art.cover || (art.cover.catalogId == null && !art.cover.rel && !art.cover.file)) err('Thiếu ảnh bìa (cover.catalogId hoặc cover.rel).');
else if (!art.cover.alt) err('Ảnh bìa thiếu cover.alt (mô tả ảnh cho SEO).');

const blocks = Array.isArray(art.blocks) ? art.blocks : [];
if (blocks.length === 0) err('Thiếu blocks.');
let words = 0, kw = 0, h2 = 0, imgs = 0, faqs = 0, internal = 0;
const kwl = String(art.focusKeyword || '').toLowerCase();
let contentChars = 0;
const parts = []; // mọi đoạn chữ của bài, để kiểm câu/khẳng định
const blogLinks = new Set();

blocks.forEach((b, i) => {
  const at = `Khối #${i + 1} (${b.type})`;
  if (!TYPES.includes(b.type)) return err(`${at}: type không hợp lệ.`);
  if (b.type === 'table') {
    const t = b.table;
    if (!t || !Array.isArray(t.header) || !Array.isArray(t.rows)) err(`${at}: cần table = {header:[...], rows:[[...]]}.`);
    else if (t.rows.some((r) => r.length !== t.header.length)) err(`${at}: mọi hàng phải có đúng ${t.header.length} cột.`);
    (t?.rows || []).flat().concat(t?.header || []).forEach((c) => { words += strip(c).split(' ').filter(Boolean).length; });
    contentChars += JSON.stringify(t || {}).length;
    return;
  }
  if (b.type === 'card_grid') {
    if (!Array.isArray(b.cards) || b.cards.length === 0 || b.cards.some((c) => !c.title || !c.description)) err(`${at}: cần cards = [{title, description}, ...].`);
    (b.cards || []).forEach((c) => { words += strip(`${c.title} ${c.description}`).split(' ').filter(Boolean).length; parts.push(`${c.title}. ${c.description}`); });
    return;
  }
  const v = b.type === 'image' ? '' : String(b.value || '');
  if (b.type !== 'image' && !v.trim()) err(`${at}: value rỗng.`);
  contentChars += v.length + String(b.answer || '').length;
  if (b.type === 'heading') {
    if (b.headingType === 'h2' || !b.headingType) h2++;
  }
  if (b.type === 'image') {
    imgs++;
    if (b.catalogId == null && !b.rel && !b.file) err(`${at}: thiếu catalogId/rel.`);
    if (!b.alt) err(`${at}: thiếu alt.`);
    if (b.alt && kwl && imgs === 1 && !b.alt.toLowerCase().includes(kwl.split(' ')[0])) warn(`${at}: alt ảnh đầu tiên nên liên quan từ khóa chính.`);
  }
  if (b.type === 'faq') {
    faqs++;
    if (!b.answer) err(`${at}: FAQ thiếu answer.`);
  }
  const text = strip(v + ' ' + (b.answer || ''));
  if (b.type !== 'image' && b.type !== 'heading') { parts.push(v); if (b.answer) parts.push(String(b.answer)); }
  words += text.split(' ').filter(Boolean).length;
  if (kwl) kw += text.toLowerCase().split(kwl).length - 1;
  for (const m of v.matchAll(/\]\((\/[^)\s]*)\)/g)) {
    const url = m[1].split('#')[0].split('?')[0];
    if (url.startsWith('/blog/')) {
      internal++;
      const bs = url.slice('/blog/'.length).replace(/\/$/, '');
      blogLinks.add(bs);
      if (bs === art.slug) err(`${at}: bài tự link tới chính nó (${m[1]}).`);
      else if (DRAFT_SLUGS.has(bs) && !POST_SLUGS.has(bs)) draftLinks.add(bs);
      else if (POSTS && bs && !POST_SLUGS.has(bs)) err(`${at}: bài /blog/${bs} không có trong danh sách bài đã đăng (link chết). Chạy find-posts.mjs để chọn bài có thật.`);
    }
    else if (PAGES.has(url)) internal++;
    else err(`${at}: link nội bộ không tồn tại: ${m[1]}`);
  }
  if (/\]\(https?:\/\/(www\.)?activefox\.vn/.test(v)) warn(`${at}: dùng đường dẫn tương đối (/dich-vu/...) thay vì URL đầy đủ cho link nội bộ.`);
});

if (contentChars > 48000) err(`Nội dung ${contentChars} ký tự, vượt giới hạn 50.000 của CMS.`);
if (words < 900) warn(`Bài mới ${words} chữ (nên ≥ 1.200 cho bài chuyên sâu).`);
if (blocks[0]?.type !== 'tldr') warn('Nên mở bài bằng 1 khối tldr (tóm tắt 2-3 câu, AI/Google hay trích).');
if (h2 < 3) warn(`Chỉ có ${h2} tiêu đề H2 (nên ≥ 4).`);
if (imgs < 2) warn(`Chỉ có ${imgs} ảnh trong bài (nên ≥ 2, chưa tính ảnh bìa).`);
if (faqs < 3) warn(`Chỉ có ${faqs} khối FAQ (nên 3-5).`);
if (internal < 2) warn(`Chỉ có ${internal} link nội bộ (nên ≥ 3: 1-2 trang dịch vụ liên quan + 1-2 bài blog khác).`);
if (kwl) {
  const density = words ? (kw / words) * 100 : 0;
  if (kw === 0) err(`Từ khóa chính "${art.focusKeyword}" không xuất hiện trong nội dung.`);
  else if (density > 2.5) warn(`Mật độ từ khóa ${density.toFixed(1)}% khá cao (nên ≤ 2%), có dấu hiệu nhồi từ khóa.`);
  const first = strip(String(blocks.find((b) => b.type === 'text' || b.type === 'tldr')?.value || '')).toLowerCase();
  if (!first.includes(kwl)) warn('Từ khóa chính nên xuất hiện trong đoạn đầu tiên.');
  if (!String(art.title).toLowerCase().includes(kwl)) warn('Từ khóa chính nên có trong title.');
}


// ---------- Kiểm tra nội dung (câu, khẳng định, nguồn, giá) ----------
const sentencesOf = (v) =>
  String(v || '').split(/\n+/).flatMap((line) => strip(line.replace(/^\s*(-|\d+\.)\s+/, '')).split(/(?<=[.!?…])\s+/)).map((x) => x.trim()).filter((x) => x.length > 1);
const wc = (x) => x.split(' ').filter(Boolean).length;
const clip = (x, n = 90) => (x.length > n ? x.slice(0, n - 1).trimEnd() + '…' : x);
const allSentences = parts.flatMap(sentencesOf);

// 1) Độ dài câu (style guide: trung bình ≤ 25 từ/câu)
if (allSentences.length >= 8) {
  const lens = allSentences.map(wc);
  const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
  const longOnes = allSentences.filter((x) => wc(x) > 40);
  if (avg > 25) warn(`Câu trung bình ${avg.toFixed(1)} từ (mục tiêu ≤ 25). Cắt bớt câu dài, xen câu ngắn cho dễ đọc trên điện thoại.`);
  if (longOnes.length >= 3) warn(`${longOnes.length} câu dài hơn 40 từ, ví dụ: "${clip(longOnes[0], 100)}"`);
}

// 2) Khẳng định tuyệt đối về sức khỏe. Mức MẠNH là lỗi (trừ khi đang phủ định/bác bỏ), mức NHẸ là cảnh báo.
const NEG = /(không|chưa|đừng|chẳng|tránh|hiểu lầm|ngộ nhận|không phải|đâu phải|chớ)[^.!?]{0,40}$/i;
const STRONG = [
  /chữa (khỏi|dứt điểm|hết|lành)/i, /khỏi (hẳn|hoàn toàn|bệnh)/i, /(đảm bảo|cam kết) (giảm|khỏi|hết|hiệu quả|kết quả)/i,
  /không (có )?(tác dụng phụ|rủi ro)/i, /tuyệt đối an toàn/i, /(giảm|hết|biến mất) (đau|mỡ|cân)[^.!?]{0,15}(ngay lập tức|tức thì|vĩnh viễn|trong \d+ (ngày|tuần))/i,
  /chắc chắn (sẽ )?(giảm|khỏi|hết|có kết quả|thành công)/i,
];
const SOFT = [/100\s?%/i, /thần kỳ|thần dược|phép màu/i, /ngay lập tức|tức thì/i, /tuyệt đối/i, /hoàn toàn (khỏi|hết|biến mất)/i, /mãi mãi|vĩnh viễn/i];
const claimHits = [];
for (const sen of allSentences) {
  for (const [list, level] of [[STRONG, 'strong'], [SOFT, 'soft']]) {
    for (const re of list) {
      const m = re.exec(sen);
      if (!m) continue;
      const negated = NEG.test(sen.slice(0, m.index));
      if (negated) break; // đang phủ định/bác bỏ hiểu lầm ("không phải thần kỳ") thì không phải khẳng định
      if (/["“”']\s?$/.test(sen.slice(Math.max(0, m.index - 2), m.index))) break; // thuật ngữ đặt trong ngoặc kép (đang nhắc lại)
      claimHits.push({ sen, level });
      break;
    }
  }
}
const seenClaim = new Set();
for (const c of claimHits) {
  if (seenClaim.has(c.sen)) continue;
  seenClaim.add(c.sen);
  const msg = `Khẳng định mạnh về kết quả/sức khỏe: "${clip(c.sen, 110)}"`;
  if (c.level === 'strong') err(msg + ' → sửa thành diễn đạt thận trọng ("có thể hỗ trợ", "giúp giảm cảm giác...").');
  else { warn(msg); note(`Khẳng định mạnh: "${clip(c.sen, 80)}"`); }
}

// 3) Số liệu / nghiên cứu phải kèm nguồn
const STAT = /\d+([.,]\d+)?\s?%|nghiên cứu|các nhà khoa học|chuyên gia (cho biết|khuyến cáo)|theo (một )?(khảo sát|thống kê|báo cáo)/i;
const SRC = /(theo\s+(WHO|ACSM|CDC|NSCA|NIH|AHA|Harvard|Mayo|Hiệp hội|Tổ chức|Bộ Y tế|[A-ZĐ][\wÀ-ỹ]+\s+\(?(19|20)\d{2})|nguồn\s*:|\bWHO\b|ACSM|\bCDC\b|NSCA|\bNIH\b|PubMed|Harvard|Mayo Clinic|Journal|Tạp chí|\((19|20)\d{2}\)|\b(19|20)\d{2}\b)/i;
const unsourced = allSentences.filter((x) => STAT.test(x) && !SRC.test(x));
// Bài có mục "Nguồn tham khảo" (có năm) ở cuối: không bắt từng câu, chỉ nhắc đối chiếu số liệu với mục đó.
const hasSourceSection = /ngu[ồo]n tham kh[ảa]o\s*:?\**[^]{0,400}?(19|20)\d{2}/i.test(parts.join(' '));
if (unsourced.length && hasSourceSection) {
  const nums = [...new Set(unsourced.flatMap((x) => x.match(/\d+([.,]\d+)?\s?%/g) || []))].slice(0, 6);
  warn(`Bài có mục Nguồn tham khảo. Người duyệt cần đối chiếu số liệu trong bài${nums.length ? ` (${nums.join(', ')})` : ''} với đúng nguồn đó.`);
  note(`Đối chiếu số liệu${nums.length ? ` (${nums.join(', ')})` : ''} với mục Nguồn tham khảo cuối bài.`);
} else if (unsourced.length) {
  warn(`${unsourced.length} câu có số liệu/nghiên cứu nhưng chưa nêu nguồn (WHO, ACSM, năm công bố...). Có nguồn thật thì ghi, không chắc thì bỏ:`);
  for (const x of unsourced.slice(0, 6)) { console.log(`      · "${clip(x, 110)}"`); note(`Số liệu chưa rõ nguồn: "${clip(x, 80)}"`); }
}

// 4) Giá, ưu đãi (dễ lỗi thời)
const PRICE = /\d[\d.,]*\s?(k|nghìn|ngàn|triệu|đồng|vnđ|vnd|đ)\b|₫|khuyến mãi|ưu đãi|giảm giá/i;
const priced = allSentences.filter((x) => PRICE.test(x));
if (priced.length) {
  warn(`${priced.length} câu nhắc giá/ưu đãi (dễ lỗi thời, style guide khuyên không ghi): "${clip(priced[0], 90)}"`);
  note(`Có nhắc giá/ưu đãi, kiểm tra còn đúng không: "${clip(priced[0], 70)}"`);
}

// 5) Giọng văn (style-guide.md)
const STYLE = [
  [/chúng (tôi|em|mình)\b/gi, 'dùng "chúng tôi/chúng em" (style guide: dùng "Active Fox" hoặc tên lớp)'],
  [/\b(cực kỳ|siêu|tuyệt vời|hoàn hảo|đỉnh cao)\b/gi, 'từ cảm thán/quảng cáo ("cực kỳ", "tuyệt vời"...)'],
  [/trong thời đại ngày nay|ai cũng biết rằng|như chúng ta đã biết/gi, 'mở bài sáo rỗng'],
];
const allText = parts.join(' ');
for (const [re, label] of STYLE) {
  const n = (allText.match(re) || []).length;
  if (n) warn(`Giọng văn: ${n} chỗ ${label}.`);
}

if (draftLinks.size) { warn(`Link tới ${draftLinks.size} bài cùng đợt chưa đăng: ${[...draftLinks].join(', ')}. Phải đăng cùng đợt, nếu không link sẽ ra 404.`); note(`Link tới bài chưa đăng (${draftLinks.size} bài cùng đợt): đăng cùng lúc hoặc gỡ link.`); }

// Điểm cần người duyệt (luôn có, để CMS bắt buộc xác nhận trước khi xuất bản)
if (imgs + (art.cover ? 1 : 0) > 0) note('Ảnh có người: đã được đồng ý cho đăng chưa?');
if (blogLinks.size) note(`Link sang ${blogLinks.size} bài khác: bấm thử xem đúng bài cần dẫn.`);
if (/(\d+\s?(phút|giờ|buổi|tuần|ngày))/i.test(allText) && /(nên tập|mỗi tuần|tối đa|tối thiểu|khuyến nghị|liều)/i.test(allText)) note('Có khuyến nghị tần suất/thời lượng: HLV hoặc chuyên gia xác nhận phù hợp.');

try {
  fs.writeFileSync(path.join(path.dirname(path.resolve(file)), 'review-notes.json'), JSON.stringify({ notes: reviewNotes }, null, 2), 'utf8');
} catch { /* thư mục chỉ đọc thì bỏ qua */ }

console.log(`Số chữ: ${words} | H2: ${h2} | Ảnh: ${imgs} | FAQ: ${faqs} | Link nội bộ: ${internal} | Từ khóa chính: ${kw} lần`);
if (warns.length) console.log('\nCảnh báo:\n' + warns.map((w) => '  - ' + w).join('\n'));
if (reviewNotes.length) console.log('\nCẦN NGƯỜI DUYỆT KIỂM TRA (sẽ hiện thành checklist trong CMS):\n' + reviewNotes.map((n) => '  - ' + n).join('\n'));
if (errors.length) {
  console.log('\nLỖI:\n' + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}
console.log('\nBài hợp lệ.');
