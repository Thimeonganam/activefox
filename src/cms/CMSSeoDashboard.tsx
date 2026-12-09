import { Component, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, getCloudFunctions } from '../firebase';
import { fetchBlogRows } from '../lib/blogIndex';
import {
  Loader2, RefreshCw, AlertCircle, TrendingUp, TrendingDown, Minus, Sparkles, ChevronDown, ChevronRight, Search,
  ArrowUpRight, ArrowDownRight, ArrowUp, ArrowDown, CalendarDays,
} from 'lucide-react';

// Dashboard hiệu quả SEO (kiểu Google Analytics): chọn khoảng thời gian, so sánh kỳ trước, biểu đồ theo ngày.
// Dữ liệu: seoStats/daily do Cloud Function (functions/) ghi mỗi đêm — số liệu THEO NGÀY cho từng bài blog.

interface Query { query: string; clicks: number; impressions: number; position: number }
interface Series { c: number[]; i: number[]; p: number[]; s: number[]; e: number[]; a: number[]; l: number[] }
interface DailyDoc {
  generatedAt: number;
  siteUrl: string | null;
  dates: string[];
  pages: Record<string, Series>;
  channels: Record<string, number[]>;
  leadsAll: number[];
  queries: Record<string, Query[]>;
  queriesRange: { start: string; end: string } | null;
  errors: { source: string; message: string }[];
}

const DEV_PREVIEW = import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('preview');

// ---------- Chuẩn hóa dữ liệu (thiếu trường nào cũng không làm vỡ trang) ----------
const num = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : 0);
const fit = (arr: unknown, n: number): number[] => {
  const a = Array.isArray(arr) ? arr : [];
  return Array.from({ length: n }, (_, k) => num(a[k]));
};
function sanitize(raw: any): DailyDoc {
  const dates: string[] = (Array.isArray(raw?.dates) ? raw.dates : []).map((d: unknown) => String(d));
  const n = dates.length;
  const pages: Record<string, Series> = {};
  for (const [path, s] of Object.entries<any>(raw?.pages || {})) {
    pages[path] = { c: fit(s?.c, n), i: fit(s?.i, n), p: fit(s?.p, n), s: fit(s?.s, n), e: fit(s?.e, n), a: fit(s?.a, n), l: fit(s?.l, n) };
  }
  const channels: Record<string, number[]> = {};
  for (const [name, arr] of Object.entries<any>(raw?.channels || {})) channels[name] = fit(arr, n);
  const queries: Record<string, Query[]> = {};
  for (const [path, list] of Object.entries<any>(raw?.queries || {})) {
    queries[path] = (Array.isArray(list) ? list : []).map((q: any) => ({ query: String(q?.query ?? ''), clicks: num(q?.clicks), impressions: num(q?.impressions), position: num(q?.position) }));
  }
  return {
    generatedAt: num(raw?.generatedAt) || Date.now(),
    siteUrl: raw?.siteUrl ?? null,
    dates, pages, channels, queries,
    leadsAll: fit(raw?.leadsAll, n),
    queriesRange: raw?.queriesRange ? { start: String(raw.queriesRange.start ?? ''), end: String(raw.queriesRange.end ?? '') } : null,
    errors: (Array.isArray(raw?.errors) ? raw.errors : []).map((e: any) => ({ source: String(e?.source ?? ''), message: String(e?.message ?? '') })),
  };
}

// ---------- Dữ liệu giả cho chế độ xem thử khi chạy dev ----------
function mockDoc(): DailyDoc {
  const n = 180;
  const dates: string[] = [];
  const end = new Date(Date.UTC(2026, 10, 9));
  for (let k = n - 1; k >= 0; k--) {
    const t = new Date(end.getTime() - k * 86400000);
    dates.push(t.toISOString().slice(0, 10));
  }
  const slugs = ['massage-the-thao-la-gi', 'zone-2-la-gi', 'hyrox-la-gi', 'cadence-la-gi', 'tang-co-bap', 'vo2-max-la-gi', 'mobility-la-gi', 'bai-tap-hyrox-cho-nguoi-moi'];
  const rnd = (seed: number) => { const x = Math.sin(seed) * 10000; return x - Math.floor(x); };
  const pages: Record<string, Series> = {};
  slugs.forEach((slug, si) => {
    const base = 14 - si * 1.4;
    const s: Series = { c: [], i: [], p: [], s: [], e: [], a: [], l: [] };
    for (let k = 0; k < n; k++) {
      const trend = 1 + k / 120 + (si % 3 === 0 ? k / 90 : si % 3 === 1 ? -k / 400 : 0);
      const c = Math.max(0, Math.round(base * trend * (0.6 + rnd(k * 3 + si) * 0.9)));
      const i = Math.round(c * (30 + rnd(k + si * 7) * 14)) + 20;
      s.c.push(c); s.i.push(i); s.p.push(Math.round((9 + si * 0.8 - k / 60 + rnd(k) * 2) * 10) / 10);
      const ses = Math.round(c * 1.5 + rnd(k * 5 + si) * 6);
      s.s.push(ses); s.e.push(ses * (50 + Math.round(rnd(k + si) * 60))); s.a.push(rnd(k * 9 + si) > 0.8 ? 1 + Math.round(rnd(k) * 2) : 0); s.l.push(rnd(k * 11 + si) > 0.93 ? 1 : 0);
    }
    pages[`/blog/${slug}`] = s;
  });
  const sumPages = (key: keyof Series) => dates.map((_, k) => Object.values(pages).reduce((a, p) => a + p[key][k], 0));
  const sess = sumPages('s');
  const channels = {
    'Organic Search': sess.map((v) => Math.round(v * 0.7)), Direct: sess.map((v) => Math.round(v * 0.12)),
    'Organic Social': sess.map((v) => Math.round(v * 0.1)), Referral: sess.map((v) => Math.round(v * 0.05)), 'Paid Search': sess.map((v) => Math.round(v * 0.03)),
  };
  const queries: Record<string, Query[]> = {};
  slugs.forEach((slug, si) => {
    queries[`/blog/${slug}`] = [
      { query: slug.replace(/-/g, ' '), clicks: 120 - si * 12, impressions: 2600, position: 4.2 + si },
      { query: slug.replace(/-/g, ' ') + ' là gì', clicks: 48 - si * 4, impressions: 1900, position: 6.8 + si },
    ];
  });
  return { generatedAt: Date.now(), siteUrl: 'sc-domain:activefox.vn', dates, pages, channels, leadsAll: sumPages('l'), queries, queriesRange: { start: dates[n - 28], end: dates[n - 1] }, errors: [] };
}

// ---------- Tính toán ----------
const nf = (n: number) => new Intl.NumberFormat('vi-VN').format(Math.round(n));
const sum = (a: number[], i0: number, i1: number) => { let t = 0; for (let k = i0; k <= i1; k++) t += a[k] || 0; return t; };
const fmtDay = (d: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '');
const fmtDayFull = (d: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '');
const fmtSec = (s: number) => (s ? `${Math.floor(s / 60)}p${String(Math.round(s % 60)).padStart(2, '0')}` : '—');

interface Metrics { clicks: number; impr: number; ctr: number; pos: number; sessions: number; avgSec: number; ai: number; leads: number }
function metricsOf(s: Series, a: number, b: number): Metrics {
  const clicks = sum(s.c, a, b), impr = sum(s.i, a, b), sessions = sum(s.s, a, b);
  let posW = 0;
  for (let k = a; k <= b; k++) posW += (s.p[k] || 0) * (s.i[k] || 0);
  return { clicks, impr, ctr: impr ? clicks / impr : 0, pos: impr ? posW / impr : 0, sessions, avgSec: sessions ? sum(s.e, a, b) / sessions : 0, ai: sum(s.a, a, b), leads: sum(s.l, a, b) };
}

type MetricKey = 'clicks' | 'impr' | 'ctr' | 'pos' | 'sessions' | 'leads' | 'ai';
const METRICS: { key: MetricKey; label: string; hint?: string }[] = [
  { key: 'clicks', label: 'Lượt nhấp từ Google' },
  { key: 'impr', label: 'Lượt hiển thị' },
  { key: 'ctr', label: 'CTR trung bình' },
  { key: 'pos', label: 'Vị trí trung bình', hint: 'càng nhỏ càng tốt' },
  { key: 'sessions', label: 'Phiên (Analytics)' },
  { key: 'leads', label: 'Khách đăng ký từ blog' },
  { key: 'ai', label: 'Truy cập từ AI' },
];
const fmtMetric = (k: MetricKey, v: number) => (k === 'ctr' ? `${(v * 100).toFixed(1)}%` : k === 'pos' ? (v ? v.toFixed(1) : '—') : nf(v));

// Chuỗi theo ngày của toàn bộ blog cho 1 chỉ số (null = không có dữ liệu ngày đó)
function siteSeries(doc: DailyDoc): Record<MetricKey, (number | null)[]> {
  const n = doc.dates.length;
  const all = Object.values(doc.pages);
  const col = (key: keyof Series) => Array.from({ length: n }, (_, k) => all.reduce((t, p) => t + p[key][k], 0));
  const c = col('c'), i = col('i'), s = col('s'), a = col('a'), l = col('l');
  const pos = Array.from({ length: n }, (_, k) => (i[k] ? all.reduce((t, p) => t + p.p[k] * p.i[k], 0) / i[k] : null));
  return { clicks: c, impr: i, ctr: c.map((v, k) => (i[k] ? v / i[k] : null)), pos, sessions: s, leads: l, ai: a };
}

const CHANNEL_VI: Record<string, string> = {
  'Organic Search': 'Tìm kiếm tự nhiên', Direct: 'Truy cập trực tiếp', Referral: 'Trang giới thiệu', 'Organic Social': 'Mạng xã hội',
  'Paid Search': 'Quảng cáo tìm kiếm', 'Paid Social': 'Quảng cáo mạng xã hội', Email: 'Email', Unassigned: 'Chưa phân loại', Display: 'Quảng cáo hiển thị',
  'Cross-network': 'Đa mạng', 'Organic Video': 'Video tự nhiên', 'Organic Shopping': 'Mua sắm tự nhiên',
};

// ---------- Thành phần giao diện ----------
function Delta({ cur, prev, mode = 'pct', invert = false }: { cur: number; prev: number; mode?: 'pct' | 'abs'; invert?: boolean }) {
  if (!prev && !cur) return <span className="text-[#a8a29e] text-xs">—</span>;
  const diff = cur - prev;
  const ch = mode === 'pct' ? (prev ? (diff / prev) * 100 : cur ? 100 : 0) : diff;
  const flat = mode === 'pct' ? Math.abs(ch) < 1 : Math.abs(ch) < 0.05;
  const good = invert ? ch < 0 : ch > 0;
  const cls = flat ? 'bg-neutral-100 text-[#78716c]' : good ? 'bg-green-100 text-green-700' : 'bg-red-50 text-red-600';
  const Icon = flat ? Minus : ch > 0 ? TrendingUp : TrendingDown;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${cls}`}>
      <Icon className="w-3 h-3" />
      {ch > 0 ? '+' : ''}{mode === 'pct' ? `${ch.toFixed(0)}%` : ch.toFixed(1)}
    </span>
  );
}

function Spark({ values, active }: { values: (number | null)[]; active: boolean }) {
  const pts = values.map((v, k) => (v === null ? null : [k, v] as const)).filter(Boolean) as (readonly [number, number])[];
  if (pts.length < 2) return <div className="h-8" />;
  const W = 120, H = 32;
  const max = Math.max(...pts.map((p) => p[1]), 1), min = Math.min(...pts.map((p) => p[1]), 0);
  const x = (k: number) => (k / (values.length - 1 || 1)) * W;
  const y = (v: number) => H - 2 - ((v - min) / (max - min || 1)) * (H - 4);
  const d = pts.map((p, idx) => `${idx ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-8" preserveAspectRatio="none">
      <path d={d} fill="none" stroke={active ? 'var(--color-brand-orange)' : '#c9c2b9'} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function LineChart({
  cur, prev, curDates, prevDates, fmt, zeroBased = true, smallMax = 1,
}: { cur: (number | null)[]; prev: (number | null)[] | null; curDates: string[]; prevDates: string[] | null; fmt: (v: number) => string; zeroBased?: boolean; smallMax?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const W = 960, H = 250, L = 46, R = 12, T = 12, B = 26;
  const n = cur.length;
  const vals = [...cur, ...(prev || [])].filter((v): v is number => v !== null);
  if (n < 2 || vals.length === 0) {
    return <p className="text-sm text-[#78716c] py-16 text-center">Chưa đủ dữ liệu trong khoảng này để vẽ biểu đồ.</p>;
  }
  const max = Math.max(...vals, smallMax), min = zeroBased ? 0 : Math.min(...vals) * 0.9;
  const x = (k: number) => L + (k / (n - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - min) / (max - min || 1)) * (H - T - B);
  const path = (arr: (number | null)[]) => {
    let d = '', pen = false;
    arr.forEach((v, k) => { if (v === null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(k).toFixed(1)},${y(v).toFixed(1)} `; pen = true; });
    return d;
  };
  const area = `${path(cur)} L${x(n - 1)},${H - B} L${x(0)},${H - B} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => min + (max - min) * t);
  const xt = Array.from({ length: 6 }, (_, k) => Math.round((k / 5) * (n - 1)));
  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.min(n - 1, Math.max(0, Math.round(((px - L) / (W - L - R)) * (n - 1)))));
  };
  const hv = hover !== null ? { c: cur[hover], p: prev ? prev[hover] : null } : null;
  return (
    <div ref={wrap} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-64" onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label="Biểu đồ theo ngày">
        {ticks.map((t, k) => (
          <g key={k}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#eceae6" />
            <text x={L - 6} y={y(t) + 3} fontSize="10" fill="#a8a29e" textAnchor="end">{fmt(t)}</text>
          </g>
        ))}
        {xt.map((k) => <text key={k} x={x(k)} y={H - 8} fontSize="10" fill="#a8a29e" textAnchor={k === 0 ? 'start' : k === n - 1 ? 'end' : 'middle'}>{fmtDay(curDates[k])}</text>)}
        <path d={area} fill="var(--color-brand-orange)" opacity="0.08" />
        {prev && <path d={path(prev)} fill="none" stroke="#a8a29e" strokeWidth="1.6" strokeDasharray="5 4" />}
        <path d={path(cur)} fill="none" stroke="var(--color-brand-orange)" strokeWidth="2.2" />
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="#d6d0c8" />
            {hv?.c !== null && hv?.c !== undefined && <circle cx={x(hover)} cy={y(hv.c)} r="4" fill="var(--color-brand-orange)" stroke="#fff" strokeWidth="2" />}
            {hv?.p !== null && hv?.p !== undefined && <circle cx={x(hover)} cy={y(hv.p)} r="3.5" fill="#a8a29e" stroke="#fff" strokeWidth="2" />}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div
          className="absolute pointer-events-none bg-[#17120f] text-white text-xs rounded-xl px-3 py-2 shadow-lg whitespace-nowrap"
          style={{ left: `${(x(hover) / W) * 100}%`, top: 4, transform: `translateX(${hover > n * 0.65 ? '-105%' : '8px'})` }}
        >
          <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-brand-orange" />{fmtDayFull(curDates[hover])}: <b>{hv?.c === null || hv?.c === undefined ? '—' : fmt(hv.c)}</b></div>
          {prev && prevDates && <div className="flex items-center gap-2 text-[#d6d0c8] mt-1"><span className="w-2 h-2 rounded-full bg-[#a8a29e]" />{fmtDayFull(prevDates[hover])}: <b>{hv?.p === null || hv?.p === undefined ? '—' : fmt(hv.p)}</b></div>}
        </div>
      )}
    </div>
  );
}

class SeoBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('SEO dashboard crashed:', error, info.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="p-8 max-w-[720px] mx-auto">
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-6">
          <h2 className="font-bold text-lg mb-2">Dashboard gặp lỗi khi hiển thị</h2>
          <p className="text-sm mb-3">Bạn chụp màn hình này gửi lại để sửa nhanh. Các tab khác của CMS vẫn dùng bình thường.</p>
          <pre className="text-xs bg-white border border-red-100 rounded-xl p-3 overflow-auto whitespace-pre-wrap break-words">{String(this.state.error?.stack || this.state.error?.message || this.state.error).slice(0, 1200)}</pre>
          <button onClick={() => window.location.reload()} className="mt-4 px-4 py-2 bg-[#17120f] text-white rounded-xl text-sm font-semibold">Tải lại trang</button>
        </div>
      </div>
    );
  }
}


