import { useRef } from "react";
import { Link } from "react-router-dom";
import { Dumbbell, ArrowLeft, CheckCircle2, MoveRight, MapPin } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { SEO } from "./components/SEO";
import { useRegistration } from "./RegistrationContext";

gsap.registerPlugin(ScrollTrigger);

const FEATURES = [
  "Khu tạ tự do, máy functional và khu cardio đầy đủ",
  "Không gian rộng, thoáng — không chen chúc giờ cao điểm",
  "Tùy chọn tập cùng HLV cá nhân (Personal Training)",
  "Kết hợp linh hoạt với các lớp nhóm và khu phục hồi",
];

const GALLERY = [
  "https://i.postimg.cc/02svP9gQ/DSC02364.jpg",
  "https://i.postimg.cc/3Rfh3GTR/DSC00393.jpg",
  "https://i.postimg.cc/jSYbqKGP/DSC08575.jpg",
];

export default function GymService() {
  const ref = useRef<HTMLDivElement>(null);
  const { openModal } = useRegistration();

  useGSAP(() => {
    gsap.from(".gym-hero", { opacity: 0, y: 30, duration: 0.9, stagger: 0.1, ease: "power3.out" });
    gsap.fromTo(".gym-rv", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.1, ease: "power2.out", scrollTrigger: { trigger: ".gym-body", start: "top 80%" } });
  }, { scope: ref });

  return (
    <main ref={ref} className="pt-20 bg-black text-white min-h-screen">
      <SEO
        title="Gym — Phòng tập Functional | Active Fox"
        description="Phòng gym và functional training tiêu chuẩn tại Active Fox (Sala Q.2 & Cao Thắng Q.10): thiết bị hiện đại, không gian rộng, tự tập hoặc tập cùng HLV cá nhân."
        path="/dich-vu/gym"
      />

      {/* Hero */}
      <section className="relative border-t border-white/10 min-h-[70vh] flex items-end overflow-hidden">
        <div className="absolute inset-0 z-0">
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/30 z-10" />
          <img src="https://i.postimg.cc/pLfsftyf/z7748487612864-64dedee8d320d0094b9d6f6e631050af.jpg" alt="Phòng gym Active Fox" className="w-full h-full object-cover opacity-60" />
        </div>
        <div className="relative z-20 max-w-7xl mx-auto w-full px-6 md:px-12 pb-16 md:pb-20">
          <Link to="/dich-vu" className="gym-hero inline-flex items-center gap-2 text-neutral-300 hover:text-brand-orange transition-colors text-xs font-bold uppercase tracking-widest mb-8">
            <ArrowLeft className="w-4 h-4" /> Dịch vụ
          </Link>
          <div className="gym-hero text-brand-orange font-bold uppercase tracking-[0.4em] text-xs md:text-sm mb-5 flex items-center gap-3">
            <Dumbbell className="w-4 h-4" /> Phòng tập Functional
          </div>
          <h1 className="gym-hero text-6xl md:text-8xl font-black uppercase leading-[0.85] tracking-tighter mb-6">Gym</h1>
          <p className="gym-hero max-w-xl text-neutral-300 text-lg md:text-xl font-medium leading-relaxed">
            Không gian gym + functional training tiêu chuẩn. Tự tập theo giáo án của bạn, hoặc bứt phá cùng HLV cá nhân.
          </p>
        </div>
      </section>

      {/* Body */}
      <section className="gym-body py-24 px-6 md:px-12">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
          <div className="gym-rv">
            <h2 className="text-4xl md:text-5xl font-black uppercase tracking-tight leading-none mb-8">
              Tập theo cách <span className="text-brand-orange">của bạn</span>
            </h2>
            <ul className="space-y-5">
              {FEATURES.map((f, i) => (
                <li key={i} className="flex items-start gap-4 text-neutral-300 text-base md:text-lg font-medium leading-relaxed">
                  <CheckCircle2 className="w-6 h-6 text-brand-orange flex-shrink-0 mt-0.5" /> {f}
                </li>
              ))}
            </ul>
            <button onClick={() => openModal("Gym")} className="mt-10 inline-flex items-center gap-2 bg-brand-orange hover:bg-white hover:text-black text-white px-8 py-4 rounded-full text-xs font-bold uppercase tracking-widest transition-all">
              Đăng ký trải nghiệm <MoveRight className="w-4 h-4" />
            </button>
          </div>

          <div className="gym-rv grid grid-cols-2 gap-4">
            <img src={GALLERY[0]} alt="Khu tập gym Active Fox" className="col-span-2 w-full h-64 object-cover rounded-2xl border border-white/10" loading="lazy" />
            <img src={GALLERY[1]} alt="Thiết bị functional" className="w-full h-48 object-cover rounded-2xl border border-white/10" loading="lazy" />
            <img src={GALLERY[2]} alt="Không gian tập luyện" className="w-full h-48 object-cover rounded-2xl border border-white/10" loading="lazy" />
          </div>
        </div>
      </section>

      {/* Locations */}
      <section className="gym-body pb-28 px-6 md:px-12">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            { name: "Active Fox Sala", addr: "62 Hoàng Thế Thiện, P. An Khánh, TP. Thủ Đức" },
            { name: "Active Fox Cao Thắng", addr: "175B Cao Thắng, P. Hòa Hưng, Q.10, TP.HCM" },
          ].map((l) => (
            <div key={l.name} className="gym-rv flex items-start gap-5 border border-white/10 rounded-2xl p-7 bg-neutral-950">
              <span className="w-12 h-12 rounded-full bg-brand-orange/15 text-brand-orange flex items-center justify-center flex-shrink-0"><MapPin className="w-5 h-5" /></span>
              <div>
                <div className="text-lg font-black uppercase tracking-tight mb-1">{l.name}</div>
                <div className="text-neutral-400 text-sm font-medium">{l.addr}</div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
