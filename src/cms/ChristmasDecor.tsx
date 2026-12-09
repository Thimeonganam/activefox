import { useEffect, useRef, useState } from 'react';

// Trang trí Giáng sinh cho CMS (chỉ trang quản trị, không đụng website công khai).
// Tự bật từ 15/11 và tự tắt sau hết ngày 25/12; ngoài khoảng đó mọi thứ biến mất, không tốn tài nguyên.
// Xem trước ngoài mùa: thêm ?xmas vào đường dẫn CMS (vd /cms/blog-manager?xmas).
// Người dùng tắt/bật bằng nút trong sidebar, lựa chọn nhớ trong localStorage.

const STORAGE_KEY = 'cms-xmas';

export function isXmasSeason(now = new Date()): boolean {
  try { if (new URLSearchParams(window.location.search).has('xmas')) return true; } catch { /* bỏ qua */ }
  const m = now.getMonth(); // 0 = tháng 1
  const d = now.getDate();
  return (m === 10 && d >= 15) || (m === 11 && d <= 25);
}

export function useXmas() {
  const season = isXmasSeason();
  const [on, setOn] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY) !== 'off'; } catch { return true; }
  });
  useEffect(() => {
    const sync = () => { try { setOn(localStorage.getItem(STORAGE_KEY) !== 'off'); } catch { /* bỏ qua */ } };
    window.addEventListener('cms-xmas-change', sync);
    return () => window.removeEventListener('cms-xmas-change', sync);
  }, []);
  const toggle = () => {
    let next = true;
    try { next = localStorage.getItem(STORAGE_KEY) === 'off'; localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off'); } catch { next = !on; }
    setOn(next);
    window.dispatchEvent(new Event('cms-xmas-change'));
  };
  return { season, on: season && on, toggle };
}

// Chỉ dùng tông ấm của thương hiệu (cam, hổ phách, kem) để hợp giao diện CMS, không dùng nhiều màu sặc sỡ.
const BULB_COLORS = ['#ee6b37', '#f6c177', '#fff1d0', '#f2825a'];

/** Tuyết rơi phủ toàn màn hình: hạt tròn nhỏ và bông tuyết 6 cánh, có viền xanh nhạt để thấy rõ trên nền sáng. */
export function Snow() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0, h = 0, raf = 0, running = true;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const count = w < 700 ? 60 : 150;
    const flakes = Array.from({ length: count }, () => {
      const big = Math.random() < 0.22;
      return {
        x: Math.random() * w, y: Math.random() * h,
        r: big ? 4 + Math.random() * 3.5 : 1.5 + Math.random() * 2.4,
        big,
        v: 0.4 + Math.random() * 1.1,
        sway: Math.random() * Math.PI * 2, swaySpeed: 0.005 + Math.random() * 0.012,
        spin: Math.random() * Math.PI, spinSpeed: (Math.random() - 0.5) * 0.02,
      };
    });

    const drawFlake = (f: (typeof flakes)[number]) => {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.spin);
      ctx.lineCap = 'round';
      // viền xanh đậm hơn một chút bên dưới, nét trắng bên trên: thấy rõ cả trên nền trắng lẫn nền tối
      for (const [style, width] of [['rgba(100,135,185,0.85)', 3], ['rgba(255,255,255,1)', 1.6]] as const) {
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI) / 3;
          ctx.moveTo(Math.cos(a) * f.r, Math.sin(a) * f.r);
          ctx.lineTo(-Math.cos(a) * f.r, -Math.sin(a) * f.r);
        }
        ctx.stroke();
      }
      ctx.restore();
    };

    const tick = () => {
      if (!running) return;
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.v; f.sway += f.swaySpeed; f.x += Math.sin(f.sway) * 0.55; f.spin += f.spinSpeed;
        if (f.y > h + 10) { f.y = -10; f.x = Math.random() * w; }
        if (f.x > w + 10) f.x = -10; else if (f.x < -10) f.x = w + 10;
        if (f.big) { drawFlake(f); continue; }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,1)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(100,135,185,0.8)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const onVis = () => {
      running = !document.hidden;
      if (running) raf = requestAnimationFrame(tick); else cancelAnimationFrame(raf);
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="fixed inset-0 z-[60] pointer-events-none" />;
}