// ---------- Số liệu kiểu Google Analytics (seoStats/audience) ----------
type Breakdown = Record<string, number[]>;
interface PageSeries { v: number[]; s: number[]; e: number[] }
interface Scope { keyEvents: Breakdown; pages: Record<string, PageSeries>; heat: { p28: number[][] | null; p90: number[][] | null }; totals: Breakdown; device: Breakdown; os: Breakdown; browser: Breakdown; country: Breakdown; city: Breakdown; source: Breakdown; newret: Breakdown; language: Breakdown; events: Breakdown; landing: Breakdown }
interface Demo { range: { start: string; end: string }; age: Record<string, number>; gender: Record<string, number>; interests: Record<string, number> }
interface FunnelStep { name: string; users: number }
interface Cohort { label: string; size: number; weeks: (number | null)[] }
interface AudienceDoc {
  generatedAt: number; dates: string[]; scopes: Record<'blog' | 'site', Scope>;
  demo: Demo | null; funnel: { p28: FunnelStep[]; p90: FunnelStep[] } | null; retention: Cohort[] | null;
}
const SCOPE_KEYS = ['totals', 'device', 'os', 'browser', 'country', 'city', 'source', 'newret', 'language', 'events', 'keyEvents', 'landing'] as const;

function sanitizeAudience(raw: any): AudienceDoc {
  const dates: string[] = (Array.isArray(raw?.dates) ? raw.dates : []).map((d: unknown) => String(d));
  const n = dates.length;
  const scope = (r: any): Scope => {
    const out: any = {};
    for (const k of SCOPE_KEYS) {
      const b: Breakdown = {};
      for (const [name, arr] of Object.entries<any>(r?.[k] || {})) b[name] = fit(arr, n);
      out[k] = b;
    }
    const pages: Record<string, PageSeries> = {};
    for (const [path, v] of Object.entries<any>(r?.pages || {})) pages[path] = { v: fit(v?.v, n), s: fit(v?.s, n), e: fit(v?.e, n) };
    out.pages = pages;
    const grid = (g: any): number[][] | null => (Array.isArray(g) && g.length === 7 ? g.map((row: any) => fit(row, 24)) : null);
    out.heat = { p28: grid(r?.heat?.p28), p90: grid(r?.heat?.p90) };
    return out as Scope;
  };
  const kv = (o: any): Record<string, number> => Object.fromEntries(Object.entries<any>(o || {}).map(([k, v]) => [k, num(v)]));
  const demo: Demo | null = raw?.demo ? { range: { start: String(raw.demo.range?.start ?? ''), end: String(raw.demo.range?.end ?? '') }, age: kv(raw.demo.age), gender: kv(raw.demo.gender), interests: kv(raw.demo.interests) } : null;
  const steps = (a: any): FunnelStep[] => (Array.isArray(a) ? a.map((x: any) => ({ name: String(x?.name ?? ''), users: num(x?.users) })) : []);
  const funnel = raw?.funnel ? { p28: steps(raw.funnel.p28), p90: steps(raw.funnel.p90) } : null;
  const retention: Cohort[] | null = Array.isArray(raw?.retention)
    ? raw.retention.map((c: any) => ({ label: String(c?.label ?? ''), size: num(c?.size), weeks: (Array.isArray(c?.weeks) ? c.weeks : []).map((w: any) => (typeof w === 'number' ? w : null)) }))
    : null;
  return { generatedAt: num(raw?.generatedAt) || Date.now(), dates, scopes: { blog: scope(raw?.scopes?.blog), site: scope(raw?.scopes?.site) }, demo, funnel, retention };
}

function mockAudience(dates: string[]): AudienceDoc {
  const n = dates.length;
  const rnd = (seed: number) => { const x = Math.sin(seed) * 10000; return x - Math.floor(x); };
  const mk = (weights: Record<string, number>, base: number, seed: number): Breakdown =>
    Object.fromEntries(Object.entries(weights).map(([name, w], si) => [name, Array.from({ length: n }, (_, k) => Math.round(base * w * (0.6 + rnd(k * 3 + si + seed) * 0.8) * (1 + k / 200)))]));
  const sc = (base: number, seed: number): Scope => ({
    totals: {
      sessions: mk({ x: 1 }, base, seed).x, users: mk({ x: 0.82 }, base, seed + 1).x, newUsers: mk({ x: 0.55 }, base, seed + 2).x,
      engaged: mk({ x: 0.6 }, base, seed + 3).x, engSec: mk({ x: 60 }, base, seed + 4).x, views: mk({ x: 1.7 }, base, seed + 5).x, events: mk({ x: 6 }, base, seed + 6).x,
    },
    device: mk({ mobile: 0.68, desktop: 0.29, tablet: 0.03 }, base, seed),
    os: mk({ Android: 0.38, iOS: 0.3, Windows: 0.22, Macintosh: 0.07, Linux: 0.02, Khác: 0.01 }, base, seed + 1),
    browser: mk({ Chrome: 0.55, Safari: 0.3, 'Samsung Internet': 0.05, Edge: 0.05, Firefox: 0.03, Khác: 0.02 }, base, seed + 2),
    country: mk({ Vietnam: 0.93, 'United States': 0.03, Singapore: 0.01, Japan: 0.01, Khác: 0.02 }, base, seed + 3),
    city: mk({ 'Ho Chi Minh City': 0.62, Hanoi: 0.09, 'Da Nang': 0.05, 'Thu Duc': 0.05, 'Can Tho': 0.02, Khác: 0.17 }, base, seed + 4),
    source: mk({ 'google / organic': 0.58, '(direct) / (none)': 0.14, 'facebook / referral': 0.1, 'zalo / referral': 0.07, 'chatgpt.com / referral': 0.03, 'bing / organic': 0.04, Khác: 0.04 }, base, seed + 5),
    newret: mk({ new: 0.72, returning: 0.28 }, base, seed + 6),
    language: mk({ vi: 0.9, 'en-us': 0.07, Khác: 0.03 }, base, seed + 7),
    events: mk({ page_view: 1.7, session_start: 1, scroll: 0.6, user_engagement: 0.8, click: 0.2, form_submit: 0.02 }, base, seed + 8),
    landing: mk({ '/': 0.3, '/blog/massage-the-thao-la-gi': 0.1, '/dich-vu/massage-tri-lieu': 0.08, '/bo-mon/fox-strength': 0.07, '/lich-tap': 0.05, Khác: 0.4 }, base, seed + 9),
    keyEvents: mk({ form_submit: 0.02, generate_lead: 0.01 }, base, seed + 10),
    pages: Object.fromEntries(['/', '/dich-vu/massage-tri-lieu', '/bo-mon/fox-strength', '/lich-tap', '/dich-vu/group-training', '/huan-luyen-vien', '/blog/massage-the-thao-la-gi', '/blog'].map((pth, pi) => {
      const v = mk({ x: 1 / (pi + 1.5) }, base, seed + pi).x;
      return [pth, { v, s: v.map((x) => Math.round(x * 0.6)), e: v.map((x) => Math.round(x * 40)) }];
    })),
    heat: {
      p28: Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) => Math.round((h >= 6 && h <= 22 ? 20 + 60 * Math.exp(-((h - 20) ** 2) / 12) + 25 * Math.exp(-((h - 7) ** 2) / 6) : 3) * (d === 0 || d === 6 ? 0.8 : 1) * (0.7 + rnd(d * 24 + h + seed) * 0.6)))),
      p90: Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) => Math.round((h >= 6 && h <= 22 ? 60 + 160 * Math.exp(-((h - 20) ** 2) / 12) + 70 * Math.exp(-((h - 7) ** 2) / 6) : 8) * (d === 0 || d === 6 ? 0.8 : 1) * (0.7 + rnd(d * 24 + h + seed + 3) * 0.6)))),
    },
  });
  return {
    generatedAt: Date.now(), dates, scopes: { blog: sc(80, 1), site: sc(260, 7) },
    demo: { range: { start: dates[n - 90], end: dates[n - 1] }, age: { '18-24': 220, '25-34': 640, '35-44': 410, '45-54': 130, '55-64': 40 }, gender: { female: 520, male: 880 }, interests: { 'Sức khỏe & Thể hình': 700, 'Du lịch': 320, 'Công nghệ': 250, 'Ẩm thực': 210 } },
    funnel: { p28: [{ name: 'Vào website', users: 9200 }, { name: 'Xem trang dịch vụ / bộ môn', users: 3100 }, { name: 'Bắt đầu điền form', users: 410 }, { name: 'Gửi form đăng ký', users: 143 }], p90: [{ name: 'Vào website', users: 27000 }, { name: 'Xem trang dịch vụ / bộ môn', users: 9400 }, { name: 'Bắt đầu điền form', users: 1190 }, { name: 'Gửi form đăng ký', users: 402 }] },
    retention: Array.from({ length: 8 }, (_, k) => ({ label: `2026-${String(9 + Math.floor((k + 1) / 5)).padStart(2, '0')}-${String(((k * 7) % 28) + 1).padStart(2, '0')}`, size: 900 - k * 40, weeks: Array.from({ length: 8 }, (_, w) => (w <= 7 - k ? Math.round((900 - k * 40) * (w === 0 ? 1 : 0.32 * Math.pow(0.8, w - 1))) : null)) })),
  };
}

// Chiếu chỉ số mảng của khoảng đang chọn (theo mảng ngày A) sang mảng ngày B (khớp theo chuỗi ngày).
function mapRange(r: { a: number; b: number; pa: number; pb: number; prevOk: boolean }, from: string[], to: string[]) {
  const after = (d: string) => { const k = to.findIndex((x) => x >= d); return k < 0 ? to.length - 1 : k; };
  const before = (d: string) => { let k = to.length - 1; while (k > 0 && to[k] > d) k--; return k; };
  return { a: after(from[r.a]), b: before(from[r.b]), pa: after(from[r.pa]), pb: r.pb >= 0 ? before(from[r.pb]) : -1, prevOk: r.prevOk };
}

const DEVICE_VI: Record<string, string> = { desktop: 'Máy tính', mobile: 'Điện thoại', tablet: 'Máy tính bảng', 'smart tv': 'TV' };
const NEWRET_VI: Record<string, string> = { new: 'Người dùng mới', returning: 'Người dùng quay lại', '(not set)': 'Không xác định' };
const COUNTRY_VI: Record<string, string> = { Vietnam: 'Việt Nam', 'United States': 'Hoa Kỳ', Japan: 'Nhật Bản', Singapore: 'Singapore', 'South Korea': 'Hàn Quốc', Thailand: 'Thái Lan', Australia: 'Úc', 'United Kingdom': 'Anh', France: 'Pháp', Germany: 'Đức', Canada: 'Canada', China: 'Trung Quốc', Cambodia: 'Campuchia', Laos: 'Lào' };
const LANG_VI: Record<string, string> = { vi: 'Tiếng Việt', 'vi-vn': 'Tiếng Việt', en: 'Tiếng Anh', 'en-us': 'Tiếng Anh (Mỹ)', 'en-gb': 'Tiếng Anh (Anh)', ja: 'Tiếng Nhật', ko: 'Tiếng Hàn', zh: 'Tiếng Trung', fr: 'Tiếng Pháp' };
const EVENT_VI: Record<string, string> = { page_view: 'Xem trang (page_view)', session_start: 'Bắt đầu phiên (session_start)', first_visit: 'Lần đầu truy cập (first_visit)', scroll: 'Cuộn trang (scroll)', user_engagement: 'Tương tác (user_engagement)', click: 'Bấm liên kết ra ngoài (click)', form_submit: 'Gửi form (form_submit)', form_start: 'Bắt đầu điền form (form_start)' };

