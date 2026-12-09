// Đồng ý xử lý dữ liệu cá nhân (Luật BVDLCN 91/2025/QH15): dùng chung cho mọi form thu lead.
// - Checkbox 1 BẮT BUỘC (thu thập dữ liệu phục vụ tư vấn/đặt lịch).
// - Checkbox 2 TÙY CHỌN, không tick sẵn (nhận quảng cáo/marketing).
// Checkbox là input không kiểm soát (name=consentData / consentMarketing) nên form nào
// dùng FormData cũng đọc được; `required` do trình duyệt chặn gửi khi chưa tick.

export const PRIVACY_POLICY_PATH = "/chinh-sach-bao-mat";
export const CONSENT_POLICY_VERSION = "2026-11-02";

type Variant = "light" | "dark";

const palette = {
  light: { text: "text-neutral-600", link: "text-brand-orange hover:underline", note: "text-neutral-400", box: "accent-brand-orange" },
  dark: { text: "text-neutral-300", link: "text-brand-orange hover:underline", note: "text-neutral-500", box: "accent-brand-orange" },
} as const;

function PolicyLink({ className }: { className: string }) {
  return (
    <a href={PRIVACY_POLICY_PATH} target="_blank" rel="noopener noreferrer" className={`underline underline-offset-2 ${className}`}>
      Chính sách bảo vệ dữ liệu cá nhân
    </a>
  );
}

export function ConsentFields({ variant = "light" }: { variant?: Variant }) {
  const c = palette[variant];
  return (
    <div className={`space-y-3 text-left text-xs leading-relaxed ${c.text}`}>
      <label className="flex items-start gap-2.5 cursor-pointer">
        <input type="checkbox" name="consentData" required className={`mt-0.5 w-4 h-4 shrink-0 ${c.box}`} />
        <span>
          Tôi đã đọc, đồng ý với <PolicyLink className={c.link} /> và cho phép Active Fox sử dụng thông tin tôi cung cấp để liên hệ tư vấn, đặt lịch và nhắc lịch hẹn. <span className="text-red-500">*</span>
        </span>
      </label>
      <label className="flex items-start gap-2.5 cursor-pointer">
        <input type="checkbox" name="consentMarketing" className={`mt-0.5 w-4 h-4 shrink-0 ${c.box}`} />
        <span>
          Tôi đồng ý nhận thông tin về các chương trình ưu đãi mới và tài liệu tập luyện miễn phí từ Active Fox qua Email, SMS và ZNS. <span className={c.note}>(Không bắt buộc)</span>
        </span>
      </label>
    </div>
  );
}

export function ConsentNotice({ variant = "light", className = "" }: { variant?: Variant; className?: string }) {
  const c = palette[variant];
  return (
    <p className={`text-[11px] leading-relaxed ${c.note} ${className}`}>
      Active Fox cam kết áp dụng các biện pháp bảo vệ thông tin cá nhân phù hợp với quy định pháp luật. Xem <PolicyLink className={c.link} /> để biết mục đích, phạm vi xử lý, thời gian lưu trữ, các bên liên quan và cách thực hiện quyền đối với dữ liệu.
    </p>
  );
}

// Trường ghi kèm lead (Firestore + Google Sheet) làm bằng chứng đồng ý. Thời điểm đồng ý
// chính là `timestamp` của lead.
export function consentPayload(form: HTMLFormElement | FormData) {
  const fd = form instanceof FormData ? form : new FormData(form);
  return {
    consentData: fd.get("consentData") ? "Có" : "Không",
    consentMarketing: fd.get("consentMarketing") ? "Có" : "Không",
    consentPolicyVersion: CONSENT_POLICY_VERSION,
  };
}
