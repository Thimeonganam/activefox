#!/usr/bin/env node
/**
 * Tìm bài đã có liên quan tới một từ khóa/chủ đề. Dùng TRƯỚC khi viết để
 *   (1) phát hiện trùng từ khóa (hai bài cùng nhắm một từ khóa sẽ tranh thứ hạng của nhau),
 *   (2) chọn bài để gắn link nội bộ.
 *
 *   node .agents/skills/viet-bai-seo/scripts/find-posts.mjs "massage thể thao cho runner" [từ phụ ...] [--limit 8]
 *
 * Cần chạy fetch-posts.mjs trước (tạo blog-drafts/_catalog/posts.json). Cũng quét các bản nháp
 * đang soạn trong blog-drafts/*\/article.json để không viết hai lần cùng một chủ đề.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const li = args.indexOf('--limit');
const limit = li >= 0 ? Number(args[li + 1]) || 8 : 8;
const words = args.filter((a, i) => !a.startsWith('--') && !(li >= 0 && i === li + 1));
if (words.length === 0) {
  console.error('Cách dùng: find-posts.mjs "<từ khóa chính>" [từ phụ ...] [--limit N]');
  process.exit(1);
}

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
const STOP = new Set('la gi cho va cua nhu the nao co khong de trong khi voi mot cac nhung duoc se tai tu den ve o thi hay can phai nen'.split(' '));
const toks = (s) => [...new Set(norm(s).split(/[^a-z0-9]+/).filter((t) => t && !STOP.has(t) && t.length > 1))];

const file = path.resolve('blog-drafts', '_catalog', 'posts.json');
if (!fs.existsSync(file)) {
  console.error('Chưa có posts.json. Chạy trước: node .agents/skills/viet-bai-seo/scripts/fetch-posts.mjs');
  process.exit(1);
}
const posts = JSON.parse(fs.readFileSync(file, 'utf8')).posts.map((p) => ({ ...p, where: 'đã đăng' }));

// Bản nháp đang soạn trên máy
const draftsDir = path.resolve('blog-drafts');
if (fs.existsSync(draftsDir)) {
  for (const d of fs.readdirSync(draftsDir)) {
    const f = path.join(draftsDir, d, 'article.json');
    if (d.startsWith('_') || !fs.existsSync(f)) continue;
    try {
      const a = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (!posts.some((p) => p.slug === a.slug)) posts.push({ slug: a.slug || d, title: a.title || '', category: a.category || '', focusKeyword: a.focusKeyword || '', description: a.excerpt || '', where: 'nháp trên máy' });
    } catch { /* bỏ qua file hỏng */ }
  }
}

const main = words[0];
const qPhrase = norm(main).replace(/[^a-z0-9]+/g, ' ').trim();
const q = toks(words.join(' '));
const qMain = toks(main);

const scored = posts.map((p) => {
  const tTitle = new Set(toks(p.title));
  const tFk = new Set(toks(p.focusKeyword));
  const tSlug = new Set(toks(p.slug.replace(/-/g, ' ')));
  const tDesc = new Set(toks(p.description));
  const core = new Set([...tTitle, ...tFk, ...tSlug]);
  const hit = (set, arr) => arr.filter((t) => set.has(t)).length;
  const coverage = qMain.length ? hit(core, qMain) / qMain.length : 0;
  const score = hit(core, q) * 3 + hit(tDesc, q);
  const fkPhrase = norm(p.focusKeyword).replace(/[^a-z0-9]+/g, ' ').trim();
  const titlePhrase = norm(p.title).replace(/[^a-z0-9]+/g, ' ').trim();
  // Từ khóa bài cũ chỉ 1 chữ (vd "massage") quá chung, chỉ tính trùng khi khớp y hệt.
  const fkMulti = toks(p.focusKeyword).length >= 2;
  // Từ khóa bài cũ nằm TRONG từ khóa mới (vd "chạy bộ" trong "massage sau khi chạy bộ") chỉ tính trùng khi nó chiếm phần lớn từ khóa mới.
  const fkShare = qMain.length ? toks(p.focusKeyword).length / qMain.length : 0;
  const sameFk = !!fkPhrase && (fkPhrase === qPhrase || (fkMulti && (fkPhrase.includes(qPhrase) || (qPhrase.includes(fkPhrase) && fkShare >= 0.6))));
  const titleHas = qPhrase.length >= 6 && titlePhrase.includes(qPhrase);
  let level = '';
  if (sameFk || titleHas || (coverage >= 0.8 && qMain.length >= 2)) level = 'TRÙNG';
  else if (coverage >= 0.6 && qMain.length >= 2) level = 'GẦN GIỐNG';
  return { p, score, coverage, level };
}).filter((x) => x.score > 0 || x.level).sort((a, b) => (b.level ? 1 : 0) - (a.level ? 1 : 0) || b.score - a.score);

const dup = scored.filter((x) => x.level);
console.log(`Từ khóa: "${main}"${words.length > 1 ? ` (+ ${words.slice(1).join(', ')})` : ''} | Tổng ${posts.length} bài để đối chiếu`);
if (dup.length) {
  console.log('\n⚠ NGUY CƠ TRÙNG CHỦ ĐỀ (hai bài cùng nhắm một từ khóa sẽ cạnh tranh nhau):');
  for (const x of dup) console.log(`  [${x.level}] (${x.p.where}) /blog/${x.p.slug} | ${x.p.title}${x.p.focusKeyword ? ` | từ khóa: ${x.p.focusKeyword}` : ''}`);
  console.log('  → Hỏi người dùng: cập nhật/mở rộng bài cũ, hay đổi góc nhìn (từ khóa khác) cho bài mới. Không tự viết trùng.');
} else {
  console.log('\nKhông thấy bài nào trùng từ khóa. Có thể viết bài mới.');
}
const links = scored.filter((x) => !x.level && x.p.where === 'đã đăng').slice(0, limit);
console.log(`\nBài nên gắn link nội bộ (chọn 1–3 bài sát nghĩa nhất, anchor tự nhiên):`);
if (links.length === 0) console.log('  (chưa có bài liên quan rõ ràng)');
for (const x of links) console.log(`  /blog/${x.p.slug} | ${x.p.title} | ${x.p.category}`);
