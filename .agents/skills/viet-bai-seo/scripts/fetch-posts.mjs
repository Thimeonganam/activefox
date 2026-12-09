#!/usr/bin/env node
/**
 * Lấy danh sách bài blog ĐÃ ĐĂNG trên website (chỉ chữ, nhẹ) để biết bài nào đã có:
 * tránh viết trùng chủ đề/từ khóa và để gắn link nội bộ sang bài liên quan.
 *
 *   node .agents/skills/viet-bai-seo/scripts/fetch-posts.mjs
 *
 * Ghi blog-drafts/_catalog/posts.json: [{ slug, title, category, focusKeyword, description }].
 * Đọc document siteCache/blogIndex (bài nháp không có trong đó). Không cần đăng nhập.
 */
import fs from 'node:fs';
import path from 'node:path';
import { getSiteCacheDoc } from './_firestore.mjs';

const doc = await getSiteCacheDoc('blogIndex');
if (!doc || !Array.isArray(doc.posts)) {
  console.log('Chưa đọc được danh sách bài (siteCache/blogIndex trống). Mở CMS > Bài viết một lần để index được tạo lại.');
} else {
  const posts = doc.posts.map((p) => {
    const d = p.data || {};
    let meta = {};
    try { meta = JSON.parse(d.subtitle || '{}'); } catch { /* bỏ qua */ }
    return {
      slug: p.id,
      title: d.title || '',
      category: meta.category || '',
      focusKeyword: meta.fk || '',
      description: String(d.description || '').slice(0, 300),
    };
  }).sort((a, b) => a.slug.localeCompare(b.slug));

  const OUT = path.resolve('blog-drafts', '_catalog');
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, 'posts.json');
  fs.writeFileSync(file, JSON.stringify({ fetchedAt: new Date().toISOString(), posts }, null, 2), 'utf8');
  const byCat = {};
  for (const p of posts) byCat[p.category || '(chưa rõ)'] = (byCat[p.category || '(chưa rõ)'] || 0) + 1;
  console.log(`Đã lấy ${posts.length} bài đã đăng. Ghi ${file}`);
  console.log('Theo chuyên mục: ' + Object.entries(byCat).map(([c, n]) => `${c} (${n})`).join(', '));
  console.log(`Bài có từ khóa chính ghi sẵn: ${posts.filter((p) => p.focusKeyword).length}/${posts.length}`);
}