const COLORS = ['var(--color-brand-orange)', '#17120f', '#6d8ef0', '#f0b429', '#4caf7d', '#b28dd6', '#8d867e', '#e07aa1'];

function Donut({ rows }: { rows: { label: string; value: number }[] }) {
  const total = rows.reduce((t, r) => t + r.value, 0);
  if (!total) return <div className="h-36 flex items-center justify-center text-xs text-[#a8a29e]">Chưa có dữ liệu</div>;
  const R = 52, C = 2 * Math.PI * R;
  let off = 0;
  return (
    <svg viewBox="0 0 140 140" className="w-36 h-36 shrink-0 -rotate-90" role="img" aria-label="Biểu đồ tròn">
      <circle cx="70" cy="70" r={R} fill="none" stroke="#f3f1ee" strokeWidth="20" />
      {rows.map((r, k) => {
        const len = (r.value / total) * C;
        const el = <circle key={r.label} cx="70" cy="70" r={R} fill="none" stroke={COLORS[k % COLORS.length]} strokeWidth="20" strokeDasharray={`${Math.max(len - 1, 0)} ${C - Math.max(len - 1, 0)}`} strokeDashoffset={-off} />;
        off += len;
        return el;
      })}
    </svg>
  );
}

// Bảng + biểu đồ cho 1 chiều số liệu (thiết bị, quốc gia, trình duyệt…)
function BreakdownCard({ title, subtitle, series, r, showCmp, label, donut = false, unit = 'phiên' }: {
  title: string; subtitle?: string; series: Breakdown; r: { a: number; b: number; pa: number; pb: number } | null; showCmp: boolean;
  label?: (name: string) => string; donut?: boolean; unit?: string;
}) {
  const rows = useMemo(() => {
    if (!r) return [];
    return Object.entries(series).map(([name, arr]) => ({ name, cur: sum(arr, r.a, r.b), prev: showCmp ? sum(arr, r.pa, r.pb) : null }))
      .filter((x) => x.cur || x.prev).sort((x, y) => (x.name === 'Khác' ? 1 : y.name === 'Khác' ? -1 : y.cur - x.cur));
  }, [series, r, showCmp]);
  const total = rows.reduce((t, x) => t + x.cur, 0);
  const prevTotal = rows.reduce((t, x) => t + (x.prev ?? 0), 0);
  return (
    <div className="bg-white border border-[#eceae6] rounded-2xl p-5">
      <div className="flex items-start justify-between gap-3 mb-1">
        <div><h2 className="font-bold text-[#1c1917]">{title}</h2>{subtitle && <p className="text-xs text-[#78716c] mt-0.5">{subtitle}</p>}</div>
        <div className="text-right"><div className="text-lg font-bold text-[#1c1917]">{nf(total)}</div><div className="text-[11px] text-[#78716c]">{unit}</div></div>
      </div>
      {rows.length === 0 ? <p className="text-sm text-[#78716c] py-8 text-center">Chưa có dữ liệu trong khoảng này.</p> : (
        <div className={donut ? 'flex flex-col sm:flex-row items-center gap-5 mt-3' : 'mt-3'}>
          {donut && <Donut rows={rows.map((x) => ({ label: x.name, value: x.cur }))} />}
          <div className="flex-1 w-full space-y-3">
            {rows.map((x, k) => (
              <div key={x.name}>
                <div className="flex items-center justify-between gap-2 text-sm mb-1">
                  <span className="flex items-center gap-2 text-[#1c1917] font-medium min-w-0">
                    {donut && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: COLORS[k % COLORS.length] }} />}
                    <span className="truncate">{label ? label(x.name) : x.name}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0"><b>{nf(x.cur)}</b><span className="text-xs text-[#78716c] w-10 text-right">{total ? Math.round((x.cur / total) * 100) : 0}%</span>{x.prev !== null && <Delta cur={x.cur} prev={x.prev} />}</span>
                </div>
                {!donut && <div className="h-1.5 rounded-full bg-[#f3f1ee] overflow-hidden"><div className="h-full rounded-full bg-brand-orange" style={{ width: `${total ? (x.cur / total) * 100 : 0}%` }} /></div>}
              </div>
            ))}
          </div>
        </div>
      )}
      {showCmp && prevTotal > 0 && <p className="text-[11px] text-[#a8a29e] mt-3">Kỳ trước: {nf(prevTotal)} {unit}</p>}
    </div>
  );
}

// Tổng quan Analytics: thẻ chỉ số + biểu đồ theo ngày, có so sánh
type GaKey = 'sessions' | 'users' | 'newUsers' | 'engRate' | 'avgSec' | 'views';
const GA_METRICS: { key: GaKey; label: string }[] = [
  { key: 'sessions', label: 'Phiên' }, { key: 'users', label: 'Người dùng (tổng theo ngày)' }, { key: 'newUsers', label: 'Người dùng mới' },
  { key: 'engRate', label: 'Tỷ lệ tương tác' }, { key: 'avgSec', label: 'Thời gian tương tác / phiên' }, { key: 'views', label: 'Lượt xem trang' },
];
function GaOverview({ scope, ar, showCmp, dates }: { scope: Scope; ar: { a: number; b: number; pa: number; pb: number } | null; showCmp: boolean; dates: string[] }) {
  const [m, setM] = useState<GaKey>('sessions');
  const t = scope.totals;
  const val = (key: GaKey, a: number, b: number) => {
    const s = sum(t.sessions || [], a, b);
    if (key === 'sessions') return s;
    if (key === 'users') return sum(t.users || [], a, b);
    if (key === 'newUsers') return sum(t.newUsers || [], a, b);
    if (key === 'views') return sum(t.views || [], a, b);
    if (key === 'engRate') return s ? sum(t.engaged || [], a, b) / s : 0;
    return s ? sum(t.engSec || [], a, b) / s : 0;
  };
  const fmt = (key: GaKey, v: number) => (key === 'engRate' ? `${(v * 100).toFixed(1)}%` : key === 'avgSec' ? fmtSec(v) : nf(v));
  const daily = (key: GaKey): (number | null)[] => dates.map((_, k) => {
    const s = (t.sessions || [])[k] || 0;
    if (key === 'engRate') return s ? ((t.engaged || [])[k] || 0) / s : null;
    if (key === 'avgSec') return s ? ((t.engSec || [])[k] || 0) / s : null;
    return ((t[key] || [])[k]) ?? 0;
  });
  if (!ar) return null;
  const series = daily(m);
  const len = ar.b - ar.a + 1;
  const cur = series.slice(ar.a, ar.b + 1);
  const prev = showCmp ? Array.from({ length: len }, (_, k) => { const i = ar.a - len + k; return i >= 0 ? series[i] : null; }) : null;
  const curDates = dates.slice(ar.a, ar.b + 1);
  const prevDates = showCmp ? Array.from({ length: len }, (_, k) => dates[ar.a - len + k] ?? '') : null;
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 mb-5">
        {GA_METRICS.map((x) => {
          const c = val(x.key, ar.a, ar.b);
          const p = showCmp ? val(x.key, ar.pa, ar.pb) : null;
          const active = m === x.key;
          return (
            <button key={x.key} onClick={() => setM(x.key)} className={`text-left bg-white rounded-2xl p-4 border transition-all ${active ? 'border-brand-orange shadow-[0_0_0_1px_var(--color-brand-orange)]' : 'border-[#eceae6] hover:border-[#d6d0c8]'}`}>
              <div className="text-[12px] text-[#78716c] leading-tight min-h-[30px]">{x.label}</div>
              <div className="text-2xl font-bold text-[#1c1917] tracking-tight mt-1">{fmt(x.key, c)}</div>
              <div className="mt-1.5 h-5">{p !== null ? (x.key === 'engRate' ? <Delta cur={c * 100} prev={p * 100} mode="abs" /> : <Delta cur={c} prev={p} />) : null}</div>
              <Spark values={daily(x.key).slice(ar.a, ar.b + 1)} active={active} />
            </button>
          );
        })}
      </div>
      <div className="bg-white border border-[#eceae6] rounded-2xl p-5 mb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h2 className="font-bold text-[#1c1917]">{GA_METRICS.find((x) => x.key === m)?.label} theo ngày</h2>
          <div className="flex items-center gap-4 text-xs text-[#78716c]">
            <span className="flex items-center gap-1.5"><span className="w-3 h-[3px] rounded bg-brand-orange" /> Kỳ này</span>
            {showCmp && <span className="flex items-center gap-1.5"><span className="w-3 border-t-2 border-dashed border-[#a8a29e]" /> Kỳ trước</span>}
          </div>
        </div>
        <LineChart cur={cur} prev={prev} curDates={curDates} prevDates={prevDates} fmt={(v) => fmt(m, v)} zeroBased smallMax={m === 'engRate' ? 0.001 : 1} />
      </div>
    </>
  );
}

type Preset = '7d' | '28d' | '90d' | 'all' | 'thisMonth' | 'lastMonth' | 'custom';
const PRESETS: { key: Preset; label: string }[] = [
  { key: '7d', label: '7 ngày' }, { key: '28d', label: '28 ngày' }, { key: '90d', label: '90 ngày' },
  { key: 'thisMonth', label: 'Tháng này' }, { key: 'lastMonth', label: 'Tháng trước' }, { key: 'all', label: 'Tất cả' },
];
type TabKey = 'actions' | 'seo' | 'realtime' | 'ga' | 'pages' | 'source' | 'device' | 'geo' | 'users' | 'landing' | 'events';
const TABS: { key: TabKey; label: string }[] = [
  { key: 'actions', label: 'Gợi ý việc cần làm' }, { key: 'seo', label: 'Bài blog (SEO)' }, { key: 'realtime', label: 'Thời gian thực' }, { key: 'ga', label: 'Tổng quan Analytics' }, { key: 'pages', label: 'Tất cả trang' }, { key: 'source', label: 'Nguồn truy cập' },
  { key: 'device', label: 'Thiết bị' }, { key: 'geo', label: 'Địa lý' }, { key: 'users', label: 'Người dùng' },
  { key: 'landing', label: 'Trang đích' }, { key: 'events', label: 'Sự kiện' },
];
type SortKey = 'clicks' | 'impr' | 'ctr' | 'pos' | 'sessions' | 'avgSec' | 'ai' | 'leads' | 'change';

