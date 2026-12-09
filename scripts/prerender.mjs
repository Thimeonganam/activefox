/**
 * Prerender SPA -> static HTML cho từng route.
 *
 * Lý do: activefox.vn là React SPA, HTML gốc chỉ có <div id="root"></div>.
 * Google chạy được JS nên vẫn đọc, nhưng crawler AI (GPTBot, PerplexityBot,
 * ClaudeBot...) phần lớn KHÔNG chạy JS -> tụi nó thấy trang trống, không trích
 * dẫn được. Script này chạy sau `vite build`: mở từng route bằng Chrome thật,
 * đợi React render xong, rồi lưu HTML đã render thành file tĩnh.
 *
 * Firebase Hosting ưu tiên file tĩnh trước rewrite, nên /tri-lieu sẽ được phục
 * vụ từ dist/tri-lieu/index.html thay vì rơi vào SPA fallback.
 *
 * Chạy: node scripts/prerender.mjs   (tự động chạy qua `npm run build`)
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, '..', 'dist');
const PORT = 4178;

// Route tĩnh lấy từ <Route> trong src/App.tsx. Bỏ /cms/* (trang quản trị, đã
// Disallow trong robots.txt). Route blog được tự dò thêm ở dưới.
const STATIC_ROUTES = [
  '/',
  '/bo-mon/fox-strength',
  '/bo-mon/fox-run',
  '/bo-mon/do-khop',
  '/bo-mon/hybrid-training',
  '/bo-mon/hyrox',
  '/bo-mon/next-gen-foundation',
  '/dich-vu',
  '/dich-vu/group-training',
  '/dich-vu/gym',
  '/dich-vu/massage-tri-lieu',
  '/dich-vu/ice-bath',
  '/dich-vu/cong-nghe-cao',
  '/huan-luyen-vien',
  '/tri-lieu',
  '/lich-tap',
  '/chinh-sach-bao-mat',
  '/blog',
  '/landing/sports-massage',
  '/landing/do-khop',
  '/landing/fox-run',
  '/landing/hyrox',
  '/landing/gym',
  '/landing/fox-activate',
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

// Server tĩnh tối giản, fallback về shell rỗng giống Firebase Hosting.
function startServer(shellHtml) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      const filePath = path.join(DIST, urlPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(shellHtml);
    });
    server.listen(PORT, () => resolve(server));
  });
}

// GSAP/ScrollTrigger để nhiều section ở opacity:0 cho tới khi cuộn tới. Nếu chụp
// nguyên trạng thì HTML tĩnh sẽ đầy inline opacity:0 -> nội dung coi như bị ẩn.
// Nên cuộn hết trang cho animation chạy, rồi ép mọi thứ về trạng thái hiện.
async function revealAll(page) {
  await page.evaluate(async () => {
    await new Promise((done) => {
      let y = 0;
      const step = () => {
        y += window.innerHeight;
        window.scrollTo(0, y);
        if (y < document.body.scrollHeight) setTimeout(step, 90);
        else { window.scrollTo(0, 0); setTimeout(done, 350); }
      };
      step();
    });
  });

  await page.evaluate(() => {
    document.querySelectorAll('[style]').forEach((el) => {
      const s = el.style;
      if (s.opacity !== '' && parseFloat(s.opacity) < 1) s.opacity = '1';
      if (s.visibility === 'hidden') s.visibility = 'visible';
      // GSAP hay để lại translate/scale của trạng thái "trước khi animate vào"
      if (s.transform && s.transform !== 'none') s.transform = 'none';
    });
    // clip-path dùng cho hiệu ứng reveal cũng có thể che mất chữ
    document.querySelectorAll('[style*="clip-path"]').forEach((el) => {
      el.style.clipPath = 'none';
    });
  });
}

/**
 * index.html có sẵn 1 bộ thẻ SEO mặc định (title, description, canonical, og:*)
 * cho trang chủ. Khi React chạy, react-helmet-async CHÈN THÊM bộ thẻ của trang
 * hiện tại chứ không xoá bộ cũ -> HTML tĩnh bị nhân đôi.
 *
 * Nguy hiểm nhất là canonical: bản mặc định trỏ về "https://www.activefox.vn/", nên
 * nếu để nguyên thì mọi trang đều tự khai báo "bản gốc của tôi là trang chủ"
 * và sẽ bị loại khỏi index.
 *
 * Thẻ do Helmet quản lý có thuộc tính data-rh. Vậy: chỗ nào có bản Helmet thì
 * xoá bản mặc định đi, chỗ nào không có thì giữ nguyên bản mặc định.
 */
