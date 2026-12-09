import { createContext, useContext, useState, ReactNode, useRef } from "react";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";
import { X, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { getStoredUtm } from "./lib/utmTracking";
import { ConsentFields, ConsentNotice, consentPayload } from "./components/ConsentFields";

interface RegContextData {
  openModal: (course?: string) => void;
}

const RegContext = createContext<RegContextData | undefined>(undefined);

export function useRegistration() {
  const ctx = useContext(RegContext);
  if (!ctx) throw new Error("useRegistration must be used within RegistrationProvider");
  return ctx;
}

// Danh sách dịch vụ để khách chọn trong form đăng ký (khớp với menu "Dịch Vụ").
const SERVICE_OPTIONS = [
  "Group Training",
  "Gym",
  "Sports Massage",
  "Công Nghệ Cao",
  "Kid - NextGen Foundation",
];

// Chi nhánh — đúng cú pháp theo yêu cầu (dùng cho luồng "Tham Gia" ở menu bar).
const BRANCH_OPTIONS = [
  "Active Fox Cao Thắng - Quận 10",
  "Active Fox Sala - Quận 2",
];

// Ánh xạ tên khoá/CTA (openModal("...")) sang 1 dịch vụ để chọn sẵn trong form.
function mapCourseToService(course: string): string {
  const c = (course || "").toLowerCase();
  if (!c) return "";
  if (/gym/.test(c)) return "Gym";
  if (/indiba|emsculpt|foxflex|magair|công nghệ cao|cong nghe cao/.test(c)) return "Công Nghệ Cao";
  if (/massage|trị liệu|tri lieu|phục hồi|phuc hoi|recovery|ngâm|ice/.test(c)) return "Sports Massage";
  if (/next\s?gen|nextgen|foundation|kid|trẻ|tre em/.test(c)) return "Kid - NextGen Foundation";
  if (/group|strength|run|khớp|khop|hybrid|hyrox|pickleball|lớp|lop/.test(c)) return "Group Training";
  return "";
}

export function RegistrationProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [preselectService, setPreselectService] = useState("");
  const [rawCourseContext, setRawCourseContext] = useState("");

  const modalRef = useRef<HTMLDivElement>(null);

  const openModal = (course = "") => {
    setRawCourseContext(course);
    setPreselectService(mapCourseToService(course));
    setIsOpen(true);
    setStatus("idle");
  };

  const closeModal = () => setIsOpen(false);

  // Luồng "Tham Gia" ở menu bar không truyền course (openModal() không tham số) —
  // đây là điều kiện duy nhất còn lại gọi openModal() trống sau khi đã bỏ nút
  // Đăng ký ở FloatingContact. Mọi CTA gắn với 1 lớp/dịch vụ cụ thể (Fox Strength,
  // HYROX, Tập thử 59k...) đều truyền course nên giữ nguyên hành vi cũ.
  const isGenericEntry = !rawCourseContext;

  const handleSubmit = async (e: import("react").FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setStatus("submitting");

    const formData = new FormData(e.currentTarget);
    // Luồng course cụ thể ẩn ô "Dịch vụ quan tâm" (formData không có "service"), nên
    // luôn lấy dịch vụ suy ra từ course; "Group Training" là fallback cho các CTA
    // dạng trải nghiệm chung (vd "Tập Thử 59k") không khớp pattern dịch vụ cụ thể nào.
    const selectedService = String(formData.get("service") || preselectService || "Group Training");
    const selectedBranch = String(formData.get("branch") || "Chưa chọn chi nhánh");

    // Standardized Lead Payload for CRM & Google Sheets
    const utm = getStoredUtm();
    const data = {
      timestamp: new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }),
      name: String(formData.get("name") || ""),
      phone: String(formData.get("phone") || ""),
      service: selectedService,
      classInterest: String(formData.get("classInterest") || rawCourseContext || ""),
      branch: selectedBranch,
      source: isGenericEntry ? "Website (Menu Bar - Tham Gia)" : `Modal Popup (${rawCourseContext || 'Giao diện chính'})`,
      pageUrl: utm.landingUrl || window.location.href,
      // Source mặc định "Website" cho MỌI form trên site chính khi không có UTM ads
      // thật (giữ nguyên UTM thật nếu khách đến từ link ads). Medium = định danh
      // form/nút bấm nào tạo ra lead này, để phân biệt lead tới từ đâu trên site.
      utmSource: utm.source || "Website",
      utmMedium: utm.medium || (isGenericEntry ? "MenuBar" : `Popup - ${rawCourseContext || "Giao diện chính"}`),
      utmCampaign: utm.campaign,
      utmTerm: utm.term,
      utmContent: utm.content,
      ...consentPayload(formData)
    };

    const webhookUrl = import.meta.env.VITE_GOOGLE_SHEETS_WEBHOOK;

    // Save lead backup directly to Firestore registrations collection
    try {
      await addDoc(collection(db, "registrations"), {
        ...data,
        status: "new",
        createdAt: serverTimestamp()
      });
    } catch (fsErr) {
      console.error("Firestore Lead Backup Error:", fsErr);
    }

    if (!webhookUrl) {
      console.warn("Không tìm thấy VITE_GOOGLE_SHEETS_WEBHOOK trong file .env, mô phỏng gửi thành công.");
      setTimeout(() => setStatus("success"), 1500);
      return;
    }

    try {
      await fetch(webhookUrl, {
        method: "POST",
        mode: "no-cors",
        body: JSON.stringify(data),
        headers: { "Content-Type": "text/plain;charset=utf-8" }
      });
      setStatus("success");
    } catch (error) {
      console.error("Form submission error:", error);
      setStatus("success");
    }
  };

  useGSAP(() => {
    if (isOpen && modalRef.current) {
      const overlay = modalRef.current;
      const leftPanel = overlay.querySelector('.left-panel');
      const rightPanel = overlay.querySelector('.right-panel');
      
      gsap.fromTo(overlay, { backgroundColor: "rgba(0,0,0,0)" }, { backgroundColor: "rgba(0,0,0,0.8)", duration: 0.3 });
      
      if (leftPanel) {
         gsap.fromTo(leftPanel, { x: "-100%", opacity: 0 }, { x: "0%", opacity: 1, duration: 0.6, ease: "power3.out" });
      }
      if (rightPanel) {
         gsap.fromTo(rightPanel, { x: "100%", opacity: 0 }, { x: "0%", opacity: 1, duration: 0.6, ease: "power3.out", delay: 0.1 });
      }
    }
  }, { dependencies: [isOpen] });

  return (
    <RegContext.Provider value={{ openModal }}>
      {children}
      
      {isOpen && (
        <div ref={modalRef} className="fixed inset-0 z-[10000] flex justify-center items-center overflow-hidden">
          
          <div className="flex w-full h-[100dvh] bg-white relative shadow-2xl">
            {/* Left Panel - Image Area */}
            <div className="left-panel hidden lg:flex w-[45%] xl:w-1/2 relative bg-black flex-col justify-end">
               <div className="absolute inset-0 z-10 bg-gradient-to-t from-black via-black/40 to-transparent"></div>
               {/* Red overlay tint */}
               <div className="absolute inset-0 z-10 bg-[#FF6129]/30 mix-blend-multiply pointer-events-none"></div>
               
               <img 
                 src="https://i.postimg.cc/PqyPjQQP/z7751230846795-5521c20cd8e74de2a4c24313ea1a5fb5.jpg" 
                 alt="Active Fox Training"
                 loading="eager"
                 fetchPriority="high"
                 className="absolute inset-0 w-full h-full object-cover grayscale brightness-75"
               />

               <div className="relative z-20 p-12 xl:p-20 text-white mt-auto">
                 {isGenericEntry ? (
                   <>
                     <h2 className="text-5xl xl:text-6xl font-monument uppercase tracking-tight leading-none mb-6 text-white drop-shadow-xl">
                       DỊCH VỤ <br/> ACTIVE FOX
                     </h2>
                     <p className="text-lg xl:text-xl font-medium mb-8 max-w-lg text-neutral-200">
                       Tổ hợp huấn luyện & phục hồi thể chất tại TP.HCM, đồng hành cùng bạn trên mọi hành trình rèn luyện.
                     </p>
                     <ul className="text-base xl:text-lg space-y-3 font-light text-neutral-300">
                        <li className="flex items-center gap-3"><span className="w-1.5 h-1.5 bg-brand-orange rounded-full"></span> Group Training: Fox Strength, Fox Run, Hybrid, HYROX</li>
                        <li className="flex items-center gap-3"><span className="w-1.5 h-1.5 bg-brand-orange rounded-full"></span> Gym tự do, đầy đủ trang thiết bị</li>
                        <li className="flex items-center gap-3"><span className="w-1.5 h-1.5 bg-brand-orange rounded-full"></span> Phục hồi & Trị liệu chuyên sâu</li>
                        <li className="flex items-center gap-3"><span className="w-1.5 h-1.5 bg-brand-orange rounded-full"></span> Kid — Next Gen Foundation cho trẻ 11-17 tuổi</li>
                     </ul>
                   </>
                 ) : (
                   <>
                     <h2 className="text-5xl xl:text-6xl font-monument uppercase tracking-tight leading-none mb-6 text-white drop-shadow-xl">
                       THE ACTIVE FOX <br/> TRIAL OFFER
                     </h2>
                     <p className="text-lg xl:text-xl font-medium mb-8 max-w-lg text-neutral-200">
                       Ưu đãi đặc biệt dành cho người mới chỉ 59k/buổi.
                     </p>
                     <ul className="text-base xl:text-lg space-y-3 font-light text-neutral-300">
                        <li className="flex items-center gap-3"><span className="w-1.5 h-1.5 bg-brand-orange rounded-full"></span> Tập theo từng buổi, linh hoạt chọn lớp</li>
                        <li className="flex items-center gap-3"><span className="w-1.5 h-1.5 bg-brand-orange rounded-full"></span> Tập cùng HLV & giáo án bài bản</li>
                        <li className="flex items-center gap-3"><span className="w-1.5 h-1.5 bg-brand-orange rounded-full"></span> Tập luyện linh hoạt tại 2 chi nhánh</li>
                        <li className="flex items-center gap-3"><span className="w-1.5 h-1.5 bg-brand-orange rounded-full"></span> Sử dụng tiện ích: phòng tắm, tủ đồ,..</li>
                     </ul>
                   </>
                 )}
               </div>
            </div>

            {/* Right Panel - Form Area */}
            <div className="right-panel w-full lg:w-[55%] xl:w-1/2 bg-white text-black relative flex flex-col h-full overflow-y-auto overflow-x-hidden">
               <button 
                 onClick={closeModal} 
                 className="absolute top-6 right-6 lg:top-8 lg:right-8 p-2 text-black/50 hover:text-black transition-colors z-50 bg-neutral-100 rounded-full"
               >
                 <X size={24} strokeWidth={1.5} />
               </button>

               <div className="flex-1 flex flex-col p-8 md:p-16 lg:p-20 xl:p-24 max-w-3xl mx-auto w-full relative h-full justify-center">
                  
                  {status === "success" ? (
                    <div className="flex flex-col items-center justify-center text-center animate-in fade-in zoom-in duration-500 h-full">
                      <div className="w-24 h-24 bg-green-50 rounded-full flex items-center justify-center mb-6">
                        <CheckCircle2 className="w-12 h-12 text-green-600" />
                      </div>
                      <h4 className="text-3xl font-seasons italic text-black mb-4">Đăng ký thành công</h4>
                      <p className="text-neutral-500 text-lg mb-10 max-w-md mx-auto">
                        Cảm ơn bạn đã lựa chọn Active Fox. Chúng tôi sẽ liên hệ trong thời gian sớm nhất để xác nhận.
                      </p>
                      <button 
                        onClick={closeModal}
                        className="px-10 py-5 bg-black text-white font-bold uppercase tracking-widest text-xs rounded-none hover:bg-neutral-800 transition-colors w-full md:w-auto"
                      >
                        Về Trang Chủ
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex-1 overflow-hidden relative">
                        <div className="absolute inset-0 transition-transform duration-500 flex flex-col translate-x-0">
                          <h2 className="text-4xl lg:text-5xl font-seasons italic mb-6">Bắt đầu hành trình.</h2>
                          
                          <form id="reg-form" onSubmit={handleSubmit} className="flex-1 flex flex-col pt-2">
                             <div className="space-y-4 mb-6">
                                <input 
                                  name="name" 
                                  type="text" 
                                  required 
                                  placeholder="Họ và tên" 
                                  className="w-full border border-black/20 px-5 py-4 focus:outline-none focus:border-black text-base placeholder:text-black/40 transition-colors bg-transparent"
                                />
                                <input
                                  name="phone"
                                  type="tel"
                                  required
                                  placeholder="Số điện thoại"
                                  className="w-full border border-black/20 px-5 py-4 focus:outline-none focus:border-black text-base placeholder:text-black/40 transition-colors bg-transparent"
                                />
                                
                                {/* Dịch vụ quan tâm — chỉ hiện ở luồng Tham Gia (menu bar), vì luồng course cụ
                                    thể (Tập thử 59k, Fox Strength, HYROX...) đã ngầm biết dịch vụ từ nút bấm,
                                    không cần hỏi lại khách. */}
                                {isGenericEntry && (
                                  <div className="relative">
                                    <select
                                      name="service"
                                      defaultValue={preselectService}
                                      className="w-full border border-black/20 px-5 py-4 pr-12 focus:outline-none focus:border-black text-base transition-colors bg-transparent appearance-none cursor-pointer text-black/80 [&:invalid]:text-black/40"
                                    >
                                      <option value="">Dịch vụ quan tâm (tuỳ chọn)</option>
                                      {SERVICE_OPTIONS.map((s) => (
                                        <option key={s} value={s}>{s}</option>
                                      ))}
                                    </select>
                                    <svg className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 w-4 h-4 text-black/40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round"/></svg>
                                  </div>
                                )}

                                {/* Chi nhánh — hiện ở mọi luồng, lead nào cũng cần biết khách muốn tập cơ sở nào */}
                                <div className="relative">
                                  <select
                                    name="branch"
                                    required
                                    defaultValue=""
                                    className="w-full border border-black/20 px-5 py-4 pr-12 focus:outline-none focus:border-black text-base transition-colors bg-transparent appearance-none cursor-pointer text-black/80"
                                  >
                                    <option value="" disabled>Chọn chi nhánh</option>
                                    {BRANCH_OPTIONS.map((b) => (
                                      <option key={b} value={b}>{b}</option>
                                    ))}
                                  </select>
                                  <svg className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 w-4 h-4 text-black/40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round"/></svg>
                                </div>
                             </div>

                             {status === "error" && (
                               <div className="flex items-center gap-2 text-red-500 text-sm mb-4">
                                 <AlertCircle size={16} /> Có lỗi xảy ra, vui lòng thử lại sau.
                               </div>
                             )}

                             <div className="mt-auto pt-6">
                               <div className="mb-5">
                                  <ConsentFields variant="light" />
                               </div>
                               <button 
                                  type="submit" 
                                  disabled={status === "submitting"} 
                                  className={`w-full py-5 text-sm uppercase tracking-widest font-bold transition-all flex justify-center items-center h-[60px] ${status === "submitting" ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed' : 'bg-black text-white hover:bg-brand-orange hover:text-black shadow-xl hover:shadow-brand-orange/20'}`}
                               >
                                  {status === "submitting" ? <Loader2 className="w-5 h-5 animate-spin" /> : "Xác nhận & Hoàn tất"}
                               </button>
                               <ConsentNotice variant="light" className="mt-4" />
                             </div>
                          </form>
                        </div>
                      </div>
                    </>
                  )}

               </div>
            </div>
            
          </div>
        </div>
      )}
    </RegContext.Provider>
  );
}
