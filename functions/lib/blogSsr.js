// Dựng HTML đầy đủ cho trang bài blog khi người/bot gọi /blog/<slug> mà bài chưa có file dựng sẵn
// (tức bài vừa xuất bản trong CMS sau lần deploy gần nhất). Mục đích: Google và AI đọc được nội dung,
// tiêu đề, canonical và schema ngay khi bài xuất bản, không cần build/deploy lại.
//
// Cách làm: lấy app-shell.html đang chạy (giữ nguyên script/CSS đã băm tên của lần deploy hiện tại),
// thay thẻ <head> bằng thẻ của bài và đổ nội dung bài vào <div id="root">. Khi JS tải xong, ứng dụng React
// vẽ lại trang như bình thường (giống các trang đã dựng sẵn).

const { parseMarkdownToHTML } = require('./markdownParser.cjs');

const SITE = 'https://www.activefox.vn';
const SLUG_RE = /^[a-z0-9_-]{1,120}$/;

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const safeJson = (s) => { try { return JSON.parse(s); } catch { return null; } };
const ldTag = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

// Document Firestore (pages/blog/blocks/<slug>) -> bài. Trả null nếu là bản nháp.
function parsePost(slug, data) {
  if (!data) return null;
  const meta = safeJson(data.subtitle) || {};
  if (meta.draft) return null;
  const tl = safeJson(data.mediaUrl2) || {};
  let blocks = safeJson(data.content);
  if (!Array.isArray(blocks)) blocks = [{ type: 'text', id: 'legacy', value: String(data.content || '') }];
  return {
    slug,
    title: String(data.title || ''),
    excerpt: String(data.description || ''),
    coverImg: String(data.mediaUrl || ''),
    category: meta.category || 'TẬP LUYỆN',
    authorRole: meta.authorRole || 'Tham vấn y sinh thể thao',
    // Website luôn hiển thị tên đội ngũ làm tác giả (giống BlogPost.tsx).
    author: 'Đội ngũ chuyên môn Active Fox',
    metaTitle: meta.mt || '',
    metaDesc: meta.md || '',
    date: tl.date || '',
    readTime: tl.readTime || '',
    coverImgAlt: tl.coverImgAlt || '',
    coverImgCaption: tl.coverImgCaption || '',
    coverImgSource: tl.coverImgSource || '',
    reviewedBy: tl.rv && typeof tl.rv.by === 'string' ? tl.rv.by.slice(0, 60) : '',
    reviewedRole: tl.rv && typeof tl.rv.role === 'string' ? tl.rv.role.slice(0, 60) : '',
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : null,
    blocks,
  };
}