async function dedupeHead(page, canonicalUrl) {
  return page.evaluate((canonicalUrl) => {
    const removed = [];

    // <title>: document.title luôn là giá trị đúng của route hiện tại. Gộp về
    // đúng 1 thẻ thay vì đoán thẻ nào mới thẻ nào cũ.
    const titles = [...document.head.querySelectorAll('title')];
    if (titles.length > 1) {
      const good = document.title;
      titles.slice(1).forEach((t) => { t.remove(); removed.push('title'); });
      titles[0].textContent = good;
    }

    // meta/link: Helmet chèn bản của route vào CUỐI head, nên bản sau cùng là bản
    // đúng; các bản trước là mặc định của index.html.
    const selectors = [
      'meta[name="description"]',
      'meta[name="keywords"]',
      'meta[name="robots"]',
      'meta[property^="og:"]',
      'meta[name^="twitter:"]',
      'link[rel="canonical"]',
    ];
    const byKey = new Map();
    for (const sel of selectors) {
      for (const el of document.head.querySelectorAll(sel)) {
        const key =
          el.getAttribute('property') || el.getAttribute('name') || `rel:${el.getAttribute('rel')}`;
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push(el);
      }
    }
    for (const [key, els] of byKey) {
      if (els.length < 2) continue;
      els.slice(0, -1).forEach((e) => { e.remove(); removed.push(key); });
    }

    // Trang không dùng component SEO (mấy landing page chạy quảng cáo) sẽ giữ
    // canonical mặc định trỏ về trang chủ -> tự khai báo mình là bản sao của
    // trang chủ. Ép về đúng URL của chính nó.
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    const fixedCanonical = canonical.getAttribute('href') !== canonicalUrl;
    canonical.setAttribute('href', canonicalUrl);

    const ogUrl = document.head.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', canonicalUrl);

    return { removed, fixedCanonical };
  }, canonicalUrl);
}

async function renderRoute(browser, route) {
  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(60000);
  // Ảnh/font không ảnh hưởng HTML, chặn cho nhanh
  await page.setRequestInterception(true);
  page.on('request', (r) => {
    if (['image', 'media', 'font'].includes(r.resourceType())) r.abort().catch(() => {});
    else r.continue().catch(() => {});
  });

  // Không dùng networkidle: Firestore giữ kết nối long-polling nên mạng không
  // bao giờ "idle". Chờ theo nội dung đã render thay vì chờ mạng.
  await page.goto(`http://127.0.0.1:${PORT}${route}`, { waitUntil: 'domcontentloaded' });
  // Đợi React mount thật sự (không chỉ là div rỗng)
  await page.waitForFunction(
    () => {
      const root = document.getElementById('root');
      return root && root.innerText && root.innerText.trim().length > 200;
    },
    { timeout: 30000 }
  ).catch(() => {});

  // Bài blog nạp thân bài từ Firestore sau khi menu đã hiện -> chờ tới khi bài thật
  // sự xuất hiện (nếu không, bản chụp chỉ có menu/footer).
  if (route.startsWith('/blog/')) {
    await page.waitForFunction(
      () => (document.getElementById('root')?.innerText || '').trim().length > 1500,
      { timeout: 30000 }
    ).catch(() => {});
  }

  // Trang danh sách /blog cũng nạp bài từ Firestore -> chờ danh sách thật hiện đủ.
  if (route === '/blog') {
    await page.waitForFunction(
      () => (document.getElementById('root')?.innerText || '').trim().length > 5000,
      { timeout: 30000 }
    ).catch(() => {});
  }

  await revealAll(page);
  const canonicalUrl = 'https://www.activefox.vn' + (route === '/' ? '/' : route);
  const { removed, fixedCanonical } = await dedupeHead(page, canonicalUrl);

  const html = await page.evaluate(() => '<!doctype html>\n' + document.documentElement.outerHTML);
  const title = await page.title();
  const textLen = await page.evaluate(() => (document.getElementById('root')?.innerText || '').trim().length);
  await page.close();
  return { html, title, textLen, removed, fixedCanonical };
}

