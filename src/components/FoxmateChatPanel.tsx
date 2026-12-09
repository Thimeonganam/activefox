import { useEffect, useRef, useState } from "react";
import { Phone, Send, X } from "lucide-react";
import { getStoredUtm } from "../lib/utmTracking";
import { CONSENT_POLICY_VERSION, PRIVACY_POLICY_PATH } from "./ConsentFields";

// Khung chat FoxMate cho khách trên website. Gọi hàm cổng foxmateWebChat (không gọi thẳng FoxMate).
// - Phải tick đồng ý xử lý dữ liệu cá nhân (Luật 91/2025) trước khi gửi tin đầu tiên; server kiểm lại.
// - Bot không tự đặt lịch hay báo thứ không có trong tài liệu; việc cần người thì mời gọi hotline / Zalo.

const ENDPOINT = import.meta.env.VITE_FOXMATE_WEBCHAT_URL
  || "https://asia-southeast1-project-fd90e58a-0f88-4e35-885.cloudfunctions.net/foxmateWebChat";
const MASCOT_SRC = "/foxmate-mascot.svg";
const HOTLINE = "0377823856";
const HOTLINE_LABEL = "0377 823 856";
const ZALO_URL = "https://zalo.me/0377823856";
const MAX_LEN = 500;
const SESSION_KEY = "fm_webchat_session";
const CONSENT_KEY = "fm_webchat_consent";

const SUGGESTIONS = [
  "Tập thử ở Active Fox giá bao nhiêu?",
  "Các lớp Group Training gồm những gì?",
  "Massage thể thao giá thế nào?",
  "Active Fox có những cơ sở nào?",
];

type Msg = { role: "user" | "bot"; text: string };
type Notice = "limit" | "busy" | null;

