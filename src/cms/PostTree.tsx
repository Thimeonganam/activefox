import { useMemo } from 'react';

// Cây thông Giáng sinh trong trang Quản lý bài viết: mỗi bài ĐÃ XUẤT BẢN là một món trang trí treo lên cây.
// Hình dáng chọn theo bài (ổn định, không đổi mỗi lần tải), màu theo chuyên mục. Bài mới nhất nằm trên cùng,
// bài đăng trong 7 ngày gần đây nhấp nháy. Rê chuột vào món đồ để xem tên bài, bấm để lọc đúng bài đó.

export interface TreePost {
  slug: string;
  title: string;
  category: 'TẬP LUYỆN' | 'MASSAGE' | 'PHỤC HỒI';
  date: string; // dd/mm/yyyy
  draft?: boolean;
  publishedAt?: number; // thời điểm bấm Xuất bản (ms); bài cũ chưa có thì dùng trường date
}

const CAT_COLORS: Record<TreePost['category'], [string, string]> = {
  'TẬP LUYỆN': ['#ee6b37', '#f7a77d'],
  MASSAGE: ['#d9a53a', '#f3d68a'],
  'PHỤC HỒI': ['#4f7fc4', '#9dbbe8'],
};
const CAT_LABEL: Record<TreePost['category'], string> = { 'TẬP LUYỆN': 'Tập luyện', MASSAGE: 'Massage', 'PHỤC HỒI': 'Phục hồi' };

const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
const toTime = (d: string) => { const m = String(d).match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? new Date(+m[3], +m[2] - 1, +m[1]).getTime() : 0; };

// Cây bắt đầu trống từ 15/11 (đầu mùa Giáng sinh): chỉ bài xuất bản từ ngày đó mới được treo lên.
const seasonStart = () => {
  const n = new Date();
  return new Date(n.getMonth() === 0 ? n.getFullYear() - 1 : n.getFullYear(), 10, 15).getTime();
};
const publishTime = (p: TreePost) => p.publishedAt || toTime(p.date);

const W = 240, H = 290, TOP = 34, BOTTOM = 252, CX = 120, MAX_HALF = 100;

// Xếp các điểm treo bên trong hình tam giác của cây, từ hàng dưới lên hàng trên; thu nhỏ khoảng cách cho tới khi đủ chỗ
function layout(n: number) {
  let best: { pts: { x: number; y: number }[]; step: number } = { pts: [], step: 9 };
  for (let step = 20; step >= 8; step -= 1) {
    const pts: { x: number; y: number }[] = [];
    for (let y = BOTTOM - 10; y >= TOP + 18; y -= step * 0.88) {
      const half = ((y - TOP) / (BOTTOM - TOP)) * MAX_HALF - 9;
      if (half < 5) continue;
      const cnt = Math.max(1, Math.floor((half * 2) / step) + 1);
      for (let i = 0; i < cnt; i++) pts.push({ x: cnt === 1 ? CX : CX - half + (i * 2 * half) / (cnt - 1), y });
    }
    best = { pts, step };
    if (pts.length >= n) break;
  }
  return best;
}

function Ornament({ kind, x, y, r, c1, c2 }: { kind: number; x: number; y: number; r: number; c1: string; c2: string }) {
  switch (kind) {
    case 0: // bóng
      return (<g><rect x={x - r * 0.28} y={y - r * 1.25} width={r * 0.56} height={r * 0.4} fill="#c9c2ba" /><circle cx={x} cy={y} r={r} fill={c1} /><circle cx={x - r * 0.35} cy={y - r * 0.35} r={r * 0.3} fill="#fff" opacity=".55" /></g>);
    case 1: { // sao
      const pts = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.5 : r * 1.15; return `${x + Math.cos(a) * rr},${y + Math.sin(a) * rr}`; }).join(' ');
      return <polygon points={pts} fill={c1} stroke={c2} strokeWidth={r * 0.15} />;
    }
    case 2: // hộp quà
      return (<g><rect x={x - r} y={y - r * 0.85} width={r * 2} height={r * 1.7} rx={r * 0.18} fill={c1} /><rect x={x - r * 0.17} y={y - r * 0.85} width={r * 0.34} height={r * 1.7} fill={c2} /><rect x={x - r} y={y - r * 0.17} width={r * 2} height={r * 0.34} fill={c2} /></g>);
    case 3: // chuông
      return (<g><path d={`M ${x - r} ${y + r * 0.7} Q ${x - r} ${y - r} ${x} ${y - r} Q ${x + r} ${y - r} ${x + r} ${y + r * 0.7} Z`} fill={c1} /><circle cx={x} cy={y + r * 0.85} r={r * 0.28} fill={c2} /></g>);
    case 4: // giọt / kim cương
      return <polygon points={`${x},${y - r * 1.2} ${x + r * 0.9},${y} ${x},${y + r * 1.2} ${x - r * 0.9},${y}`} fill={c1} stroke={c2} strokeWidth={r * 0.15} />;
    default: // kẹo gậy
      return (<g><path d={`M ${x} ${y + r} L ${x} ${y - r * 0.5} Q ${x} ${y - r * 1.1} ${x + r * 0.55} ${y - r * 1.1} Q ${x + r * 1.1} ${y - r * 1.1} ${x + r * 1.1} ${y - r * 0.5}`} fill="none" stroke="#fff" strokeWidth={r * 0.55} strokeLinecap="round" /><path d={`M ${x} ${y + r} L ${x} ${y - r * 0.5} Q ${x} ${y - r * 1.1} ${x + r * 0.55} ${y - r * 1.1} Q ${x + r * 1.1} ${y - r * 1.1} ${x + r * 1.1} ${y - r * 0.5}`} fill="none" stroke={c1} strokeWidth={r * 0.55} strokeLinecap="round" strokeDasharray={`${r * 0.45} ${r * 0.45}`} /></g>);
  }
}

