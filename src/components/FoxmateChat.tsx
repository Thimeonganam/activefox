import { lazy, Suspense, useState } from "react";

// FoxMate trên website: nút chat nổi, bấm mới tải khung chat (không làm chậm trang / không ảnh hưởng SEO).
// Mặc định TẮT: chỉ hiện khi build có VITE_FOXMATE_WEBCHAT=on (xem docs/foxmate-web-chat.md), nên deploy thường không bật nhầm
// cho khách thật. Hàm phía sau (functions/webchat.js) còn có công tắc WEBCHAT_ENABLED riêng.
const Panel = lazy(() => import("./FoxmateChatPanel"));

export const FOXMATE_WEBCHAT_ON = import.meta.env.VITE_FOXMATE_WEBCHAT === "on";
export const MASCOT_SRC = "/foxmate-mascot.svg";

export default function FoxmateChat() {
  const [open, setOpen] = useState(false);
  // Đã mở một lần thì giữ khung chat trong cây (ẩn đi) để không mất hội thoại khi khách đóng/mở lại.
  const [mounted, setMounted] = useState(false);
  if (!FOXMATE_WEBCHAT_ON) return null;

  return (
    <>
      {mounted && (
        <Suspense fallback={null}>
          <Panel open={open} onClose={() => setOpen(false)} />
        </Suspense>
      )}
      {!open && (
        <button
          type="button"
          onClick={() => { setMounted(true); setOpen(true); }}
          aria-label="Chat với FoxMate"
          className="fixed bottom-[4.75rem] right-4 md:bottom-24 md:right-6 z-[119] flex items-center gap-2 rounded-full bg-white border border-neutral-200 pl-1.5 pr-4 py-1.5 shadow-[0_8px_28px_rgba(0,0,0,0.25)] hover:border-brand-orange hover:scale-[1.03] transition-all"
        >
          <img src={MASCOT_SRC} alt="" width={36} height={36} className="w-9 h-9 rounded-full object-cover bg-[#FFF1E6] ring-1 ring-neutral-200" draggable={false} />
          <span className="text-sm font-bold text-neutral-900 tracking-tight">Chat với FoxMate</span>
          <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" aria-hidden="true" />
        </button>
      )}
    </>
  );
}