function newSessionId(): string {
  try {
    const hit = sessionStorage.getItem(SESSION_KEY);
    if (hit) return hit;
  } catch { /* trình duyệt chặn storage: dùng phiên tạm */ }
  const id = (typeof crypto !== "undefined" && "randomUUID" in crypto)
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`;
  try { sessionStorage.setItem(SESSION_KEY, id); } catch { /* bỏ qua */ }
  return id;
}

function hadConsent(): boolean {
  try { return sessionStorage.getItem(CONSENT_KEY) === CONSENT_POLICY_VERSION; } catch { return false; }
}

/** **đậm** và xuống dòng; không dùng innerHTML nên nội dung từ bot không thể chèn mã. */
function RichText({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => (
        <span key={i} className="block min-h-[1.25em]">
          {line.split(/\*\*(.+?)\*\*/g).map((part, j) => (j % 2 === 1 ? <strong key={j} className="font-semibold">{part}</strong> : part))}
        </span>
      ))}
    </>
  );
}

function ContactCard({ title }: { title: string }) {
  return (
    <div className="mt-2 rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-neutral-800">
      <p className="font-medium">{title}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <a href={`tel:${HOTLINE}`} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-orange px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-red">
          <Phone className="w-3.5 h-3.5" /> Gọi {HOTLINE_LABEL}
        </a>
        <a href={ZALO_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-700 hover:bg-neutral-100">
          Nhắn Zalo
        </a>
      </div>
    </div>
  );
}

export default function FoxmateChatPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [consent, setConsent] = useState(hadConsent);
  const [tick, setTick] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [handoff, setHandoff] = useState(false);
  const [leadSaved, setLeadSaved] = useState(false);
  const sessionRef = useRef<string>("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, loading, notice, handoff, open]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onEsc);
    const t = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => { window.removeEventListener("keydown", onEsc); window.clearTimeout(t); };
  }, [open, onClose]);

  const acceptConsent = () => {
    try { sessionStorage.setItem(CONSENT_KEY, CONSENT_POLICY_VERSION); } catch { /* bỏ qua */ }
    setConsent(true);
  };

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim().slice(0, MAX_LEN);
    if (!text || loading || !consent) return;
    if (!sessionRef.current) sessionRef.current = newSessionId();
    setInput("");
    setNotice(null);
    setMessages((m) => [...m, { role: "user", text }]);
    setLoading(true);
    try {
      const utm = getStoredUtm();
      const resp = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sessionRef.current,
          message: text,
          consent: { data: true, version: CONSENT_POLICY_VERSION },
          page: window.location.href,
          utm: { source: utm.source, medium: utm.medium, campaign: utm.campaign, term: utm.term, content: utm.content },
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.status === 429) { setNotice("limit"); return; }
      if (!resp.ok) { setNotice("busy"); return; }
      setMessages((m) => [...m, { role: "bot", text: String(data.reply || "Dạ anh/chị nhắn lại giúp em với ạ.") }]);
      if (data.handoff) setHandoff(true);
      if (data.leadSaved) setLeadSaved(true);
    } catch {
      setNotice("busy");
    } finally {
      setLoading(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
  };

  return (
    <div
      role="dialog"
      aria-label="Chat với FoxMate"
      aria-hidden={!open}
      className={`${open ? "flex" : "hidden"} fixed z-[121] inset-x-3 bottom-3 h-[min(34rem,calc(100dvh-1.5rem))] md:inset-x-auto md:right-6 md:bottom-6 md:w-[380px] md:h-[min(36rem,calc(100dvh-3rem))] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white text-neutral-900 shadow-[0_20px_60px_rgba(0,0,0,0.3)]`}
    >
      <header className="flex shrink-0 items-center gap-3 border-b border-neutral-200 bg-[#FFF8F3] px-4 py-3">
        <img src={MASCOT_SRC} alt="" width={36} height={36} className="w-9 h-9 rounded-full object-cover bg-[#FFF1E6] ring-1 ring-neutral-200" draggable={false} />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="text-sm font-bold tracking-tight">FoxMate</div>
          <div className="text-xs text-neutral-500">Trợ lý AI của Active Fox</div>
        </div>
        <button type="button" onClick={onClose} aria-label="Đóng khung chat" className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-200/70 hover:text-neutral-900">
          <X className="w-4 h-4" />
        </button>
      </header>

      {!consent ? (
        <div className="flex flex-1 flex-col justify-center gap-4 overflow-y-auto px-5 py-6">
          <h2 className="text-lg font-bold">Chào bạn, mình là FoxMate 👋</h2>
          <p className="text-sm leading-relaxed text-neutral-600">
            Mình trả lời về lớp tập, dịch vụ trị liệu, giá và cơ sở của Active Fox. Mình là trợ lý AI nên có thể chưa chính xác, việc cần chốt (đặt lịch, thanh toán) sẽ do nhân viên làm.
          </p>
          <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-neutral-600">
            <input type="checkbox" checked={tick} onChange={(e) => setTick(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand-orange" />
            <span>
              Tôi đã đọc và đồng ý với{" "}
              <a href={PRIVACY_POLICY_PATH} target="_blank" rel="noopener noreferrer" className="text-[#C2410C] underline underline-offset-2">Chính sách bảo vệ dữ liệu cá nhân</a>
              {" "}của Active Fox, gồm việc nội dung chat được xử lý bằng trợ lý AI và lưu lại để tư vấn. Nếu tôi để lại họ tên, số điện thoại, Active Fox được dùng để liên hệ tư vấn.
            </span>
          </label>
          <button
            type="button"
            disabled={!tick}
            onClick={acceptConsent}
            className="rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-red disabled:cursor-not-allowed disabled:opacity-40"
          >
            Bắt đầu chat
          </button>
        </div>
      ) : (
        <>
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-[#FAF7F4] px-4 py-4" aria-live="polite">
            {messages.length === 0 && (
              <div className="space-y-3">
                <div className="max-w-[88%] rounded-2xl rounded-tl-sm border border-neutral-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-neutral-800 shadow-sm">
                  Chào bạn! Mình là FoxMate. Mình giúp gì được cho bạn về Active Fox ạ?
                </div>
                <div className="flex flex-col gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => void send(s)} className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-left text-xs text-neutral-700 transition-colors hover:border-brand-orange hover:bg-orange-50">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div className={m.role === "user"
                  ? "max-w-[85%] rounded-2xl rounded-br-sm bg-brand-orange px-3.5 py-2.5 text-sm font-medium leading-relaxed text-white"
                  : "max-w-[88%] rounded-2xl rounded-tl-sm border border-neutral-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-neutral-800 shadow-sm"}>
                  <RichText text={m.text} />
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start" aria-label="FoxMate đang trả lời">
                <div className="flex gap-1.5 rounded-2xl rounded-tl-sm border border-neutral-200 bg-white px-3.5 py-3.5">
                  {[0, 150, 300].map((d) => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-400" style={{ animationDelay: `${d}ms` }} />)}
                </div>
              </div>
            )}
            {leadSaved && <p className="text-center text-xs font-medium text-green-700">Đã ghi nhận thông tin của bạn, nhân viên sẽ liên hệ sớm.</p>}
            {handoff && <ContactCard title="Để nhân viên tư vấn trực tiếp, bạn liên hệ:" />}
            {notice === "limit" && <ContactCard title="Hôm nay mình đã trả lời khá nhiều. Bạn liên hệ nhân viên để được hỗ trợ ngay nhé:" />}
            {notice === "busy" && <ContactCard title="Mình đang bận một chút, chưa trả lời được. Bạn liên hệ nhân viên giúp mình nhé:" />}
          </div>

          <div className="shrink-0 border-t border-neutral-200 bg-white p-3">
            <div className="flex items-end gap-2 rounded-xl border border-neutral-300 bg-white p-1.5 pl-3 focus-within:border-brand-orange focus-within:ring-2 focus-within:ring-brand-orange/20">
              <textarea
                ref={inputRef}
                rows={1}
                maxLength={MAX_LEN}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Nhập câu hỏi của bạn…"
                aria-label="Nhập câu hỏi"
                className="max-h-24 flex-1 resize-none bg-transparent py-1.5 text-sm text-neutral-900 outline-none placeholder:text-neutral-400"
              />
              <button
                type="button"
                onClick={() => void send()}
                disabled={loading || !input.trim()}
                aria-label="Gửi"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-orange text-white transition-colors hover:bg-brand-red disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] text-neutral-500">
              Trợ lý AI có thể sai. Cần gấp: gọi <a href={`tel:${HOTLINE}`} className="text-neutral-700 underline">{HOTLINE_LABEL}</a>
            </p>
          </div>
        </>
      )}
    </div>
  );
}