function isoFromVi(d) {
  const m = String(d || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function renderBlock(b, post) {
  const v = String(b.value ?? '');
  switch (b.type) {
    case 'heading':
      return b.headingType === 'h3'
        ? `<h3 class="text-xl md:text-2xl font-monument text-[#2c1d11] mt-8 mb-4 uppercase tracking-tight">${esc(v)}</h3>`
        : `<h2 class="text-2xl md:text-3xl font-monument text-[#2c1d11] mt-12 mb-6 uppercase tracking-tight">${esc(v)}</h2>`;
    case 'quote':
      return `<blockquote class="my-8 pl-6 border-l-4 border-brand-orange italic text-[#bd7a58] font-sans font-light text-base md:text-lg bg-neutral-50 py-4 pr-4 rounded-r-xl">${esc(v)}</blockquote>`;
    case 'tldr':
      return `<div class="my-8 bg-[#f0f7f4] border border-emerald-200/70 rounded-2xl p-6 md:p-8"><span class="text-[10px] font-monument uppercase tracking-widest text-emerald-700 block mb-2">Tóm tắt nhanh</span><div class="text-neutral-800 font-sans text-base md:text-lg leading-8">${parseMarkdownToHTML(v)}</div></div>`;
    case 'faq':
      return `<div class="my-6 border border-neutral-200/70 rounded-2xl p-6 md:p-7 bg-white"><h3 class="text-base md:text-lg font-bold text-[#2c1d11] font-sans m-0 mb-2">Q. ${esc(v)}</h3><div class="text-neutral-800 font-sans text-base md:text-lg leading-8 pl-6">${parseMarkdownToHTML(String(b.answer ?? ''))}</div></div>`;
    case 'image':
      if (!v) return '';
      return `<figure class="my-8 mx-auto"><img src="${esc(v)}" alt="${esc(b.altText || b.caption || post.title)}" loading="lazy" class="w-full rounded-2xl" referrerpolicy="no-referrer" />${b.caption || b.imageSource ? `<figcaption class="text-center text-xs text-[#bd7a58] italic mt-3">${esc(b.caption || '')}${b.imageSource ? ` (Nguồn: ${esc(b.imageSource)})` : ''}</figcaption>` : ''}</figure>`;
    case 'card_grid': {
      const items = safeJson(v);
      if (!Array.isArray(items) || !items.length) return '';
      return `<div class="grid grid-cols-1 md:grid-cols-2 gap-6 my-8">${items.map((it) => `<div class="p-6 bg-white border border-neutral-200/60 rounded-2xl"><h4 class="font-bold text-[#2c1d11] mb-2 font-sans">${esc(it.title)}</h4><p class="text-sm text-neutral-700 font-sans leading-relaxed">${esc(it.description)}</p></div>`).join('')}</div>`;
    }
    case 'table': {
      const t = safeJson(v);
      // Hai dạng lưu: { header: true, rows: [[hàng tiêu đề], ...] } (soạn trong CMS) hoặc { header: [..], rows: [..] } (nhập từ AI)
      if (!t || !Array.isArray(t.rows)) return '';
      const rows = Array.isArray(t.header) ? [t.header, ...t.rows] : t.rows;
      if (!rows.length) return '';
      const hasHead = Array.isArray(t.header) || t.header === true;
      return `<div class="my-8 overflow-x-auto"><table class="w-full border-collapse text-sm font-sans"><tbody>${rows.map((row, r) => `<tr>${(Array.isArray(row) ? row : []).map((c) => (r === 0 && hasHead ? `<th class="border border-neutral-200 bg-neutral-50 px-4 py-2.5 text-left font-bold text-[#2c1d11]">${esc(c)}</th>` : `<td class="border border-neutral-200 px-4 py-2.5 text-neutral-800">${esc(c)}</td>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    default: // text: markdown (cho phép HTML thô như trang chính)
      return `<div class="text-neutral-800 font-sans font-normal text-base md:text-lg leading-8">${parseMarkdownToHTML(v)}</div>`;
  }
}

function renderBody(post) {
  const isoDate = isoFromVi(post.date);
  const reviewer = post.reviewedBy
    ? `<p class="text-sm text-neutral-700 mt-1.5">Duyệt chuyên môn: <b>${esc(post.reviewedBy)}</b>${post.reviewedRole ? `, ${esc(post.reviewedRole)}` : ''}</p>`
    : '';
  return (
    `<main class="w-full bg-[#fdfbf9] min-h-screen text-[#1a100c] pt-[12vh] md:pt-[15vh] pb-32">` +
    `<section class="max-w-5xl mx-auto px-6 mb-8"><nav class="text-xs text-neutral-400 mb-6"><a href="/blog">Blog</a></nav>` +
    `<p class="text-xs text-neutral-500 mb-4">${esc(post.category)}${post.date ? ` · <time${isoDate ? ` datetime="${isoDate}"` : ''}>${esc(post.date)}</time>` : ''}${post.readTime ? ` · ${esc(post.readTime)}` : ''}</p>` +
    `<h1 class="text-3xl md:text-5xl font-monument uppercase tracking-tight text-[#2c1d11] leading-[1.2] mb-8">${esc(post.title)}</h1>` +
    `<div class="py-6 border-y border-neutral-200/60"><p class="text-sm font-bold text-[#2c1d11] m-0">${esc(post.author)}</p><p class="text-[10px] text-neutral-400 uppercase tracking-widest font-bold m-0">${esc(post.authorRole)}</p>${reviewer}</div></section>` +
    (post.coverImg ? `<section class="max-w-6xl mx-auto px-6 mb-16"><img src="${esc(post.coverImg)}" alt="${esc(post.coverImgAlt || post.title)}" class="w-full rounded-[2.5rem]" referrerpolicy="no-referrer" />${post.coverImgCaption || post.coverImgSource ? `<p class="text-center text-xs text-neutral-400 mt-3">${esc(post.coverImgCaption)}${post.coverImgSource ? ` (Nguồn: ${esc(post.coverImgSource)})` : ''}</p>` : ''}</section>` : '') +
    `<section class="max-w-5xl mx-auto px-6 mb-20"><article class="space-y-6">${post.blocks.map((b) => renderBlock(b, post)).join('\n')}</article></section>` +
    `</main>`
  );
}

function schemasFor(post) {
  const url = `${SITE}/blog/${post.slug}`;
  const isoDate = isoFromVi(post.date) || new Date().toISOString().slice(0, 10);
  const isoModified = post.updatedAt ? new Date(post.updatedAt).toISOString().slice(0, 10) : isoDate;
  const out = [
    {
      '@context': 'https://schema.org', '@type': 'Article',
      headline: post.title, description: post.excerpt, image: post.coverImg,
      datePublished: isoDate, dateModified: isoModified,
      author: { '@type': 'Organization', name: post.author, url: SITE },
      publisher: { '@type': 'Organization', name: 'Active Fox', logo: { '@type': 'ImageObject', url: 'https://i.postimg.cc/Hx3dJ54h/Noi-dung-doan-van-ban-cua-ban-(9).png' } },
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      articleSection: post.category, inLanguage: 'vi-VN',
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE}/blog` },
        { '@type': 'ListItem', position: 3, name: post.title, item: url },
      ],
    },
  ];
  const faqs = post.blocks.filter((b) => b && b.type === 'faq' && String(b.value || '').trim() && String(b.answer || '').trim());
  if (faqs.length) {
    out.push({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: faqs.map((b) => ({ '@type': 'Question', name: String(b.value).trim(), acceptedAnswer: { '@type': 'Answer', text: String(b.answer).trim() } })),
    });
  }
  return out;
}

// Thay các thẻ SEO mặc định của app-shell bằng thẻ của trang này
function withHead(shell, { title, description, canonical, image, type, robots, schemas }) {
  let html = shell
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="description"[^>]*>/gi, '')
    .replace(/<meta\s+name="robots"[^>]*>/gi, '')
    .replace(/<meta\s+(?:name|property)="(?:og|twitter):[^"]*"[^>]*>/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>/gi, '');
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<meta name="robots" content="${robots}" />`,
    canonical ? `<link rel="canonical" href="${esc(canonical)}" />` : '',
    `<meta property="og:type" content="${type}" />`,
    canonical ? `<meta property="og:url" content="${esc(canonical)}" />` : '',
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    image ? `<meta property="og:image" content="${esc(image)}" />` : '',
    '<meta property="og:locale" content="vi_VN" />',
    '<meta property="og:site_name" content="Active Fox" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    canonical ? `<meta name="twitter:url" content="${esc(canonical)}" />` : '',
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    image ? `<meta name="twitter:image" content="${esc(image)}" />` : '',
    ...(schemas || []).map(ldTag),
  ].filter(Boolean).join('\n    ');
  return html.replace(/<\/head>/i, `    ${tags}\n  </head>`);
}

/** Trang bài đầy đủ. Trả null nếu shell không đúng dạng (khi đó nên trả shell nguyên bản). */
function renderPostPage(shell, post) {
  if (!shell.includes('<div id="root"></div>')) return null;
  const html = withHead(shell, {
    title: post.metaTitle ? `${post.metaTitle} | Active Fox` : `${post.title} | Active Fox Blog`,
    description: post.metaDesc || post.excerpt,
    canonical: `${SITE}/blog/${post.slug}`,
    image: post.coverImg,
    type: 'article',
    robots: 'index,follow,max-image-preview:large,max-snippet:-1',
    schemas: schemasFor(post),
  });
  return html.replace('<div id="root"></div>', `<div id="root">${renderBody(post)}</div>`);
}

/** Trang "không tìm thấy": giữ shell để ứng dụng tự hiện thông báo, nhưng báo noindex. */
function renderNotFoundPage(shell) {
  return withHead(shell, {
    title: 'Không tìm thấy bài viết | Active Fox',
    description: 'Đường dẫn bài viết không tồn tại hoặc đã được thay đổi.',
    canonical: '',
    image: '',
    type: 'website',
    robots: 'noindex,nofollow',
    schemas: [],
  });
}

// ---------- Sitemap ----------
const locsOf = (xml) => [...String(xml || '').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);

/** Gộp sitemap tĩnh (do prerender sinh) với các bài đã xuất bản chưa có trong đó. */
function mergeSitemap(staticXml, indexRows) {
  const have = new Set(locsOf(staticXml).map((u) => u.replace(/\/$/, '')));
  const extra = [];
  for (const row of indexRows || []) {
    const slug = row && row.id;
    if (!slug || !SLUG_RE.test(slug)) continue;
    const loc = `${SITE}/blog/${slug}`;
    if (have.has(loc)) continue;
    let tl = {}; try { tl = JSON.parse((row.data && row.data.mediaUrl2) || '{}'); } catch { /* bỏ qua */ }
    const iso = isoFromVi(tl.date);
    extra.push(`  <url>\n    <loc>${loc}</loc>${iso ? `\n    <lastmod>${iso}</lastmod>` : ''}\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>`);
  }
  if (!staticXml || !staticXml.includes('</urlset>')) {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${extra.join('\n')}\n</urlset>\n`;
  }
  return staticXml.replace('</urlset>', `${extra.join('\n')}${extra.length ? '\n' : ''}</urlset>`);
}

module.exports = { SITE, SLUG_RE, parsePost, renderPostPage, renderNotFoundPage, mergeSitemap, locsOf };
