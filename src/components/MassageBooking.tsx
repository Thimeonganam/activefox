import { useState } from "react";
import { Loader2, CheckCircle2, AlertCircle, Clock } from "lucide-react";
import { ConsentFields, ConsentNotice, consentPayload } from "./ConsentFields";

const API_BASE = import.meta.env.VITE_MASSAGE_BOOKING_API || "";
const DURATION = 60;
const BRANCHES: Array<"Cao Thắng" | "Sala"> = ["Cao Thắng", "Sala"];

interface CoachAvailability {
  coachId: string;
  coachName: string;
  startOptions: string[];
}

type Selection = { coachId: string | null; coachName: string | null; startTime: string };

function todayISO() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
}

export default function MassageBooking() {
  const [branch, setBranch] = useState<"Cao Thắng" | "Sala">("Cao Thắng");
  const [date, setDate] = useState(todayISO());

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [coaches, setCoaches] = useState<CoachAvailability[] | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<{ coachName: string; startTime: string } | null>(null);

  const allTimeOptions = coaches
    ? Array.from(new Set(coaches.flatMap((c) => c.startOptions))).sort()
    : [];

  const fetchAvailability = async () => {
    setLoading(true);
    setError("");
    setCoaches(null);
    setSelection(null);
    try {
      const params = new URLSearchParams({ branch, date, duration: String(DURATION) });
      const resp = await fetch(`${API_BASE}/getMassageAvailability?${params.toString()}`);
      if (!resp.ok) throw new Error();
      const data = await resp.json();
      setCoaches(data.coaches || []);
    } catch {
      setError("Không tải được lịch trống, vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selection) return;
    const consent = consentPayload(e.currentTarget);
    setSubmitting(true);
    setError("");
    try {
      const resp = await fetch(`${API_BASE}/createMassageBooking`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          branch,
          date,
          startTime: selection.startTime,
          duration: DURATION,
          coachId: selection.coachId || undefined,
          ...consent,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data.error || "Có lỗi xảy ra, vui lòng thử lại.");
        if (resp.status === 409) fetchAvailability();
        return;
      }
      setSuccess({ coachName: data.coachName, startTime: data.startTime });
    } catch {
      setError("Không kết nối được máy chủ, vui lòng thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="w-full max-w-2xl mx-auto text-center py-16 px-6">
        <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mb-6 mx-auto">
          <CheckCircle2 className="w-10 h-10 text-green-600" />
        </div>
        <h3 className="text-3xl font-monument uppercase tracking-tight mb-4 text-[#2c1d11]">Đã ghi nhận lịch hẹn</h3>
        <p className="text-neutral-600 text-lg">
          KTV {success.coachName} sẽ phục vụ bạn lúc {success.startTime} ngày {date} tại {branch}.
        </p>
        <p className="text-neutral-400 text-sm mt-4">
          Trạng thái: đang chờ xác nhận. Active Fox sẽ gọi lại xác nhận trong thời gian sớm nhất.
        </p>
      </div>
    );
  }

  return (
    <section className="w-full max-w-3xl mx-auto px-6 py-16 fade-up-section">
      <h2 className="text-3xl md:text-4xl font-monument uppercase tracking-tight mb-2 text-[#2c1d11]">Đặt Lịch Sports Massage</h2>
      <p className="text-neutral-500 mb-10">Chọn chi nhánh và ngày, hệ thống sẽ hiện đúng khung giờ KTV đang trống thật.</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-neutral-500 mb-2">Chi nhánh</label>
          <select
            value={branch}
            onChange={(e) => setBranch(e.target.value as "Cao Thắng" | "Sala")}
            className="w-full border border-neutral-300 px-4 py-3 focus:outline-none focus:border-[#bd7a58] bg-white"
          >
            {BRANCHES.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold uppercase tracking-widest text-neutral-500 mb-2">Ngày</label>
          <input
            type="date"
            value={date}
            min={todayISO()}
            onChange={(e) => setDate(e.target.value)}
            className="w-full border border-neutral-300 px-4 py-3 focus:outline-none focus:border-[#bd7a58] bg-white"
          />
        </div>
      </div>

      <button
        onClick={fetchAvailability}
        disabled={loading}
        className="w-full md:w-auto px-8 py-4 bg-[#1a100c] text-white font-bold uppercase tracking-widest text-xs hover:bg-[#bd7a58] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Clock className="w-4 h-4" />}
        Xem giờ trống
      </button>

      {error && (
        <div className="flex items-center gap-2 text-red-500 text-sm mt-4">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {coaches && coaches.length === 0 && (
        <p className="text-neutral-500 mt-6">Không còn KTV trống trong ngày này, vui lòng chọn ngày khác.</p>
      )}

      {coaches && coaches.length > 0 && (
        <div className="mt-10 flex flex-col gap-8">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-widest text-neutral-500 mb-3">Để Active Fox chọn giúp</h3>
            <div className="flex flex-wrap gap-2">
              {allTimeOptions.map((t) => {
                const isActive = selection?.coachId === null && selection?.startTime === t;
                return (
                  <button
                    key={t}
                    onClick={() => setSelection({ coachId: null, coachName: null, startTime: t })}
                    className={`px-4 py-2 border text-sm font-medium transition-colors ${
                      isActive ? "bg-[#bd7a58] border-[#bd7a58] text-white" : "border-neutral-300 hover:border-[#bd7a58]"
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          {coaches.map((c) => (
            <div key={c.coachId}>
              <h3 className="text-sm font-bold uppercase tracking-widest text-neutral-500 mb-3">KTV {c.coachName}</h3>
              <div className="flex flex-wrap gap-2">
                {c.startOptions.map((t) => {
                  const isActive = selection?.coachId === c.coachId && selection?.startTime === t;
                  return (
                    <button
                      key={t}
                      onClick={() => setSelection({ coachId: c.coachId, coachName: c.coachName, startTime: t })}
                      className={`px-4 py-2 border text-sm font-medium transition-colors ${
                        isActive ? "bg-[#bd7a58] border-[#bd7a58] text-white" : "border-neutral-300 hover:border-[#bd7a58]"
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {selection && (
            <form onSubmit={handleSubmit} className="border-t border-neutral-200 pt-8 flex flex-col gap-4">
              <p className="text-sm text-neutral-600">
                Đã chọn: <b>{selection.startTime}</b> ngày {date}{selection.coachName ? ` với KTV ${selection.coachName}` : " (Active Fox sẽ chọn KTV phù hợp)"}
              </p>
              <input
                required
                placeholder="Họ và tên"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full border border-neutral-300 px-4 py-3 focus:outline-none focus:border-[#bd7a58]"
              />
              <input
                required
                type="tel"
                placeholder="Số điện thoại"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full border border-neutral-300 px-4 py-3 focus:outline-none focus:border-[#bd7a58]"
              />
              <ConsentFields variant="light" />
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-4 bg-[#1a100c] text-white font-bold uppercase tracking-widest text-xs hover:bg-[#bd7a58] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Xác nhận đặt lịch"}
              </button>
              <ConsentNotice variant="light" />
            </form>
          )}
        </div>
      )}
    </section>
  );
}