// Trang blog nạp dữ liệu từ Firestore nên thỉnh thoảng quá hạn chờ và render ra
// mỗi cái menu. Nếu để lọt, bản tĩnh đẩy lên production sẽ là trang rỗng. Thử lại
// vài lần trước khi chịu thua.
async function renderWithRetry(browser, route, attempts = 3) {
  let last;
  for (let i = 1; i <= attempts; i++) {
    last = await renderRoute(browser, route);
    if (last.textLen >= 500) return last;
    if (i < attempts) {
      console.log(`    ... noi dung mong (${last.textLen} ky tu), thu lai lan ${i + 1}/${attempts}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  return last;
}

// Dò slug blog thật từ trang /blog (bài viết nằm trong Firestore/CMS nên không
// hardcode được, tránh bỏ sót bài mới).
async function discoverBlogRoutes(browser) {
  const page = await browser.newPage();
  try {
    await page.goto(`http://127.0.0.1:${PORT}/blog`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    // Bài viết nạp từ Firestore nên phải chờ link xuất hiện, không chờ mạng idle
    await page.waitForFunction(
      () => document.querySelectorAll('a[href^="/blog/"]').length > 0,
      { timeout: 30000 }
    ).catch(() => {});
    await new Promise((r) => setTimeout(r, 1500));
    const slugs = await page.evaluate(() =>
      [...new Set([...document.querySelectorAll('a[href^="/blog/"]')].map((a) => a.getAttribute('href')))]
    );
    return slugs.filter((s) => s && s !== '/blog/' && s !== '/blog');
  } finally {
    await page.close();
  }
}

// Sinh lại sitemap từ các route thực sự render được. Trước đây sitemap viết tay
// nên vừa thiếu bài blog mới, vừa còn sót URL đã hỏng.
// Bỏ /landing/* vì đó là trang chạy quảng cáo, trùng ý định với trang /bo-mon
// và /dich-vu tương ứng.
function writeSitemap(entries) {
  const SITE = 'https://www.activefox.vn';
  const priority = (r) => (r === '/' ? '1.0' : r.startsWith('/blog/') ? '0.7' : '0.8');
  const changefreq = (r) => (r === '/' || r === '/blog' ? 'weekly' : 'monthly');

  const urls = entries
    .filter((e) => !e.route.startsWith('/landing/'))
    .filter((e) => e.textLen >= 500) // bỏ trang rỗng/hỏng, không khai báo cho bot
    .map(
      (e) =>
        `  <url>\n    <loc>${SITE}${e.route === '/' ? '/' : e.route}</loc>\n` +
        `    <changefreq>${changefreq(e.route)}</changefreq>\n` +
        `    <priority>${priority(e.route)}</priority>\n  </url>`
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  // Ghi ra sitemap-static.xml: /sitemap.xml do Cloud Function (sitemapXml) sinh động = file này + mọi bài đã
  // xuất bản trong CMS sau lần build này. Không được để file sitemap.xml tĩnh vì nó sẽ che mất function.
  fs.writeFileSync(path.join(DIST, 'sitemap-static.xml'), xml, 'utf8');
  fs.rmSync(path.join(DIST, 'sitemap.xml'), { force: true });
  return xml.match(/<loc>/g)?.length || 0;
}

function writeRoute(route, html) {
  const outPath =
    route === '/'
      ? path.join(DIST, 'index.html')
      : path.join(DIST, route, 'index.html');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');
  return path.relative(DIST, outPath);
}

async function main() {
  const indexPath = path.join(DIST, 'index.html');
  if (!fs.existsSync(indexPath)) {
    console.error('Chua co dist/index.html - chay `vite build` truoc.');
    process.exit(1);
  }

  // Giữ lại shell rỗng gốc làm SPA fallback cho route chưa prerender, để bot
  // vào URL lạ không bị trả nhầm nội dung trang chủ.
  //
  // Chốt an toàn: nếu chạy prerender 2 lần mà không build lại, index.html đã là
  // bản đã render -> lấy nó làm shell sẽ khiến React render chồng lên nội dung
  // cũ và nhân đôi thẻ <head>. Khi đó dùng lại app-shell.html gốc.
  const shellPath = path.join(DIST, 'app-shell.html');
  let shellHtml;
  if (fs.existsSync(shellPath)) {
    shellHtml = fs.readFileSync(shellPath, 'utf8');
    console.log('Dung lai app-shell.html goc (dist chua build lai).\n');
  } else {
    shellHtml = fs.readFileSync(indexPath, 'utf8');
    fs.writeFileSync(shellPath, shellHtml, 'utf8');
  }

  const server = await startServer(shellHtml);
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  let ok = 0;
  const entries = [];
  const thinRoutes = [];
  try {
    const blogRoutes = await discoverBlogRoutes(browser);
    const routes = [...STATIC_ROUTES, ...blogRoutes];
    console.log(`Prerender ${routes.length} route (${blogRoutes.length} bai blog tu dong do duoc)\n`);

    for (const route of routes) {
      try {
        const { html, title, textLen, removed } = await renderWithRetry(browser, route);
        const out = writeRoute(route, html);
        entries.push({ route, textLen });
        if (textLen < 500) thinRoutes.push(route);
        ok++;
        const flag = textLen < 500 ? '  [!] VAN MONG SAU 3 LAN THU' : '';
        const dd = removed?.length ? ` | go ${removed.length} the trung` : '';
        console.log(`OK  ${route}\n    -> ${out} | ${textLen} ky tu${dd} | ${title.slice(0, 60)}${flag}`);
      } catch (e) {
        console.error(`FAIL ${route}: ${e.message}`);
      }
    }
  } finally {
    await browser.close();
    server.close();
  }

  const sitemapCount = writeSitemap(entries);
  console.log(`\nXong: ${ok} route da prerender. Sitemap: ${sitemapCount} URL.`);
  if (thinRoutes.length) {
    console.log(`\n[!] ${thinRoutes.length} trang noi dung mong (da loai khoi sitemap, can kiem tra):`);
    thinRoutes.forEach((r) => console.log(`    ${r}`));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