function Inner() {
  const [data, setData] = useState<DailyDoc | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preset, setPreset] = useState<Preset>('28d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [compare, setCompare] = useState(true);
  const [metric, setMetric] = useState<MetricKey>('clicks');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortKey>('clicks');
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const [open, setOpen] = useState<string | null>(null);
  const [aud, setAud] = useState<AudienceDoc | null>(null);
  const [ins, setIns] = useState<InsightsDoc | null>(null);
  const [tab, setTab] = useState<TabKey>('actions');
  const [scopeKey, setScopeKey] = useState<'blog' | 'site'>('blog');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      if (DEV_PREVIEW) {
        const m = sanitize(mockDoc());
        setData(m);
        setAud(sanitizeAudience(mockAudience(m.dates)));
        setIns(sanitizeInsights(mockInsights()));
      } else {
        const [snap, audSnap, insSnap] = await Promise.all([getDoc(doc(db, 'seoStats', 'daily')), getDoc(doc(db, 'seoStats', 'audience')).catch(() => null), getDoc(doc(db, 'seoStats', 'insights')).catch(() => null)]);
        setIns(insSnap && insSnap.exists() ? sanitizeInsights(insSnap.data()) : null);
        setData(snap.exists() ? sanitize(snap.data()) : null);
        setAud(audSnap && audSnap.exists() ? sanitizeAudience(audSnap.data()) : null);
      }
    } catch (e) {
      setError('Không đọc được số liệu: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
    fetchBlogRows().then((rows) => setTitles(Object.fromEntries(rows.map((r) => [r.id, r.data.title || r.id])))).catch(() => {});
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const res: any = await httpsCallable(getCloudFunctions(), 'refreshSeoStats')({});
      if (res?.data?.errors?.length) setError(res.data.errors.map((x: any) => `${x.source}: ${x.message}`).join(' | '));
      await load();
    } catch (e) {
      setError('Cập nhật thất bại: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setRefreshing(false);
    }
  };

  const dates = data?.dates ?? [];
  const last = dates.length - 1;

  // Khoảng đang chọn -> chỉ số mảng [a, b]
  const range = useMemo(() => {
    if (!data || last < 0) return null;
    const idxOnOrAfter = (d: string) => { const k = dates.findIndex((x) => x >= d); return k < 0 ? last : k; };
    const idxOnOrBefore = (d: string) => { let k = last; while (k > 0 && dates[k] > d) k--; return k; };
    let a = 0, b = last;
    const endMonth = dates[last].slice(0, 7);
    if (preset === '7d') a = Math.max(0, last - 6);
    else if (preset === '28d') a = Math.max(0, last - 27);
    else if (preset === '90d') a = Math.max(0, last - 89);
    else if (preset === 'thisMonth') a = idxOnOrAfter(`${endMonth}-01`);
    else if (preset === 'lastMonth') {
      const [y, m] = endMonth.split('-').map(Number);
      const pm = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
      a = idxOnOrAfter(`${pm}-01`);
      b = Math.max(a, idxOnOrBefore(`${pm}-31`));
    } else if (preset === 'custom' && customStart && customEnd) {
      a = idxOnOrAfter(customStart); b = idxOnOrBefore(customEnd);
      if (b < a) b = a;
    }
    const len = b - a + 1;
    const pa = a - len, pb = a - 1;
    const prevAvail = pa >= 0 ? len : Math.max(0, pb + 1); // số ngày kỳ trước có dữ liệu
    return { a, b, len, pa: Math.max(0, pa), pb, prevOk: prevAvail >= Math.ceil(len * 0.5) && pb >= 0, prevAvail };
  }, [data, preset, customStart, customEnd, dates, last]);

  const showCmp = compare && !!range?.prevOk;

  const site = useMemo(() => (data ? siteSeries(data) : null), [data]);
  const pageRows = useMemo(() => {
    if (!data || !range) return [];
    return Object.entries(data.pages).map(([path, s]) => ({
      path, slug: path.replace('/blog/', ''), series: s,
      cur: metricsOf(s, range.a, range.b),
      prev: showCmp ? metricsOf(s, range.pa, range.pb) : null,
    }));
  }, [data, range, showCmp]);

  const totals = useMemo(() => {
    const agg = (get: (r: typeof pageRows[number]) => Metrics | null): Metrics => {
      const t: Metrics = { clicks: 0, impr: 0, ctr: 0, pos: 0, sessions: 0, avgSec: 0, ai: 0, leads: 0 };
      let posW = 0, sec = 0;
      for (const r of pageRows) {
        const m = get(r); if (!m) continue;
        t.clicks += m.clicks; t.impr += m.impr; t.sessions += m.sessions; t.ai += m.ai; t.leads += m.leads;
        posW += m.pos * m.impr; sec += m.avgSec * m.sessions;
      }
      t.ctr = t.impr ? t.clicks / t.impr : 0; t.pos = t.impr ? posW / t.impr : 0; t.avgSec = t.sessions ? sec / t.sessions : 0;
      return t;
    };
    return { cur: agg((r) => r.cur), prev: showCmp ? agg((r) => r.prev) : null };
  }, [pageRows, showCmp]);

  const chart = useMemo(() => {
    if (!site || !range) return null;
    const cur = site[metric].slice(range.a, range.b + 1);
    const curDates = dates.slice(range.a, range.b + 1);
    if (!showCmp) return { cur, curDates, prev: null, prevDates: null };
    const len = range.len;
    const prev = Array.from({ length: len }, (_, k) => { const i = range.a - len + k; return i >= 0 ? site[metric][i] : null; });
    const prevDates = Array.from({ length: len }, (_, k) => dates[range.a - len + k] ?? '');
    return { cur, curDates, prev, prevDates };
  }, [site, range, metric, showCmp, dates]);

  const channelRows = useMemo(() => {
    if (!data || !range) return [];
    const rows = Object.entries(data.channels).map(([name, arr]) => ({
      name, cur: sum(arr, range.a, range.b), prev: showCmp ? sum(arr, range.pa, range.pb) : null,
    }));
    return rows.filter((r) => r.cur || r.prev).sort((x, y) => y.cur - x.cur);
  }, [data, range, showCmp]);
  const channelTotal = channelRows.reduce((t, r) => t + r.cur, 0);

  const sortedRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = pageRows.filter((r) => !q || r.slug.includes(q) || (titles[r.slug] || '').toLowerCase().includes(q));
    const val = (r: typeof pageRows[number]) => {
      if (sort === 'change') return r.prev ? r.cur.clicks - r.prev.clicks : r.cur.clicks;
      if (sort === 'pos') return r.cur.pos || 999; // vị trí nhỏ = tốt
      return r.cur[sort as keyof Metrics] as number;
    };
    // Mặc định (sortDir = -1) là giảm dần; riêng vị trí thì nhỏ nhất (tốt nhất) lên đầu.
    return [...list].sort((x, y) => (val(x) - val(y)) * sortDir * (sort === 'pos' ? -1 : 1));
  }, [pageRows, search, sort, sortDir, titles]);

  const movers = useMemo(() => {
    if (!showCmp) return null;
    const withDiff = pageRows.map((r) => ({ r, d: r.cur.clicks - (r.prev?.clicks ?? 0) }));
    return {
      up: [...withDiff].filter((x) => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 5),
      down: [...withDiff].filter((x) => x.d < 0).sort((a, b) => a.d - b.d).slice(0, 5),
    };
  }, [pageRows, showCmp]);

  const setSortKey = (k: SortKey) => { if (sort === k) setSortDir((d) => (d === 1 ? -1 : 1)); else { setSort(k); setSortDir(-1); } };
  const sortIcon = (k: SortKey) => (sort === k ? (sortDir === -1 ? <ArrowDown className="w-3 h-3 inline ml-0.5" /> : <ArrowUp className="w-3 h-3 inline ml-0.5" />) : null);

  const periodLabel = range && data ? `${fmtDayFull(dates[range.a])} – ${fmtDayFull(dates[range.b])}` : '';
  const prevLabel = range && showCmp ? `${fmtDayFull(dates[range.pa])} – ${fmtDayFull(dates[range.pb])}` : '';

  return (
    <div className="p-6 md:p-8 max-w-[1480px] mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-[#1c1917]">Hiệu quả SEO</h1>
          <p className="text-sm text-[#78716c] mt-1">Các bài blog · Google Search Console + Google Analytics + khách đăng ký</p>
          {data && <p className="text-xs text-[#a8a29e] mt-1">Cập nhật lúc {new Date(data.generatedAt).toLocaleString('vi-VN')} · tự động mỗi đêm · dữ liệu đến {fmtDayFull(dates[last])}</p>}
        </div>
        <button onClick={refresh} disabled={refreshing || DEV_PREVIEW} className="flex items-center gap-2 bg-[#17120f] hover:bg-[#2c1d14] text-white px-4 py-2.5 rounded-xl text-[13px] font-semibold transition-colors disabled:opacity-50">
          {refreshing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          {refreshing ? 'Đang kéo số liệu…' : 'Cập nhật ngay'}
        </button>
      </div>

      {error && (
        <div className="flex gap-2.5 items-start p-4 mb-5 bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> <span className="break-words">{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-24"><Loader2 className="w-8 h-8 animate-spin text-brand-orange" /></div>
      ) : !data || !range || !site ? (
        <div className="bg-white border border-[#eceae6] rounded-2xl p-10 text-center">
          <Sparkles className="w-8 h-8 text-brand-orange mx-auto mb-3" />
          <h2 className="text-lg font-bold text-[#1c1917] mb-2">Chưa có số liệu theo ngày</h2>
          <p className="text-sm text-[#78716c] max-w-md mx-auto leading-relaxed">Bấm <b>Cập nhật ngay</b> để kéo dữ liệu lần đầu (mất khoảng 30 giây). Từ đó hệ thống tự cập nhật mỗi đêm.</p>
        </div>
      ) : (
        <>
          {data.errors.length > 0 && (
            <div className="mb-4 space-y-2">
              {[...new Map(data.errors.map((e) => [e.source + e.message, e])).values()].map((er) => (
                <div key={er.source + er.message} className="flex gap-2.5 items-start p-3.5 bg-amber-100 border border-amber-200 text-amber-800 text-sm rounded-xl">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span className="break-words"><b>{er.source === 'searchConsole' ? 'Search Console' : er.source === 'analytics' ? 'Google Analytics' : er.source === 'leads' ? 'Khách đăng ký' : er.source}:</b> {er.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Tab */}
          <div className="flex flex-wrap items-center gap-3 mb-3">
            <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#ece9e4]">
              {TABS.map((t) => (
                <button key={t.key} onClick={() => setTab(t.key)} className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all ${tab === t.key ? 'bg-white text-[#1c1917] shadow-sm' : 'text-[#78716c] hover:text-[#1c1917]'}`}>{t.label}</button>
              ))}
            </div>
            {tab !== 'actions' && tab !== 'seo' && tab !== 'realtime' && tab !== 'pages' && (
              <div className="inline-flex p-1 rounded-xl bg-[#ece9e4] ml-auto">
                {([['blog', 'Chỉ trang blog'], ['site', 'Toàn website']] as const).map(([k, l]) => (
                  <button key={k} onClick={() => setScopeKey(k)} className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-all ${scopeKey === k ? 'bg-white text-[#1c1917] shadow-sm' : 'text-[#78716c] hover:text-[#1c1917]'}`}>{l}</button>
                ))}
              </div>
            )}
          </div>

          {tab !== 'realtime' && tab !== 'actions' && (
            <>
          {/* Thanh chọn khoảng thời gian + so sánh */}
          <div className="bg-white border border-[#eceae6] rounded-2xl p-3 mb-3 flex flex-wrap items-center gap-3">
            <CalendarDays className="w-4 h-4 text-[#78716c] ml-1" />
            <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#ece9e4]">
              {PRESETS.map((p) => (
                <button key={p.key} onClick={() => setPreset(p.key)} className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-all ${preset === p.key ? 'bg-white text-[#1c1917] shadow-sm' : 'text-[#78716c] hover:text-[#1c1917]'}`}>
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 text-sm">
              <input type="date" min={dates[0]} max={dates[last]} value={preset === 'custom' ? customStart : dates[range.a]} onChange={(e) => { setCustomStart(e.target.value); setCustomEnd(preset === 'custom' ? customEnd : dates[range.b]); setPreset('custom'); }} className="px-2 py-1.5 bg-white border border-[#eceae6] rounded-lg text-[13px] text-[#1c1917] focus:outline-none focus:border-brand-orange" />
              <span className="text-[#a8a29e]">→</span>
              <input type="date" min={dates[0]} max={dates[last]} value={preset === 'custom' ? customEnd : dates[range.b]} onChange={(e) => { setCustomEnd(e.target.value); setCustomStart(preset === 'custom' ? customStart : dates[range.a]); setPreset('custom'); }} className="px-2 py-1.5 bg-white border border-[#eceae6] rounded-lg text-[13px] text-[#1c1917] focus:outline-none focus:border-brand-orange" />
            </div>
            <label className="flex items-center gap-2 text-[13px] text-[#44403c] cursor-pointer ml-auto pr-2">
              <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} className="w-4 h-4 accent-brand-orange" />
              So sánh với kỳ trước
            </label>
          </div>
          <p className="text-xs text-[#78716c] mb-4 px-1">
            <b className="text-[#1c1917]">{periodLabel}</b> ({range.len} ngày)
            {showCmp ? <> · so với <b className="text-[#1c1917]">{prevLabel}</b></> : compare ? <span className="text-amber-700"> · chưa đủ dữ liệu kỳ trước để so sánh (mới có {range.prevAvail}/{range.len} ngày)</span> : null}
          </p>

            </>
          )}

          {tab === 'seo' && (
            <>
          {/* Thẻ chỉ số: bấm để đổi biểu đồ */}
          <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 mb-5">
            {METRICS.map((m) => {
              const cur = totals.cur[m.key === 'impr' ? 'impr' : (m.key as keyof Metrics)] as number;
              const prev = totals.prev ? (totals.prev[m.key === 'impr' ? 'impr' : (m.key as keyof Metrics)] as number) : null;
              const active = metric === m.key;
              return (
                <button key={m.key} onClick={() => setMetric(m.key)} className={`text-left bg-white rounded-2xl p-4 border transition-all ${active ? 'border-brand-orange shadow-[0_0_0_1px_var(--color-brand-orange)]' : 'border-[#eceae6] hover:border-[#d6d0c8]'}`}>
                  <div className="text-[12px] text-[#78716c] leading-tight min-h-[30px]">{m.label}</div>
                  <div className="text-2xl font-bold text-[#1c1917] tracking-tight mt-1">{fmtMetric(m.key, cur)}</div>
                  <div className="mt-1.5 h-5">
                    {prev !== null ? (m.key === 'pos' ? <Delta cur={cur} prev={prev} mode="abs" invert /> : m.key === 'ctr' ? <Delta cur={cur * 100} prev={prev * 100} mode="abs" /> : <Delta cur={cur} prev={prev} />) : <span className="text-[11px] text-[#a8a29e]">{m.hint || ''}</span>}
                  </div>
                  <Spark values={site[m.key].slice(range.a, range.b + 1)} active={active} />
                </button>
              );
            })}
          </div>

          <div className="bg-white border border-[#eceae6] rounded-2xl p-5 mb-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h2 className="font-bold text-[#1c1917]">{METRICS.find((m) => m.key === metric)?.label} theo ngày</h2>
              <div className="flex items-center gap-4 text-xs text-[#78716c]">
                <span className="flex items-center gap-1.5"><span className="w-3 h-[3px] rounded bg-brand-orange" /> Kỳ này</span>
                {showCmp && <span className="flex items-center gap-1.5"><span className="w-3 border-t-2 border-dashed border-[#a8a29e]" /> Kỳ trước</span>}
              </div>
            </div>
            {chart && <LineChart cur={chart.cur} prev={chart.prev} curDates={chart.curDates} prevDates={chart.prevDates} fmt={(v) => (metric === 'ctr' ? `${(v * 100).toFixed(1)}%` : metric === 'pos' ? v.toFixed(1) : nf(v))} zeroBased={metric !== 'pos'} smallMax={metric === 'ctr' ? 0.001 : 1} />}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
            <div className="bg-white border border-[#eceae6] rounded-2xl p-5">
              <h2 className="font-bold text-[#1c1917] mb-1">Nguồn truy cập vào blog</h2>
              <p className="text-xs text-[#78716c] mb-4">Số phiên theo kênh (Google Analytics)</p>
              {channelRows.length === 0 ? <p className="text-sm text-[#78716c]">Chưa có dữ liệu kênh trong khoảng này.</p> : (
                <div className="space-y-3">
                  {channelRows.map((c) => (
                    <div key={c.name}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="text-[#1c1917] font-medium">{CHANNEL_VI[c.name] || c.name}</span>
                        <span className="flex items-center gap-2"><b>{nf(c.cur)}</b><span className="text-xs text-[#78716c] w-10 text-right">{channelTotal ? Math.round((c.cur / channelTotal) * 100) : 0}%</span>{c.prev !== null && <Delta cur={c.cur} prev={c.prev} />}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#f3f1ee] overflow-hidden"><div className="h-full rounded-full bg-brand-orange" style={{ width: `${channelTotal ? (c.cur / channelTotal) * 100 : 0}%` }} /></div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="bg-white border border-[#eceae6] rounded-2xl p-5">
              <h2 className="font-bold text-[#1c1917] mb-1">Bài tăng / giảm nhiều nhất</h2>
              <p className="text-xs text-[#78716c] mb-4">Chênh lệch lượt nhấp từ Google so với kỳ trước</p>
              {!movers ? <p className="text-sm text-[#78716c]">Bật “So sánh với kỳ trước” để xem.</p> : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {([['Tăng nhiều nhất', movers.up, true], ['Giảm nhiều nhất', movers.down, false]] as const).map(([title, list, up]) => (
                    <div key={title}>
                      <div className={`text-[12px] font-semibold mb-2 ${up ? 'text-green-700' : 'text-red-600'}`}>{title}</div>
                      {list.length === 0 ? <p className="text-xs text-[#a8a29e]">Không có.</p> : (
                        <ul className="space-y-2">
                          {list.map(({ r, d }) => (
                            <li key={r.path} className="flex items-start gap-2 text-sm">
                              {up ? <ArrowUpRight className="w-4 h-4 text-green-700 shrink-0 mt-0.5" /> : <ArrowDownRight className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />}
                              <span className="min-w-0 flex-1 text-[#1c1917] line-clamp-2 leading-snug">{titles[r.slug] || r.slug}</span>
                              <b className={up ? 'text-green-700' : 'text-red-600'}>{d > 0 ? '+' : ''}{nf(d)}</b>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-[#eceae6] rounded-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-b border-[#eceae6]">
              <h2 className="font-bold text-[#1c1917]">Hiệu quả từng bài ({sortedRows.length})</h2>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#a8a29e]" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm bài…" className="pl-9 pr-3 py-2 w-52 bg-white border border-[#eceae6] text-sm text-[#1c1917] rounded-xl focus:outline-none focus:border-brand-orange" />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[12px] text-[#78716c] bg-[#faf9f7] select-none">
                    <th className="px-5 py-3 font-semibold">Bài viết</th>
                    {([['clicks', 'Nhấp'], ['impr', 'Hiển thị'], ['ctr', 'CTR'], ['pos', 'Vị trí'], ['sessions', 'Phiên GA'], ['avgSec', 'Đọc TB'], ['ai', 'Từ AI'], ['leads', 'Khách ĐK']] as const).map(([k, label]) => (
                      <th key={k} onClick={() => setSortKey(k)} className="px-3 py-3 font-semibold text-right cursor-pointer hover:text-[#1c1917] whitespace-nowrap">{label}{sortIcon(k)}</th>
                    ))}
                    <th onClick={() => setSortKey('change')} className="px-5 py-3 font-semibold cursor-pointer hover:text-[#1c1917] whitespace-nowrap">Xu hướng{sortIcon('change')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((r) => {
                    const isOpen = open === r.path;
                    const posDelta = r.prev && r.prev.pos && r.cur.pos ? r.prev.pos - r.cur.pos : 0;
                    return (
                      <RowFragment key={r.path} isOpen={isOpen} onToggle={() => setOpen(isOpen ? null : r.path)}
                        head={
                          <>
                            <td className="px-5 py-3.5">
                              <div className="flex items-start gap-2">
                                {isOpen ? <ChevronDown className="w-4 h-4 mt-0.5 text-[#a8a29e] shrink-0" /> : <ChevronRight className="w-4 h-4 mt-0.5 text-[#a8a29e] shrink-0" />}
                                <div className="min-w-0">
                                  <div className="font-semibold text-[#1c1917] line-clamp-1 max-w-[320px]">{titles[r.slug] || r.slug}</div>
                                  <a href={r.path} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="text-xs text-[#78716c] hover:text-brand-orange font-mono">{r.path}</a>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3.5 text-right"><div className="font-semibold text-[#1c1917]">{nf(r.cur.clicks)}</div>{r.prev && <div className="mt-0.5"><Delta cur={r.cur.clicks} prev={r.prev.clicks} /></div>}</td>
                            <td className="px-3 py-3.5 text-right text-[#44403c]">{nf(r.cur.impr)}</td>
                            <td className="px-3 py-3.5 text-right text-[#44403c]">{(r.cur.ctr * 100).toFixed(1)}%</td>
                            <td className="px-3 py-3.5 text-right"><div className="font-semibold text-[#1c1917]">{r.cur.pos ? r.cur.pos.toFixed(1) : '—'}</div>{posDelta !== 0 && <div className={`text-[11px] font-semibold ${posDelta > 0 ? 'text-green-700' : 'text-red-600'}`}>{posDelta > 0 ? '▲' : '▼'} {Math.abs(posDelta).toFixed(1)}</div>}</td>
                            <td className="px-3 py-3.5 text-right text-[#44403c]">{nf(r.cur.sessions)}</td>
                            <td className="px-3 py-3.5 text-right text-[#44403c]">{fmtSec(r.cur.avgSec)}</td>
                            <td className="px-3 py-3.5 text-right text-[#44403c]">{r.cur.ai ? nf(r.cur.ai) : '—'}</td>
                            <td className="px-3 py-3.5 text-right font-semibold text-[#1c1917]">{r.cur.leads ? nf(r.cur.leads) : '—'}</td>
                            <td className="px-5 py-3.5">{r.prev ? <TrendChip cur={r.cur.clicks} prev={r.prev.clicks} /> : <span className="text-[#a8a29e] text-xs">—</span>}</td>
                          </>
                        }
                        body={
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pl-6">
                            <div>
                              <div className="text-[12px] font-semibold text-[#78716c] mb-1">Lượt nhấp mỗi ngày trong khoảng đã chọn</div>
                              <Spark values={r.series.c.slice(range.a, range.b + 1)} active />
                            </div>
                            <div>
                              <div className="text-[12px] font-semibold text-[#78716c] mb-1">Từ khóa mang traffic về{data.queriesRange ? ` (${fmtDayFull(data.queriesRange.start)} – ${fmtDayFull(data.queriesRange.end)})` : ''}</div>
                              {(data.queries[r.path] || []).length === 0 ? <p className="text-sm text-[#78716c]">Chưa có từ khóa nào.</p> : (
                                <table className="text-sm">
                                  <thead><tr className="text-[12px] text-[#78716c]"><th className="pr-6 py-1 text-left font-semibold">Từ khóa</th><th className="pr-5 py-1 text-right font-semibold">Nhấp</th><th className="pr-5 py-1 text-right font-semibold">Hiển thị</th><th className="py-1 text-right font-semibold">Vị trí</th></tr></thead>
                                  <tbody>{(data.queries[r.path] || []).map((q) => (<tr key={q.query} className="border-t border-[#eceae6]"><td className="pr-6 py-1.5 text-[#1c1917]">{q.query}</td><td className="pr-5 py-1.5 text-right">{nf(q.clicks)}</td><td className="pr-5 py-1.5 text-right text-[#44403c]">{nf(q.impressions)}</td><td className="py-1.5 text-right text-[#44403c]">{q.position.toFixed(1)}</td></tr>))}</tbody>
                                </table>
                              )}
                            </div>
                          </div>
                        }
                      />
                    );
                  })}
                  {sortedRows.length === 0 && <tr><td colSpan={10} className="px-5 py-10 text-center text-[#78716c]">Không có bài nào khớp.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="px-5 py-3 text-[11px] text-[#a8a29e] border-t border-[#eceae6]">
              “Khách ĐK” = khách điền form mà trang đầu tiên họ vào là bài này. Vị trí: ▲ xanh là lên hạng. Google ẩn các từ khóa quá ít lượt tìm nên tổng theo từ khóa có thể nhỏ hơn tổng theo trang. Search Console chỉ có dữ liệu từ lúc website được thêm vào Search Console.
            </p>
          </div>
            </>
          )}
          {tab === 'actions' && <ActionsTab ins={ins} data={data} titles={titles} />}
          {tab === 'realtime' && <RealtimeTab />}
          {tab !== 'actions' && tab !== 'seo' && tab !== 'realtime' && (
            !aud ? (
              <div className="bg-white border border-[#eceae6] rounded-2xl p-10 text-center">
                <Sparkles className="w-8 h-8 text-brand-orange mx-auto mb-3" />
                <h2 className="text-lg font-bold text-[#1c1917] mb-2">Chưa có số liệu Analytics chi tiết</h2>
                <p className="text-sm text-[#78716c] max-w-md mx-auto leading-relaxed">Bấm <b>Cập nhật ngay</b> để kéo dữ liệu thiết bị, địa lý, nguồn truy cập… từ Google Analytics (khoảng 1 phút).</p>
              </div>
            ) : (
              <AudienceTabs tab={tab} aud={aud} scopeKey={scopeKey} range={range} dates={dates} showCmp={showCmp} titles={titles} />
            )
          )}
        </>
      )}
    </div>
  );
}

// ---------- Tên hiển thị cho các trang ----------
const PAGE_VI: Record<string, string> = {
  '/': 'Trang chủ', '/blog': 'Blog (danh sách)', '/lich-tap': 'Lịch tập', '/huan-luyen-vien': 'Huấn luyện viên', '/tri-lieu': 'Phục hồi & Trị liệu',
  '/dich-vu': 'Dịch vụ', '/dich-vu/gym': 'Dịch vụ: Gym', '/dich-vu/group-training': 'Dịch vụ: Group Training', '/dich-vu/massage-tri-lieu': 'Dịch vụ: Massage trị liệu',
  '/dich-vu/ice-bath': 'Dịch vụ: Ice Bath', '/dich-vu/cong-nghe-cao': 'Dịch vụ: Công nghệ cao', '/bo-mon/fox-strength': 'Bộ môn: Fox Strength', '/bo-mon/fox-run': 'Bộ môn: Fox Run',
  '/bo-mon/do-khop': 'Bộ môn: Độ Khớp', '/bo-mon/hybrid-training': 'Bộ môn: Hybrid Training', '/bo-mon/hyrox': 'Bộ môn: Hyrox', '/bo-mon/next-gen-foundation': 'Bộ môn: Next Gen Foundation',
  '/chinh-sach-bao-mat': 'Chính sách bảo mật',
};
const pageLabel = (path: string, titles: Record<string, string>) => {
  if (PAGE_VI[path]) return PAGE_VI[path];
  if (path.startsWith('/blog/')) return titles[path.slice(6)] || path;
  if (path.startsWith('/landing/')) return `Landing: ${path.slice(9)}`;
  return path;
};

// ---------- Thời gian thực ----------
interface RealtimeData { at: number; activeUsers: number; perMinute: number[]; pages: { name: string; users: number }[]; countries: { name: string; users: number }[]; cities: { name: string; users: number }[]; devices: { name: string; users: number }[] }
function mockRealtime(): RealtimeData {
  const r = () => Math.random();
  const perMinute = Array.from({ length: 30 }, () => Math.round(2 + r() * 7));
  return {
    at: Date.now(), activeUsers: Math.round(perMinute.slice(0, 5).reduce((a, b) => a + b, 0) / 2), perMinute,
    pages: [{ name: 'Trang chủ', users: 6 }, { name: 'Massage thể thao là gì?', users: 4 }, { name: 'Lịch tập', users: 3 }, { name: 'Group Training', users: 2 }],
    countries: [{ name: 'Vietnam', users: 14 }, { name: 'United States', users: 1 }], cities: [{ name: 'Ho Chi Minh City', users: 9 }, { name: 'Hanoi', users: 3 }, { name: 'Da Nang', users: 2 }],
    devices: [{ name: 'mobile', users: 11 }, { name: 'desktop', users: 4 }],
  };
}
function RealtimeTab() {
  const [rt, setRt] = useState<RealtimeData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const res: any = DEV_PREVIEW ? { data: mockRealtime() } : await httpsCallable(getCloudFunctions(), 'refreshSeoStats')({ mode: 'realtime' });
        if (!stop) { setRt(res.data as RealtimeData); setErr(null); }
      } catch (e) {
        if (!stop) setErr(e instanceof Error ? e.message : String(e));
      }
    };
    tick();
    const id = setInterval(tick, 30000);
    return () => { stop = true; clearInterval(id); };
  }, []);
  if (err && !rt) return <div className="flex gap-2.5 items-start p-4 bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> Không lấy được số liệu thời gian thực: {err}</div>;
  if (!rt) return <div className="flex justify-center py-20"><Loader2 className="w-7 h-7 animate-spin text-brand-orange" /></div>;
  const bars = [...rt.perMinute].reverse(); // trái = 29 phút trước, phải = hiện tại
  const max = Math.max(...bars, 1);
  const List = ({ title, rows, label }: { title: string; rows: { name: string; users: number }[]; label?: (n: string) => string }) => (
    <div className="bg-white border border-[#eceae6] rounded-2xl p-5">
      <h2 className="font-bold text-[#1c1917] mb-3">{title}</h2>
      {rows.length === 0 ? <p className="text-sm text-[#78716c]">Chưa có ai.</p> : (
        <ul className="space-y-2">
          {rows.map((x) => (
            <li key={x.name} className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate text-[#1c1917]">{label ? label(x.name) : x.name}</span>
              <b className="text-[#1c1917]">{x.users}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-5">
        <div className="bg-white border border-[#eceae6] rounded-2xl p-6 flex flex-col justify-center">
          <div className="flex items-center gap-2 text-sm text-[#78716c]"><span className="relative flex w-2.5 h-2.5"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-500 opacity-60" /><span className="relative inline-flex rounded-full w-2.5 h-2.5 bg-green-500" /></span>Người dùng đang hoạt động</div>
          <div className="text-6xl font-bold text-[#1c1917] tracking-tight mt-2">{rt.activeUsers}</div>
          <div className="text-xs text-[#a8a29e] mt-2">trong 30 phút qua · cập nhật {new Date(rt.at).toLocaleTimeString('vi-VN')} · tự làm mới mỗi 30 giây</div>
        </div>
        <div className="lg:col-span-2 bg-white border border-[#eceae6] rounded-2xl p-5">
          <h2 className="font-bold text-[#1c1917] mb-3">Người dùng mỗi phút (30 phút gần nhất)</h2>
          <svg viewBox="0 0 300 80" className="w-full h-28" preserveAspectRatio="none" role="img" aria-label="Người dùng mỗi phút">
            {bars.map((v, k) => <rect key={k} x={k * 10 + 1} y={78 - (v / max) * 74} width="8" height={(v / max) * 74} rx="1.5" fill="var(--color-brand-orange)" opacity={k === 29 ? 1 : 0.55} />)}
          </svg>
          <div className="flex justify-between text-[11px] text-[#a8a29e] mt-1"><span>30 phút trước</span><span>Bây giờ</span></div>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-5">
        <List title="Đang xem trang" rows={rt.pages} />
        <List title="Thành phố" rows={rt.cities} />
        <List title="Quốc gia" rows={rt.countries} label={(n) => COUNTRY_VI[n] || n} />
        <List title="Thiết bị" rows={rt.devices} label={(n) => DEVICE_VI[n] || n} />
      </div>
    </>
  );
}

// ---------- Tất cả trang ----------
function PagesTab({ aud, ar, showCmp, titles }: { aud: AudienceDoc; ar: { a: number; b: number; pa: number; pb: number }; showCmp: boolean; titles: Record<string, string> }) {
  const [q, setQ] = useState('');
  const [sortKey, setSortKey] = useState<'v' | 's' | 'avg'>('v');
  const rows = useMemo(() => {
    const list = Object.entries(aud.scopes.site.pages).map(([path, p]) => {
      const v = sum(p.v, ar.a, ar.b), s = sum(p.s, ar.a, ar.b), e = sum(p.e, ar.a, ar.b);
      const pv = showCmp ? sum(p.v, ar.pa, ar.pb) : null, ps = showCmp ? sum(p.s, ar.pa, ar.pb) : null;
      return { path, label: pageLabel(path, titles), v, s, avg: s ? e / s : 0, pv, ps };
    }).filter((r) => r.v || r.s);
    const f = q.trim().toLowerCase();
    return list.filter((r) => !f || r.path.toLowerCase().includes(f) || r.label.toLowerCase().includes(f)).sort((a, b) => (b[sortKey] as number) - (a[sortKey] as number));
  }, [aud, ar, showCmp, titles, q, sortKey]);
  const total = rows.reduce((t, r) => t + r.v, 0);
  if (Object.keys(aud.scopes.site.pages).length === 0) return <div className="bg-white border border-[#eceae6] rounded-2xl p-8 text-center text-sm text-[#78716c]">Chưa có số liệu theo trang. Bấm <b>Cập nhật ngay</b> để kéo dữ liệu.</div>;
  return (
    <div className="bg-white border border-[#eceae6] rounded-2xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-b border-[#eceae6]">
        <div><h2 className="font-bold text-[#1c1917]">Trang và màn hình ({rows.length})</h2><p className="text-xs text-[#78716c] mt-0.5">Toàn bộ website, theo lượt xem trang</p></div>
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#a8a29e]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm trang…" className="pl-9 pr-3 py-2 w-52 bg-white border border-[#eceae6] text-sm text-[#1c1917] rounded-xl focus:outline-none focus:border-brand-orange" />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[12px] text-[#78716c] bg-[#faf9f7] select-none">
              <th className="px-5 py-3 font-semibold">Trang</th>
              {([['v', 'Lượt xem'], ['s', 'Phiên'], ['avg', 'Tương tác TB / phiên']] as const).map(([k, l]) => (
                <th key={k} onClick={() => setSortKey(k)} className="px-3 py-3 font-semibold text-right cursor-pointer hover:text-[#1c1917] whitespace-nowrap">{l}{sortKey === k ? <ArrowDown className="w-3 h-3 inline ml-0.5" /> : null}</th>
              ))}
              <th className="px-5 py-3 font-semibold text-right">Tỷ trọng</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.path} className="border-t border-[#eceae6]">
                <td className="px-5 py-3"><div className="font-semibold text-[#1c1917] line-clamp-1 max-w-[380px]">{r.label}</div><a href={r.path} target="_blank" rel="noopener noreferrer" className="text-xs text-[#78716c] hover:text-brand-orange font-mono">{r.path}</a></td>
                <td className="px-3 py-3 text-right"><div className="font-semibold text-[#1c1917]">{nf(r.v)}</div>{r.pv !== null && <div className="mt-0.5"><Delta cur={r.v} prev={r.pv} /></div>}</td>
                <td className="px-3 py-3 text-right"><div className="text-[#44403c]">{nf(r.s)}</div>{r.ps !== null && <div className="mt-0.5"><Delta cur={r.s} prev={r.ps} /></div>}</td>
                <td className="px-3 py-3 text-right text-[#44403c]">{fmtSec(r.avg)}</td>
                <td className="px-5 py-3 text-right text-[#78716c]">{total ? `${((r.v / total) * 100).toFixed(1)}%` : '—'}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="px-5 py-10 text-center text-[#78716c]">Không có trang nào.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------- Giờ khách vào (bản đồ nhiệt giờ x thứ) ----------
const DOW = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
function HeatmapCard({ heat }: { heat: { p28: number[][] | null; p90: number[][] | null } }) {
  const [p, setP] = useState<'p28' | 'p90'>('p28');
  const m = heat[p];
  const order = [1, 2, 3, 4, 5, 6, 0];
  let max = 0, best = { d: 0, h: 0, v: 0 }, total = 0;
  if (m) for (let d = 0; d < 7; d++) for (let h = 0; h < 24; h++) { const v = m[d][h]; total += v; if (v > max) { max = v; best = { d, h, v }; } }
  return (
    <div className="bg-white border border-[#eceae6] rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h2 className="font-bold text-[#1c1917]">Khách vào website lúc nào?</h2>
          <p className="text-xs text-[#78716c] mt-0.5">Số phiên theo giờ trong ngày và thứ trong tuần (giờ Việt Nam)</p>
        </div>
        <div className="inline-flex p-1 rounded-xl bg-[#ece9e4]">
          {([['p28', '28 ngày'], ['p90', '90 ngày']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setP(k)} className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-all ${p === k ? 'bg-white text-[#1c1917] shadow-sm' : 'text-[#78716c] hover:text-[#1c1917]'}`}>{l}</button>
          ))}
        </div>
      </div>
      {!m || total === 0 ? <p className="text-sm text-[#78716c] py-10 text-center">Chưa có dữ liệu.</p> : (
        <>
          <div className="overflow-x-auto">
            <div className="min-w-[640px]">
              <div className="grid gap-[3px]" style={{ gridTemplateColumns: '78px repeat(24, minmax(0, 1fr))' }}>
                <div />
                {Array.from({ length: 24 }, (_, h) => <div key={h} className="text-[10px] text-[#a8a29e] text-center">{h % 3 === 0 ? h : ''}</div>)}
                {order.map((d) => (
                  <div key={d} className="contents">
                    <div className="text-[11px] text-[#78716c] flex items-center">{DOW[d]}</div>
                    {m[d].map((v, h) => (
                      <div key={h} title={`${DOW[d]}, ${h}h: ${nf(v)} phiên`} className="h-6 rounded-[4px]" style={{ background: v ? `rgba(238,107,55,${(0.1 + 0.9 * (v / max)).toFixed(2)})` : '#f3f1ee' }} />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <p className="text-xs text-[#78716c] mt-3">Đông nhất: <b className="text-[#1c1917]">{DOW[best.d]}, {best.h}h–{best.h + 1}h</b> ({nf(best.v)} phiên). Màu càng đậm càng đông khách.</p>
        </>
      )}
    </div>
  );
}

// ---------- Nhân khẩu học ----------
function DemoBars({ title, data, label }: { title: string; data: Record<string, number>; label?: (k: string) => string }) {
  const rows = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((t, r) => t + r[1], 0);
  return (
    <div>
      <div className="text-[13px] font-semibold text-[#1c1917] mb-2">{title}</div>
      {rows.length === 0 ? <p className="text-xs text-[#a8a29e]">Không có dữ liệu.</p> : (
        <div className="space-y-2.5">
          {rows.map(([k, v]) => (
            <div key={k}>
              <div className="flex justify-between text-sm mb-1"><span className="text-[#1c1917] truncate">{label ? label(k) : k}</span><span className="text-[#44403c]"><b>{nf(v)}</b> <span className="text-xs text-[#78716c]">{total ? Math.round((v / total) * 100) : 0}%</span></span></div>
              <div className="h-1.5 rounded-full bg-[#f3f1ee] overflow-hidden"><div className="h-full rounded-full bg-brand-orange" style={{ width: `${total ? (v / total) * 100 : 0}%` }} /></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
const GENDER_VI: Record<string, string> = { male: 'Nam', female: 'Nữ' };
function DemographicsCard({ demo }: { demo: Demo | null }) {
  const empty = !demo || (Object.keys(demo.age).length + Object.keys(demo.gender).length + Object.keys(demo.interests).length === 0);
  return (
    <div className="bg-white border border-[#eceae6] rounded-2xl p-5">
      <h2 className="font-bold text-[#1c1917]">Nhân khẩu học</h2>
      <p className="text-xs text-[#78716c] mt-0.5 mb-4">{demo ? `Người dùng hoạt động, ${fmtDayFull(demo.range.start)} – ${fmtDayFull(demo.range.end)}` : 'Tuổi, giới tính, sở thích'}</p>
      {empty ? (
        <p className="text-sm text-[#78716c] bg-[#faf9f7] rounded-xl p-4 leading-relaxed">Analytics chưa trả số liệu nhân khẩu học. Nguyên nhân thường gặp: chưa bật <b>Google Signals</b> (Analytics &gt; Quản trị &gt; Cài đặt thu thập dữ liệu), hoặc lượng khách còn ít nên Google ẩn đi để bảo mật.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <DemoBars title="Độ tuổi" data={demo!.age} />
          <DemoBars title="Giới tính" data={demo!.gender} label={(k) => GENDER_VI[k] || k} />
          <DemoBars title="Sở thích" data={demo!.interests} />
        </div>
      )}
    </div>
  );
}

// ---------- Giữ chân người dùng ----------
function RetentionCard({ cohorts }: { cohorts: Cohort[] | null }) {
  return (
    <div className="bg-white border border-[#eceae6] rounded-2xl p-5">
      <h2 className="font-bold text-[#1c1917]">Giữ chân người dùng theo tuần</h2>
      <p className="text-xs text-[#78716c] mt-0.5 mb-4">Trong số người lần đầu vào website ở mỗi tuần, bao nhiêu % quay lại ở các tuần sau</p>
      {!cohorts || cohorts.every((c) => !c.size) ? <p className="text-sm text-[#78716c] py-6 text-center">Chưa có dữ liệu giữ chân.</p> : (
        <div className="overflow-x-auto">
          <table className="text-sm w-full min-w-[640px]">
            <thead>
              <tr className="text-[12px] text-[#78716c]">
                <th className="text-left font-semibold py-1.5 pr-3">Nhóm (tuần bắt đầu)</th>
                <th className="text-right font-semibold py-1.5 pr-3">Số người</th>
                {Array.from({ length: 8 }, (_, w) => <th key={w} className="font-semibold py-1.5 px-1 text-center">Tuần {w}</th>)}
              </tr>
            </thead>
            <tbody>
              {cohorts.map((c) => (
                <tr key={c.label} className="border-t border-[#eceae6]">
                  <td className="py-1.5 pr-3 text-[#1c1917] whitespace-nowrap">{fmtDayFull(c.label)}</td>
                  <td className="py-1.5 pr-3 text-right text-[#44403c]">{nf(c.size)}</td>
                  {Array.from({ length: 8 }, (_, w) => {
                    const v = c.weeks[w];
                    const pct = v === null || v === undefined || !c.size ? null : (v / c.size) * 100;
                    return <td key={w} className="py-1 px-1 text-center"><div className="rounded-md py-1 text-[12px] font-semibold" style={pct === null ? undefined : { background: `rgba(238,107,55,${(0.08 + 0.8 * Math.min(pct, 100) / 100).toFixed(2)})`, color: pct > 55 ? '#fff' : '#1c1917' }}>{pct === null ? '' : `${pct.toFixed(0)}%`}</div></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------- Phễu chuyển đổi ----------
function FunnelCard({ funnel }: { funnel: { p28: FunnelStep[]; p90: FunnelStep[] } | null }) {
  const [p, setP] = useState<'p28' | 'p90'>('p28');
  const steps = funnel ? funnel[p] : [];
  const first = steps[0]?.users || 0;
  const allZero = steps.every((s) => !s.users);
  return (
    <div className="bg-white border border-[#eceae6] rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div><h2 className="font-bold text-[#1c1917]">Phễu chuyển đổi</h2><p className="text-xs text-[#78716c] mt-0.5">Từ lúc vào website tới lúc gửi form đăng ký</p></div>
        <div className="inline-flex p-1 rounded-xl bg-[#ece9e4]">
          {([['p28', '28 ngày'], ['p90', '90 ngày']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setP(k)} className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-all ${p === k ? 'bg-white text-[#1c1917] shadow-sm' : 'text-[#78716c] hover:text-[#1c1917]'}`}>{l}</button>
          ))}
        </div>
      </div>
      {!funnel || steps.length === 0 ? <p className="text-sm text-[#78716c] py-6 text-center">Chưa có dữ liệu phễu.</p> : (
        <div className="space-y-3">
          {steps.map((st, k) => {
            const prev = k ? steps[k - 1].users : st.users;
            return (
              <div key={st.name}>
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="font-medium text-[#1c1917]">{k + 1}. {st.name}</span>
                  <span className="flex items-center gap-3"><b>{nf(st.users)}</b>{k > 0 && <span className="text-xs text-[#78716c]">{prev ? `${((st.users / prev) * 100).toFixed(1)}% so với bước trước` : '—'}</span>}</span>
                </div>
                <div className="h-7 rounded-lg bg-[#f3f1ee] overflow-hidden"><div className="h-full rounded-lg bg-brand-orange/85" style={{ width: `${first ? Math.max((st.users / first) * 100, st.users ? 1.5 : 0) : 0}%` }} /></div>
              </div>
            );
          })}
        </div>
      )}
      {funnel && allZero && <p className="text-xs text-amber-700 bg-amber-100 rounded-xl p-3 mt-4 leading-relaxed">Chưa có người dùng nào ở các bước. Nếu bước “Bắt đầu điền form” và “Gửi form” luôn bằng 0 thì Analytics chưa nhận sự kiện <code>form_start</code> / <code>form_submit</code>; cần cấu hình thêm trong Google Tag Manager.</p>}
      {funnel && !allZero && steps.slice(2).every((x) => !x.users) && <p className="text-xs text-[#78716c] mt-4 leading-relaxed">Hai bước cuối đang bằng 0: Analytics chưa nhận sự kiện <code>form_start</code> / <code>form_submit</code> từ website (cần cấu hình trong Google Tag Manager). Số khách đăng ký thật vẫn đếm đúng ở tab Bài blog (SEO) vì lấy từ database.</p>}
    </div>
  );
}

// ---------- Gợi ý việc cần làm (seoStats/insights + phân tích từ dữ liệu theo ngày) ----------
interface InsightRow { query: string; page: string; impressions: number; clicks: number; ctr: number; position: number; expectedCtr?: number; potential: number }
interface GapRow { query: string; impressions: number; clicks: number; bestPosition: number | null; bestPage: string | null; hasBlog: boolean; potential: number }
interface CannibalRow { query: string; impressions: number; pages: { page: string; impressions: number; clicks: number; position: number }[] }
interface InsightsDoc { generatedAt: number; range: { start: string; end: string }; ctr: InsightRow[]; push: InsightRow[]; gaps: GapRow[]; cannibal: CannibalRow[] }

function sanitizeInsights(raw: any): InsightsDoc {
  const row = (r: any): InsightRow => ({ query: String(r?.query ?? ''), page: String(r?.page ?? ''), impressions: num(r?.impressions), clicks: num(r?.clicks), ctr: num(r?.ctr), position: num(r?.position), expectedCtr: num(r?.expectedCtr), potential: num(r?.potential) });
  return {
    generatedAt: num(raw?.generatedAt) || Date.now(),
    range: { start: String(raw?.range?.start ?? ''), end: String(raw?.range?.end ?? '') },
    ctr: (Array.isArray(raw?.ctr) ? raw.ctr : []).map(row),
    push: (Array.isArray(raw?.push) ? raw.push : []).map(row),
    gaps: (Array.isArray(raw?.gaps) ? raw.gaps : []).map((g: any): GapRow => ({ query: String(g?.query ?? ''), impressions: num(g?.impressions), clicks: num(g?.clicks), bestPosition: typeof g?.bestPosition === 'number' ? g.bestPosition : null, bestPage: g?.bestPage ? String(g.bestPage) : null, hasBlog: !!g?.hasBlog, potential: num(g?.potential) })),
    cannibal: (Array.isArray(raw?.cannibal) ? raw.cannibal : []).map((c: any): CannibalRow => ({ query: String(c?.query ?? ''), impressions: num(c?.impressions), pages: (Array.isArray(c?.pages) ? c.pages : []).map((p: any) => ({ page: String(p?.page ?? ''), impressions: num(p?.impressions), clicks: num(p?.clicks), position: num(p?.position) })) })),
  };
}

function mockInsights(): InsightsDoc {
  return {
    generatedAt: Date.now(), range: { start: '2026-10-12', end: '2026-11-08' },
    ctr: [
      { query: 'massage thể thao là gì', page: '/blog/massage-the-thao-la-gi', impressions: 2400, clicks: 52, ctr: 0.0217, position: 3.1, expectedCtr: 0.1, potential: 187 },
      { query: 'zone 2 là gì', page: '/blog/zone-2-la-gi', impressions: 1800, clicks: 40, ctr: 0.0222, position: 4.2, expectedCtr: 0.07, potential: 86 },
    ],
    push: [
      { query: 'hyrox cho người mới', page: '/blog/bai-tap-hyrox-cho-nguoi-moi', impressions: 3100, clicks: 22, ctr: 0.0071, position: 12.4, potential: 102 },
      { query: 'cadence là gì', page: '/blog/cadence-la-gi', impressions: 900, clicks: 6, ctr: 0.0067, position: 15.2, potential: 30 },
    ],
    gaps: [
      { query: 'phục hồi sau chạy bộ', impressions: 1500, clicks: 4, bestPosition: 22, bestPage: '/', hasBlog: false, potential: 75 },
      { query: 'tập gym bao lâu thì có cơ', impressions: 980, clicks: 0, bestPosition: null, bestPage: null, hasBlog: false, potential: 49 },
    ],
    cannibal: [{ query: 'hyrox là gì', impressions: 4100, pages: [{ page: '/blog/hyrox-la-gi', impressions: 2400, clicks: 120, position: 5.1 }, { page: '/blog/bai-tap-hyrox-cho-nguoi-moi', impressions: 1700, clicks: 31, position: 9.3 }] }],
  };
}

function CopyBtn({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={(e) => { e.stopPropagation(); try { navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1800); } catch { /* bỏ qua */ } }}
      className="px-2.5 py-1 rounded-lg border border-[#eceae6] bg-white text-[12px] font-semibold text-[#44403c] hover:border-brand-orange hover:text-brand-orange transition-colors whitespace-nowrap"
    >
      {done ? 'Đã sao chép ✓' : label}
    </button>
  );
}

function PostLinks({ path, label }: { path: string; label?: string }) {
  return (
    <span className="flex items-center gap-2 flex-wrap">
      <a href={path} target="_blank" rel="noopener noreferrer" className="text-[12px] font-semibold text-brand-orange hover:underline">{label || 'Xem bài'}</a>
      <a href="/cms/blog-manager" className="text-[12px] font-semibold text-[#78716c] hover:text-[#1c1917]">Sửa trong CMS</a>
    </span>
  );
}

function ActionSection({ title, hint, count, children }: { title: string; hint: string; count: number; children: ReactNode }) {
  return (
    <div className="bg-white border border-[#eceae6] rounded-2xl overflow-hidden mb-5">
      <div className="p-5 border-b border-[#eceae6]">
        <div className="flex items-baseline gap-2"><h2 className="font-bold text-[#1c1917]">{title}</h2><span className="text-xs font-semibold text-[#78716c] bg-[#f3f1ee] rounded-full px-2 py-0.5">{count}</span></div>
        <p className="text-xs text-[#78716c] mt-1 leading-relaxed">{hint}</p>
      </div>
      {count === 0 ? <p className="p-6 text-sm text-[#78716c]">Hiện chưa có gì cần xử lý ở mục này. 👍</p> : <ul className="divide-y divide-[#eceae6]">{children}</ul>}
    </div>
  );
}

type Prio = { kind: string; cls: string; title: string; action: string; potential: number; path?: string };

function ActionsTab({ ins, data, titles }: { ins: InsightsDoc | null; data: DailyDoc; titles: Record<string, string> }) {
  const nm = (path: string) => (path.startsWith('/blog/') ? titles[path.slice(6)] || path.slice(6) : pageLabel(path, titles));
  const last = data.dates.length - 1;

  // Bài đang tụt: 28 ngày gần nhất so với 28 ngày liền trước (từ dữ liệu theo ngày)
  const decay = useMemo(() => {
    if (last < 55) return [];
    return Object.entries(data.pages)
      .map(([path, s]) => ({ path, cur: sum(s.c, last - 27, last), prev: sum(s.c, last - 55, last - 28) }))
      .filter((x) => x.prev >= 8 && x.cur <= x.prev * 0.7)
      .map((x) => ({ ...x, lost: x.prev - x.cur, pct: Math.round(((x.cur - x.prev) / x.prev) * 100) }))
      .sort((a, b) => b.lost - a.lost).slice(0, 15);
  }, [data, last]);

  // Bài đã đăng nhưng chưa có lượt hiển thị nào trong 28 ngày
  const unseen = useMemo(() => {
    if (last < 27) return [];
    const seen = new Set(Object.entries(data.pages).filter(([, s]) => sum(s.i, last - 27, last) > 0).map(([p]) => p.slice(6)));
    return Object.keys(titles).filter((slug) => !seen.has(slug)).slice(0, 20);
  }, [data, titles, last]);

  const prio = useMemo(() => {
    const list: Prio[] = [];
    (ins?.ctr || []).forEach((r) => list.push({ kind: 'Viết lại title', cls: 'bg-orange-100 text-orange-700', title: nm(r.page), action: `Bài đang hạng ${r.position.toFixed(1)} cho “${r.query}” nhưng chỉ ${(r.ctr * 100).toFixed(1)}% người bấm. Viết lại title và description cho hút hơn.`, potential: r.potential, path: r.page }));
    (ins?.push || []).forEach((r) => list.push({ kind: 'Đẩy lên trang 1', cls: 'bg-blue-100 text-blue-700', title: nm(r.page), action: `Đang hạng ${r.position.toFixed(1)} cho “${r.query}” (${nf(r.impressions)} lượt hiển thị). Bổ sung nội dung và liên kết nội bộ để lên top 10.`, potential: r.potential, path: r.page }));
    (ins?.gaps || []).forEach((g) => list.push({ kind: 'Viết bài mới', cls: 'bg-green-100 text-green-700', title: g.query, action: `${nf(g.impressions)} lượt hiển thị trong 28 ngày nhưng chưa có bài blog nào xếp hạng tốt. Viết một bài riêng về chủ đề này.`, potential: g.potential }));
    decay.forEach((d) => list.push({ kind: 'Cập nhật lại bài', cls: 'bg-red-50 text-red-600', title: nm(d.path), action: `Lượt nhấp giảm ${Math.abs(d.pct)}% (từ ${nf(d.prev)} xuống ${nf(d.cur)}). Kiểm tra lại nội dung, cập nhật số liệu mới.`, potential: d.lost, path: d.path }));
    return list.sort((a, b) => b.potential - a.potential).slice(0, 6);
  }, [ins, decay, titles]);

  const totalPotential = (ins ? ins.ctr.reduce((t, r) => t + r.potential, 0) + ins.push.reduce((t, r) => t + r.potential, 0) + ins.gaps.reduce((t, g) => t + g.potential, 0) : 0) + decay.reduce((t, d) => t + d.lost, 0);
  const jobs = (ins ? ins.ctr.length + ins.push.length + ins.gaps.length + ins.cannibal.length : 0) + decay.length + unseen.length;

  if (!ins) {
    return (
      <div className="bg-white border border-[#eceae6] rounded-2xl p-10 text-center">
        <Sparkles className="w-8 h-8 text-brand-orange mx-auto mb-3" />
        <h2 className="text-lg font-bold text-[#1c1917] mb-2">Chưa có gợi ý</h2>
        <p className="text-sm text-[#78716c] max-w-md mx-auto leading-relaxed">Bấm <b>Cập nhật ngay</b> để hệ thống phân tích từ khóa của website từ Google Search Console và đưa ra việc nên làm (khoảng 1–2 phút).</p>
      </div>
    );
  }
  return (
    <>
      <div className="bg-[#17120f] text-white rounded-2xl p-6 mb-5">
        <div className="text-sm text-[#cfc7bf]">Phân tích {fmtDayFull(ins.range.start)} – {fmtDayFull(ins.range.end)}</div>
        <div className="mt-2 flex flex-wrap items-end gap-x-8 gap-y-2">
          <div><div className="text-4xl font-bold tracking-tight">{jobs}</div><div className="text-sm text-[#cfc7bf]">việc đáng làm</div></div>
          <div><div className="text-4xl font-bold tracking-tight text-brand-orange">+{nf(totalPotential)}</div><div className="text-sm text-[#cfc7bf]">lượt nhấp / tháng nếu làm hết (ước tính)</div></div>
        </div>
        <p className="text-xs text-[#9a8f86] mt-3 leading-relaxed">Con số tiềm năng là ước tính dựa trên mức CTR thông thường theo vị trí tìm kiếm, không phải cam kết. Làm các việc đầu bảng trước vì chúng có tiềm năng cao nhất.</p>
      </div>

      <div className="bg-white border border-[#eceae6] rounded-2xl p-5 mb-5">
        <h2 className="font-bold text-[#1c1917] mb-3">Việc nên làm trước</h2>
        {prio.length === 0 ? <p className="text-sm text-[#78716c]">Chưa có gợi ý nổi bật.</p> : (
          <ol className="space-y-3">
            {prio.map((x, k) => (
              <li key={k} className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-[#17120f] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">{k + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${x.cls}`}>{x.kind}</span><span className="font-semibold text-[#1c1917] line-clamp-1">{x.title}</span></div>
                  <p className="text-sm text-[#57534e] mt-0.5 leading-snug">{x.action}</p>
                </div>
                <div className="text-right shrink-0"><div className="font-bold text-green-700">+{nf(x.potential)}</div><div className="text-[11px] text-[#78716c]">lượt nhấp/tháng</div></div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <ActionSection title="Title và description chưa hút người bấm" hint="Bài đã lên top 10 nhưng ít người bấm so với mức bình thường ở vị trí đó. Viết lại tiêu đề, mô tả và thêm lý do để bấm (con số, lợi ích, năm cập nhật) là cách nhanh nhất để có thêm khách, không cần đổi nội dung bài." count={ins.ctr.length}>
        {ins.ctr.map((r) => (
          <li key={r.query + r.page} className="p-4 flex flex-wrap items-start gap-x-6 gap-y-2">
            <div className="min-w-0 flex-1 basis-72">
              <div className="font-semibold text-[#1c1917] line-clamp-1">{nm(r.page)}</div>
              <div className="text-sm text-[#57534e] mt-0.5">Từ khóa: <b>“{r.query}”</b></div>
              <div className="mt-1.5 flex flex-wrap items-center gap-3"><PostLinks path={r.page} /><CopyBtn label="Sao chép lệnh nhờ AI" text={`Viết lại title (≤60 ký tự) và meta description (≤160 ký tự) cho bài "${nm(r.page)}" (${r.page}), nhắm từ khóa "${r.query}". Bài đang hạng ${r.position.toFixed(1)} nhưng CTR chỉ ${(r.ctr * 100).toFixed(1)}%. Đưa 3 phương án, có con số hoặc lợi ích rõ ràng.`} /></div>
            </div>
            <div className="flex items-center gap-5 text-sm">
              <div className="text-right"><div className="font-semibold text-[#1c1917]">{r.position.toFixed(1)}</div><div className="text-[11px] text-[#78716c]">vị trí</div></div>
              <div className="text-right"><div className="font-semibold text-[#1c1917]">{(r.ctr * 100).toFixed(1)}%</div><div className="text-[11px] text-[#78716c]">CTR (bình thường {((r.expectedCtr || 0) * 100).toFixed(0)}%)</div></div>
              <div className="text-right"><div className="font-semibold text-[#1c1917]">{nf(r.impressions)}</div><div className="text-[11px] text-[#78716c]">hiển thị</div></div>
              <div className="text-right"><div className="font-bold text-green-700">+{nf(r.potential)}</div><div className="text-[11px] text-[#78716c]">lượt nhấp/tháng</div></div>
            </div>
          </li>
        ))}
      </ActionSection>

      <ActionSection title="Gần lên trang 1" hint="Bài đang đứng hạng 11–25: nhiều người thấy nhưng ít người bấm vì ở trang 2. Bổ sung nội dung còn thiếu cho từ khóa đó, thêm liên kết nội bộ từ các bài khác trỏ về, cập nhật năm mới." count={ins.push.length}>
        {ins.push.map((r) => (
          <li key={r.query + r.page} className="p-4 flex flex-wrap items-start gap-x-6 gap-y-2">
            <div className="min-w-0 flex-1 basis-72">
              <div className="font-semibold text-[#1c1917] line-clamp-1">{nm(r.page)}</div>
              <div className="text-sm text-[#57534e] mt-0.5">Từ khóa: <b>“{r.query}”</b></div>
              <div className="mt-1.5 flex flex-wrap items-center gap-3"><PostLinks path={r.page} /><CopyBtn label="Sao chép lệnh nhờ AI" text={`Rà soát bài "${nm(r.page)}" (${r.page}) để lên top 10 cho từ khóa "${r.query}" (đang hạng ${r.position.toFixed(1)}). Liệt kê nội dung còn thiếu so với các bài đang top, gợi ý thêm mục H2, câu hỏi FAQ và 3 liên kết nội bộ nên thêm.`} /></div>
            </div>
            <div className="flex items-center gap-5 text-sm">
              <div className="text-right"><div className="font-semibold text-[#1c1917]">{r.position.toFixed(1)}</div><div className="text-[11px] text-[#78716c]">vị trí</div></div>
              <div className="text-right"><div className="font-semibold text-[#1c1917]">{nf(r.impressions)}</div><div className="text-[11px] text-[#78716c]">hiển thị</div></div>
              <div className="text-right"><div className="font-bold text-green-700">+{nf(r.potential)}</div><div className="text-[11px] text-[#78716c]">lượt nhấp/tháng</div></div>
            </div>
          </li>
        ))}
      </ActionSection>

      <ActionSection title="Chủ đề khách tìm nhưng website chưa có bài" hint="Từ khóa có nhiều lượt hiển thị mà không có bài blog nào xếp hạng tốt (hoặc chỉ trang khác như trang chủ xuất hiện). Mỗi dòng là một ý tưởng bài mới. Bấm “Sao chép lệnh viết bài” rồi dán cho agent viết bài (skill viet-bai-seo)." count={ins.gaps.length}>
        {ins.gaps.map((g) => (
          <li key={g.query} className="p-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <div className="min-w-0 flex-1 basis-72">
              <div className="font-semibold text-[#1c1917]">“{g.query}”</div>
              <div className="text-xs text-[#78716c] mt-0.5">{g.bestPage ? `Hiện chỉ có ${nm(g.bestPage)} xuất hiện ở hạng ${g.bestPosition?.toFixed(0)}` : 'Chưa có trang nào của website xuất hiện'}</div>
              <div className="mt-1.5"><CopyBtn label="Sao chép lệnh viết bài" text={`Viết bài blog SEO cho Active Fox với từ khóa chính "${g.query}". Dùng skill viet-bai-seo, kiểm tra không trùng chủ đề các bài hiện có, thêm liên kết nội bộ tới trang dịch vụ liên quan.`} /></div>
            </div>
            <div className="flex items-center gap-5 text-sm">
              <div className="text-right"><div className="font-semibold text-[#1c1917]">{nf(g.impressions)}</div><div className="text-[11px] text-[#78716c]">hiển thị / 28 ngày</div></div>
              <div className="text-right"><div className="font-bold text-green-700">+{nf(g.potential)}</div><div className="text-[11px] text-[#78716c]">lượt nhấp/tháng</div></div>
            </div>
          </li>
        ))}
      </ActionSection>

      <ActionSection title="Bài đang tụt lượt nhấp" hint="So 28 ngày gần nhất với 28 ngày liền trước. Bài tụt trên 30% thường do nội dung cũ, đối thủ viết bài mới hơn, hoặc từ khóa bị bài khác của chính website lấn. Mở bài, cập nhật số liệu, bổ sung phần còn thiếu." count={decay.length}>
        {decay.map((d) => (
          <li key={d.path} className="p-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <div className="min-w-0 flex-1 basis-72"><div className="font-semibold text-[#1c1917] line-clamp-1">{nm(d.path)}</div><div className="mt-1"><PostLinks path={d.path} /></div></div>
            <div className="flex items-center gap-5 text-sm">
              <div className="text-right"><div className="font-semibold text-[#1c1917]">{nf(d.prev)} → {nf(d.cur)}</div><div className="text-[11px] text-[#78716c]">lượt nhấp</div></div>
              <div className="text-right"><div className="font-bold text-red-600">{d.pct}%</div><div className="text-[11px] text-[#78716c]">so với kỳ trước</div></div>
            </div>
          </li>
        ))}
      </ActionSection>

      <ActionSection title="Hai bài tranh nhau một từ khóa" hint="Cả hai bài cùng xuất hiện cho một từ khóa nên chia nhau lượt hiển thị và đều không lên cao. Cách xử lý: giữ bài mạnh hơn làm bài chính, bài còn lại đổi sang góc nhìn khác hoặc gộp vào bài chính." count={ins.cannibal.length}>
        {ins.cannibal.map((c) => (
          <li key={c.query} className="p-4">
            <div className="font-semibold text-[#1c1917]">“{c.query}” <span className="text-xs font-normal text-[#78716c]">· {nf(c.impressions)} hiển thị</span></div>
            <div className="mt-2 space-y-1.5">
              {c.pages.map((p) => (
                <div key={p.page} className="flex flex-wrap items-center justify-between gap-2 text-sm bg-[#faf9f7] rounded-lg px-3 py-2">
                  <span className="text-[#1c1917] line-clamp-1">{nm(p.page)}</span>
                  <span className="flex items-center gap-4 text-[#57534e]"><span>hạng {p.position.toFixed(1)}</span><span>{nf(p.impressions)} hiển thị</span><span>{nf(p.clicks)} nhấp</span><PostLinks path={p.page} label="Xem" /></span>
                </div>
              ))}
            </div>
          </li>
        ))}
      </ActionSection>

      <ActionSection title="Bài chưa có lượt hiển thị nào" hint="Bài đã đăng nhưng trong 28 ngày chưa lần nào xuất hiện trên Google. Có thể bài chưa được lập chỉ mục, hoặc chưa có liên kết nội bộ trỏ tới. Kiểm tra trong Search Console (Kiểm tra URL), thêm liên kết từ trang chủ hoặc bài liên quan." count={unseen.length}>
        {unseen.map((slug) => (
          <li key={slug} className="p-4 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0"><div className="font-semibold text-[#1c1917] line-clamp-1">{titles[slug]}</div><div className="text-xs text-[#78716c] font-mono">/blog/{slug}</div></div>
            <PostLinks path={`/blog/${slug}`} />
          </li>
        ))}
      </ActionSection>
    </>
  );
}

function AudienceTabs({ tab, aud, scopeKey, range, dates, showCmp, titles }: {
  tab: TabKey; aud: AudienceDoc; scopeKey: 'blog' | 'site'; range: { a: number; b: number; pa: number; pb: number; prevOk: boolean } | null; dates: string[]; showCmp: boolean; titles: Record<string, string>;
}) {
  const scope = aud.scopes[scopeKey];
  const ar = useMemo(() => (range ? mapRange(range, dates, aud.dates) : null), [range, dates, aud.dates]);
  if (!ar) return null;
  const card = (props: { title: string; subtitle?: string; k: Exclude<keyof Scope, 'pages' | 'heat'>; label?: (n: string) => string; donut?: boolean; unit?: string }) => (
    <BreakdownCard title={props.title} subtitle={props.subtitle} series={scope[props.k]} r={ar} showCmp={showCmp} label={props.label} donut={props.donut} unit={props.unit} />
  );
  if (tab === 'ga') return <GaOverview scope={scope} ar={ar} showCmp={showCmp} dates={aud.dates} />;
  if (tab === 'pages') return <PagesTab aud={aud} ar={ar} showCmp={showCmp} titles={titles} />;
  if (tab === 'source')
    return <div className="grid grid-cols-1 gap-5">{card({ title: 'Nguồn / phương tiện', subtitle: 'Khách đến từ đâu (nguồn / medium), theo số phiên', k: 'source' })}</div>;
  if (tab === 'device')
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="lg:col-span-2">{card({ title: 'Loại thiết bị', subtitle: 'Điện thoại, máy tính, máy tính bảng', k: 'device', donut: true, label: (n) => DEVICE_VI[n] || n })}</div>
        {card({ title: 'Hệ điều hành', k: 'os', donut: true })}
        {card({ title: 'Trình duyệt', k: 'browser', donut: true })}
      </div>
    );
  if (tab === 'geo')
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {card({ title: 'Quốc gia', k: 'country', label: (n) => COUNTRY_VI[n] || n })}
        {card({ title: 'Thành phố', k: 'city', subtitle: 'Theo vị trí địa lý của khách (Google Analytics)' })}
      </div>
    );
  if (tab === 'users')
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {card({ title: 'Người dùng mới và quay lại', k: 'newret', donut: true, label: (n) => NEWRET_VI[n] || n })}
        {card({ title: 'Ngôn ngữ trình duyệt', k: 'language', label: (n) => LANG_VI[n.toLowerCase()] || n })}
        <div className="lg:col-span-2"><HeatmapCard heat={scope.heat} /></div>
        <div className="lg:col-span-2"><DemographicsCard demo={aud.demo} /></div>
        <div className="lg:col-span-2"><RetentionCard cohorts={aud.retention} /></div>
      </div>
    );
  if (tab === 'landing')
    return scopeKey === 'blog' ? (
      <div className="bg-white border border-[#eceae6] rounded-2xl p-8 text-center text-sm text-[#78716c]">Bảng trang đích tính cho cả website. Bấm <b>Toàn website</b> ở góc trên bên phải để xem.</div>
    ) : (
      <div className="grid grid-cols-1 gap-5">{card({ title: 'Trang đích', subtitle: 'Trang đầu tiên khách chạm vào, theo số phiên', k: 'landing' })}</div>
    );
  return (
    <div className="grid grid-cols-1 gap-5">
      {card({ title: 'Sự kiện', subtitle: 'Số lần xảy ra của từng sự kiện (Google Analytics)', k: 'events', unit: 'sự kiện', label: (n) => EVENT_VI[n] || n })}
      {card({ title: 'Sự kiện chính (chuyển đổi)', subtitle: 'Các sự kiện đã đánh dấu là chuyển đổi trong Analytics', k: 'keyEvents', unit: 'lần', label: (n) => EVENT_VI[n] || n })}
      <FunnelCard funnel={aud.funnel} />
    </div>
  );
}

function TrendChip({ cur, prev }: { cur: number; prev: number }) {
  let t: { text: string; cls: string };
  if (!cur && !prev) t = { text: 'Chưa có dữ liệu', cls: 'bg-neutral-100 text-[#a8a29e]' };
  else if (!prev) t = { text: 'Mới có traffic', cls: 'bg-blue-100 text-blue-700' };
  else {
    const d = (cur - prev) / prev;
    t = d >= 0.15 ? { text: 'Đang lên', cls: 'bg-green-100 text-green-700' } : d <= -0.15 ? { text: 'Đang xuống', cls: 'bg-red-50 text-red-600' } : { text: 'Ổn định', cls: 'bg-neutral-100 text-[#78716c]' };
  }
  return <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap ${t.cls}`}>{t.text}</span>;
}

function RowFragment({ head, body, isOpen, onToggle }: { head: ReactNode; body: ReactNode; isOpen: boolean; onToggle: () => void }) {
  return (
    <>
      <tr onClick={onToggle} className="border-t border-[#eceae6] hover:bg-[#faf9f7] cursor-pointer">{head}</tr>
      {isOpen && <tr className="bg-[#faf9f7]"><td colSpan={10} className="px-5 pb-5 pt-2">{body}</td></tr>}
    </>
  );
}

export default function CMSSeoDashboard() {
  return (
    <SeoBoundary>
      <Inner />
    </SeoBoundary>
  );
}
