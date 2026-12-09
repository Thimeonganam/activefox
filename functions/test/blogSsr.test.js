const assert = require('node:assert/strict');
const s = require('../lib/blogSsr');

const SHELL = `<!doctype html><html lang="vi"><head>
<meta charset="UTF-8" />
<title>Active Fox - mặc định</title>
<meta name="description" content="mô tả mặc định" />
<meta property="og:type" content="website" />
<meta property="og:title" content="mặc định" />
<meta property="og:image:width" content="2686" />
<meta name="twitter:card" content="summary" />
<link rel="canonical" href="https://www.activefox.vn/" />
<script type="application/ld+json">{"@type":"WebSite"}</script>
</head><body><div id="root"></div><script src="/assets/index-abc.js"></script></body></html>`;

const doc = {
  title: 'Foam rolling có thay thế massage không? <b>',
  description: 'Mô tả ngắn "có nháy"',
  mediaUrl: 'https://example.com/cover.jpg',
  subtitle: JSON.stringify({ category: 'MASSAGE', authorRole: 'Tham vấn', mt: 'Meta title tuỳ chỉnh', md: 'Meta desc tuỳ chỉnh' }),
  mediaUrl2: JSON.stringify({ date: '12/11/2026', readTime: '8 phút đọc', coverImgAlt: 'alt bìa', rv: { by: 'Nguyễn Văn A', role: 'HLV trưởng' } }),
  updatedAt: Date.UTC(2026, 10, 13),
  content: JSON.stringify([
    { id: '1', type: 'tldr', value: 'Tóm tắt có [link](/dich-vu/massage-tri-lieu) và **đậm**.' },
    { id: '2', type: 'heading', headingType: 'h2', value: 'Mục <script>alert(1)</script>' },
    { id: '3', type: 'text', value: 'Đoạn văn.\n- ý một\n- ý hai' },
    { id: '4', type: 'image', value: 'https://example.com/a.jpg', altText: 'ảnh a', caption: 'chú thích' },
    { id: '5', type: 'table', value: JSON.stringify({ header: ['A', 'B'], rows: [['1', '2']] }) },
    { id: '6', type: 'table', value: JSON.stringify({ header: true, rows: [['H1', 'H2'], ['x', 'y']] }) },
    { id: '7', type: 'card_grid', value: JSON.stringify([{ title: 'T1', description: 'D1' }]) },
    { id: '8', type: 'faq', value: 'Hỏi gì?', answer: 'Đáp **vậy**.' },
  ]),
};

// --- parsePost ---
const post = s.parsePost('foam-rolling', doc);
assert.equal(post.category, 'MASSAGE');
assert.equal(post.reviewedBy, 'Nguyễn Văn A');
assert.equal(s.parsePost('x', { ...doc, subtitle: JSON.stringify({ draft: true }) }), null, 'bản nháp phải trả null');
assert.equal(s.parsePost('x', null), null);

// --- renderPostPage ---
const html = s.renderPostPage(SHELL, post);
assert.ok(html.includes('<title>Meta title tuỳ chỉnh | Active Fox</title>'), 'title lấy từ metaTitle');
assert.equal((html.match(/<title>/g) || []).length, 1, 'chỉ 1 thẻ title');
assert.ok(!html.includes('mô tả mặc định') && !html.includes('mặc định</title>'), 'bỏ thẻ mặc định');
assert.equal((html.match(/rel="canonical"/g) || []).length, 1, 'chỉ 1 canonical');
assert.ok(html.includes('<link rel="canonical" href="https://www.activefox.vn/blog/foam-rolling" />'));
assert.ok(html.includes('content="Meta desc tuỳ chỉnh"'));
assert.ok(html.includes('og:type" content="article"'));
assert.ok(!html.includes('og:image:width'), 'bỏ og:image:width mặc định');
assert.ok(html.includes('content="index,follow'), 'cho phép index');
assert.ok(html.includes('{"@type":"WebSite"}'), 'giữ schema chung của site');
assert.ok(html.includes('"@type":"FAQPage"') && html.includes('"@type":"Article"') && html.includes('"@type":"BreadcrumbList"'));
assert.ok(html.includes('"datePublished":"2026-11-12"') && html.includes('"dateModified":"2026-11-13"'));
assert.ok(html.includes('<div id="root"><main'), 'nội dung nằm trong #root');
// chống XSS trong tiêu đề/heading do thoát ký tự
assert.ok(html.includes('Foam rolling có thay thế massage không? &lt;b&gt;'));
assert.ok(html.includes('Mục &lt;script&gt;alert(1)&lt;/script&gt;'));
assert.ok(!/<script>alert/.test(html));
// nội dung
assert.ok(html.includes('<h1'), 'có h1');
assert.ok(html.includes('href="/dich-vu/massage-tri-lieu"'), 'link markdown trong TL;DR được dựng');
assert.ok(html.includes('<strong'), 'in đậm');
assert.ok(html.includes('<li'), 'danh sách');
assert.ok(html.includes('alt="ảnh a"'));
assert.ok(html.includes('<th') && html.includes('>A</th>') && html.includes('>H1</th>'), 'bảng 2 dạng');
assert.ok(html.includes('T1') && html.includes('D1'), 'card grid');
assert.ok(html.includes('Q. Hỏi gì?'));
assert.ok(html.includes('Duyệt chuyên môn: <b>Nguyễn Văn A</b>, HLV trưởng'));
assert.ok(html.includes('<script src="/assets/index-abc.js">'), 'giữ script của ứng dụng');

// shell không đúng dạng -> null (để handler trả shell nguyên bản)
assert.equal(s.renderPostPage('<html><body></body></html>', post), null);

// --- not found ---
const nf = s.renderNotFoundPage(SHELL);
assert.ok(nf.includes('noindex,nofollow'));
assert.ok(!nf.includes('rel="canonical"'));

// --- sitemap ---
const staticXml = `<?xml version="1.0"?><urlset xmlns="x"><url><loc>https://www.activefox.vn/</loc></url><url><loc>https://www.activefox.vn/blog/da-co</loc></url></urlset>`;
const rows = [
  { id: 'da-co', data: { mediaUrl2: '{}' } },
  { id: 'bai-moi', data: { mediaUrl2: JSON.stringify({ date: '12/11/2026' }) } },
  { id: 'Slug Hỏng!', data: {} },
];
const sm = s.mergeSitemap(staticXml, rows);
assert.ok(sm.includes('https://www.activefox.vn/blog/bai-moi'));
assert.ok(sm.includes('<lastmod>2026-11-12</lastmod>'));
assert.equal((sm.match(/blog\/da-co/g) || []).length, 1, 'không nhân đôi bài đã có');
assert.ok(!sm.includes('Slug'), 'bỏ slug không hợp lệ');
assert.ok(sm.trim().endsWith('</urlset>'));
// static rỗng/hỏng vẫn ra XML hợp lệ
assert.ok(s.mergeSitemap('', rows).includes('<urlset'));

console.log('blogSsr.test.js OK');