/** Mũ ông già Noel đội lên góc logo. */
export function SantaHat({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 36" className={className} aria-hidden="true">
      <path d="M4 28 C 6 10, 18 2, 30 6 C 24 10, 22 18, 24 28 Z" fill="#d93a30" />
      <path d="M4 28 C 6 10, 18 2, 30 6 C 27 7, 25 9, 24 11 C 15 9, 9 16, 8 28 Z" fill="#ef5a4f" opacity=".55" />
      <rect x="2" y="25" width="26" height="8" rx="4" fill="#fff" />
      <circle cx="32" cy="7" r="4.6" fill="#fff" />
    </svg>
  );
}

const STYLE = `
@keyframes xmasTwinkle { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: .3; transform: scale(.8); } }
@keyframes xmasSway { 0%,100% { transform: rotate(-1.2deg); } 50% { transform: rotate(1.2deg); } }
.xmas-tree { display: none; }
@media (min-height: 980px) { .xmas-tree { display: block; } }
@media (prefers-reduced-motion: reduce) { .xmas-bulb, .xmas-orn, .xmas-swag { animation: none !important; } }
`;

/** Dây đèn nhiều màu chạy ngang suốt mép trên màn hình, nhấp nháy. */
export function Garland() {
  const [w, setW] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1280));
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  const step = 46;
  const n = Math.ceil(w / step) + 1;
  let d = 'M0 3';
  for (let i = 0; i < n; i++) d += ` Q ${i * step + step / 2} 22 ${(i + 1) * step} 3`;
  return (
    <div aria-hidden="true" className="fixed top-0 left-0 right-0 h-9 z-[61] pointer-events-none overflow-hidden">
      <style>{STYLE}</style>
      <svg width={w} height="36" className="absolute inset-0">
        <path d={d} fill="none" stroke="#c9c2ba" strokeWidth="1.2" />
      </svg>
      {Array.from({ length: n }, (_, i) => {
        const c = BULB_COLORS[i % BULB_COLORS.length];
        return (
          <span
            key={i}
            className="xmas-bulb absolute w-2 h-3 rounded-full"
            style={{
              left: i * step + step / 2 - 5, top: 11, background: c, boxShadow: `0 0 8px 1px ${c}99`,
              animation: `xmasTwinkle ${1.5 + (i % 4) * 0.4}s ease-in-out ${(i % 5) * 0.27}s infinite`,
            }}
          />
        );
      })}
    </div>
  );
}

/** Cây thông có đèn nhấp nháy và hộp quà (chỉ hiện khi màn hình đủ cao). */
export function XmasTree() {
  const orn: [number, number, string][] = [[50, 38, '#ef4444'], [38, 58, '#facc15'], [64, 60, '#60a5fa'], [30, 80, '#e879f9'], [52, 78, '#ef4444'], [74, 82, '#facc15'], [44, 98, '#60a5fa'], [68, 100, '#ef4444']];
  return (
    <div className="xmas-tree" aria-hidden="true">
      <svg viewBox="0 0 110 140" className="mx-auto w-[78px] h-auto xmas-swag mb-1" style={{ animation: 'xmasSway 5s ease-in-out infinite', transformOrigin: '50% 100%' }}>
        <rect x="48" y="106" width="14" height="14" rx="2" fill="#7c4a24" />
        <polygon points="55,14 92,58 18,58" fill="#15803d" />
        <polygon points="55,34 98,82 12,82" fill="#16a34a" />
        <polygon points="55,56 104,108 6,108" fill="#22c55e" />
        <polygon points="55,4 58.5,11.5 66.5,12.5 60.5,18 62,26 55,22 48,26 49.5,18 43.5,12.5 51.5,11.5" fill="#facc15" />
        {orn.map(([x, y, c], i) => (
          <circle key={i} cx={x} cy={y} r="4" fill={c} className="xmas-orn" style={{ animation: `xmasTwinkle ${1.6 + (i % 3) * 0.5}s ease-in-out ${i * 0.2}s infinite`, filter: `drop-shadow(0 0 3px ${c})` }} />
        ))}
        <rect x="14" y="118" width="26" height="20" rx="2" fill="#dc2626" />
        <rect x="25" y="118" width="4" height="20" fill="#fde68a" />
        <rect x="14" y="126" width="26" height="4" fill="#fde68a" />
        <rect x="68" y="122" width="24" height="16" rx="2" fill="#2563eb" />
        <rect x="78" y="122" width="4" height="16" fill="#fff" />
        <rect x="68" y="128" width="24" height="4" fill="#fff" />
      </svg>
    </div>
  );
}
