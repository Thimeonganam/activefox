import { useState } from 'react';
import { ShieldCheck, ShieldAlert } from 'lucide-react';

// Cổng duyệt cho bài do AI soạn: bài nhập từ AI luôn vào CMS ở dạng nháp và KHÔNG thể xuất bản
// cho tới khi một người xác nhận đã đọc, đối chiếu số liệu/ảnh và ghi tên mình. Tên người duyệt
// hiện công khai dưới bài ("Duyệt nội dung: ...").
//
// Lưu trong mediaUrl2 (JSON, giới hạn 2000 ký tự) ở khóa `rv`:
//   chờ duyệt:  { n: ["điểm cần kiểm tra", ...] }
//   đã duyệt:   { by: "Tên", role: "Chức danh", at: "dd/mm/yyyy" }   (bỏ n cho gọn)

export interface ReviewState {
  n?: string[];
  by?: string;
  role?: string;
  at?: string;
}

export const isReviewPending = (r: ReviewState | null | undefined) => !!r && !r.by;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function sanitizeReview(raw: unknown): ReviewState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const by = str(r.by, 60);
  if (by) return { by, role: str(r.role, 60) || undefined, at: str(r.at, 20) || undefined };
  const n = Array.isArray(r.n) ? r.n.map((x) => str(x, 110)).filter(Boolean).slice(0, 8) : [];
  return { n };
}

/** Gọn lại để vừa giới hạn mediaUrl2: bỏ bớt ghi chú nếu cần. */
export function reviewForStorage(r: ReviewState | null | undefined, budget: number): ReviewState | undefined {
  if (!r) return undefined;
  if (r.by) return { by: r.by, ...(r.role ? { role: r.role } : {}), ...(r.at ? { at: r.at } : {}) };
  let n = (r.n || []).slice();
  while (n.length > 0 && JSON.stringify({ n }).length > budget) n = n.slice(0, -1);
  return { n };
}

const FIXED_ITEMS = [
  'Tôi đã đọc toàn bộ bài từ đầu đến cuối',
  'Số liệu, nguồn và khẳng định về sức khỏe đã đối chiếu với tài liệu gốc',
  'Ảnh phù hợp nội dung; người xuất hiện trong ảnh đã đồng ý cho đăng',
  'Không có giá, ưu đãi hay lịch sai hoặc lỗi thời',
];

interface Props {
  review: ReviewState;
  onConfirm: (by: string, role: string) => void;
  onReopen: () => void;
}

export function ReviewGate({ review, onConfirm, onReopen }: Props) {
  const autoNotes = review.n || [];
  const total = autoNotes.length + FIXED_ITEMS.length;
  const [checked, setChecked] = useState<boolean[]>(() => Array(total).fill(false));
  const [by, setBy] = useState('');
  const [role, setRole] = useState('');

  if (review.by) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-green-200 bg-green-50 px-5 py-3 text-sm text-green-800">
        <ShieldCheck className="w-5 h-5 shrink-0" />
        <span className="flex-1 min-w-0">
          Nội dung đã được duyệt bởi <b>{review.by}</b>
          {review.role ? ` (${review.role})` : ''}
          {review.at ? ` · ${review.at}` : ''}. Tên người duyệt hiển thị dưới tiêu đề bài.
        </span>
        <button type="button" onClick={onReopen} className="text-xs font-semibold underline underline-offset-2 hover:text-green-950">
          Hủy xác nhận
        </button>
      </div>
    );
  }

  const items = [...autoNotes.map((t) => ({ t, auto: true })), ...FIXED_ITEMS.map((t) => ({ t, auto: false }))];
  const allChecked = checked.length === total && checked.every(Boolean);
  const canConfirm = allChecked && by.trim().length >= 2 && role.trim().length >= 2;

  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 md:p-6 space-y-4">
      <div className="flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold text-amber-900 text-sm">Bài do AI soạn: cần người duyệt trước khi xuất bản</p>
          <p className="text-xs text-amber-800 mt-1 leading-relaxed">
            Bài đang ở dạng nháp và chưa thể xuất bản. Đọc kỹ bài, tick từng mục dưới đây, ghi họ tên và chức danh người duyệt (khách sẽ thấy dưới tiêu đề bài) rồi bấm xác nhận.
          </p>
        </div>
      </div>

      {autoNotes.length > 0 && <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">Hệ thống đã đánh dấu cần xem kỹ</p>}
      <ul className="space-y-2">
        {items.map((it, i) => (
          <li key={i}>
            {i === autoNotes.length && autoNotes.length > 0 && (
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800 mt-3 mb-2">Xác nhận chung</p>
            )}
            <label className="flex items-start gap-2.5 text-[13px] text-amber-950 cursor-pointer leading-snug">
              <input
                type="checkbox"
                checked={!!checked[i]}
                onChange={(e) => setChecked((c) => c.map((v, j) => (j === i ? e.target.checked : v)))}
                className="mt-0.5 w-4 h-4 shrink-0 accent-[#ee6b37]"
              />
              <span className={it.auto ? 'font-medium' : ''}>{it.t}</span>
            </label>
          </li>
        ))}
      </ul>

      <div className="grid sm:grid-cols-2 gap-3 pt-1">
        <input
          value={by}
          onChange={(e) => setBy(e.target.value)}
          placeholder="Họ tên người duyệt (bắt buộc)"
          maxLength={60}
          className="bg-white border border-amber-200 rounded-xl px-4 py-2.5 text-sm text-[#1c1917] focus:outline-none focus:border-brand-orange"
        />
        <input
          value={role}
          onChange={(e) => setRole(e.target.value)}
          placeholder="Chức danh (bắt buộc, vd: HLV trưởng Active Fox)"
          maxLength={60}
          className="bg-white border border-amber-200 rounded-xl px-4 py-2.5 text-sm text-[#1c1917] focus:outline-none focus:border-brand-orange"
        />
      </div>

      <button
        type="button"
        disabled={!canConfirm}
        onClick={() => onConfirm(by.trim(), role.trim())}
        className="bg-brand-orange text-white text-xs font-semibold px-5 py-2.5 rounded-xl disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#17120f] transition-colors"
      >
        Xác nhận đã duyệt
      </button>
    </div>
  );
}