export default function PostTree({ posts, onPick }: { posts: TreePost[]; onPick: (p: TreePost) => void }) {
  const published = useMemo(() => { const from = seasonStart(); return posts.filter((p) => !p.draft && publishTime(p) >= from).slice().sort((a, b) => publishTime(a) - publishTime(b)); }, [posts]);
  const { pts, step } = useMemo(() => layout(published.length), [published.length]);
  const shown = published.slice(-pts.length); // quá nhiều bài thì giữ các bài mới nhất
  const hidden = published.length - shown.length;
  const r = Math.max(3.2, step * 0.36);
  const now = Date.now();
  const newest = shown[shown.length - 1];
  const counts = (['TẬP LUYỆN', 'MASSAGE', 'PHỤC HỒI'] as const).map((c) => ({ c, n: published.filter((p) => p.category === c).length }));
  const recent = published.filter((p) => now - publishTime(p) < 7 * 86400000).length;

  return (
    <div className="mb-6 bg-white border border-[#eceae6] rounded-2xl p-5 md:p-6 flex flex-col md:flex-row items-center gap-6">
      <style>{`@keyframes treeTwinkle{0%,100%{opacity:1}50%{opacity:.35}} @media (prefers-reduced-motion: reduce){.tree-new{animation:none!important}}`}</style>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-[210px] md:w-[230px] h-auto shrink-0" role="img" aria-label={`Cây thông có ${published.length} món trang trí, mỗi món là một bài đã xuất bản`}>
        <rect x={CX - 9} y={BOTTOM - 4} width="18" height="26" rx="2" fill="#7c4a24" />
        <polygon points={`${CX},${TOP} ${CX + 66},${TOP + 80} ${CX - 66},${TOP + 80}`} fill="#15803d" />
        <polygon points={`${CX},${TOP + 40} ${CX + 86},${TOP + 130} ${CX - 86},${TOP + 130}`} fill="#16a34a" />
        <polygon points={`${CX},${TOP + 84} ${CX + MAX_HALF + 6},${BOTTOM} ${CX - MAX_HALF - 6},${BOTTOM}`} fill="#22a352" />
        <polygon points={`${CX},${TOP - 24} ${CX + 5},${TOP - 11} ${CX + 19},${TOP - 10} ${CX + 8},${TOP - 1} ${CX + 12},${TOP + 13} ${CX},${TOP + 5} ${CX - 12},${TOP + 13} ${CX - 8},${TOP - 1} ${CX - 19},${TOP - 10} ${CX - 5},${TOP - 11}`} fill="#facc15" style={{ filter: 'drop-shadow(0 0 6px #facc15)' }} />
        {shown.map((p, i) => {
          const pt = pts[i];
          if (!pt) return null;
          const h = hash(p.slug);
          const [c1, c2] = CAT_COLORS[p.category] || CAT_COLORS['TẬP LUYỆN'];
          const isNew = now - publishTime(p) < 7 * 86400000;
          return (
            <g
              key={p.slug}
              className={isNew ? 'tree-new' : undefined}
              style={{ cursor: 'pointer', animation: isNew ? `treeTwinkle ${1.4 + (h % 5) * 0.25}s ease-in-out infinite` : undefined }}
              onClick={() => onPick(p)}
            >
              <title>{p.title}</title>
              <Ornament kind={h % 6} x={pt.x} y={pt.y} r={r} c1={h % 2 ? c1 : c2} c2={h % 2 ? c2 : c1} />
            </g>
          );
        })}
      </svg>

      <div className="min-w-0 text-center md:text-left">
        <h3 className="text-lg font-bold text-[#1c1917] mb-1">Cây thông Active Fox</h3>
        <p className="text-sm text-[#44403c] leading-relaxed">
          Cây bắt đầu trống từ <b>15/11</b>. Mỗi bài <b>xuất bản từ ngày đó</b> là một món đồ treo lên cây.{' '}
          {published.length === 0
            ? <>Chưa có bài nào, bài đầu tiên bạn bấm Xuất bản sẽ là món đầu tiên.</>
            : <>Hiện có <b>{published.length}</b> món{recent > 0 ? <>, <b>{recent}</b> món mới trong 7 ngày qua đang nhấp nháy</> : null}.</>}
          {hidden > 0 ? ` Cây chỉ đủ chỗ cho ${shown.length} bài mới nhất.` : ''}
        </p>
        <div className="flex flex-wrap justify-center md:justify-start gap-2 mt-3">
          {counts.map(({ c, n }) => (
            <span key={c} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#44403c] bg-[#f7f6f4] border border-[#eceae6] rounded-full px-3 py-1">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: CAT_COLORS[c][0] }} />
              {CAT_LABEL[c]} ({n})
            </span>
          ))}
        </div>
        {newest && <p className="text-xs text-[#78716c] mt-3">Món mới nhất: <b className="text-[#44403c]">{newest.title}</b> · {newest.date}. Bấm vào một món để tìm bài đó.</p>}
      </div>
    </div>
  );
}
