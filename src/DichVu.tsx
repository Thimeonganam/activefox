import { useRef } from "react";
import { Link } from "react-router-dom";
import { Users, HeartPulse, Dumbbell, Sparkles, ArrowRight, MoveRight } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { SEO } from "./components/SEO";

gsap.registerPlugin(ScrollTrigger);

// Trang tổng "Dịch vụ" — gom 4 nhóm dịch vụ chính của Active Fox.
// Chỉ THÊM mới, không đổi các trang hiện có. Phục hồi & Kid trỏ sang trang cũ.
const SERVICES = [
  {
    key: "group-training",
    label: "Group Training",
    tag: "Lớp tập nhóm",
    desc: "Các lớp tập nhóm nhỏ có HLV dẫn dắt — Fox Strength, Fox Run, Độ Khớp, Hybrid, HYROX. Năng lượng cộng đồng, giáo án chuẩn.",
    to: "/dich-vu/group-training",
    img: "https://i.postimg.cc/gkPttKQy/DSC06944.jpg",
    icon: Users,
    accent: "#FF6129",
  },
  {
    key: "phuc-hoi",
    label: "Phục Hồi & Trị Liệu",
    tag: "Recovery",
    desc: "Massage trị liệu y khoa, giải cơ sâu và công nghệ phục hồi cao cấp (Indiba, HIFEM, Normatec, ngâm lạnh).",
    to: "/tri-lieu",
    img: "https://i.postimg.cc/9Xk1ZQ5D/DSC06431.jpg",
    icon: HeartPulse,
    accent: "#0ea5a3",
  },
  {
    key: "gym",
    label: "Gym",
    tag: "Phòng tập Functional",
    desc: "Không gian gym + functional training tiêu chuẩn, thiết bị hiện đại — tự tập hoặc tập cùng HLV cá nhân.",
    to: "/dich-vu/gym",
    img: "https://i.postimg.cc/pLfsftyf/z7748487612864-64dedee8d320d0094b9d6f6e631050af.jpg",
    icon: Dumbbell,
    accent: "#FF6129",
  },
  {
    key: "kid",
    label: "Kid — NextGen Foundation",
    tag: "Trẻ 11–17 tuổi",
    desc: "Chương trình 12 tuần phát triển thể chất toàn diện cho trẻ giai đoạn vàng, theo khung huấn luyện S.T.A.R.S.",
    to: "/bo-mon/next-gen-foundation",
    img: "/KID/hero.webp",
    icon: Sparkles,
    accent: "#1878d1",
  },
];

export default function DichVu() {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    gsap.from(".dv-hero", { opacity: 0, y: 30, duration: 0.9, stagger: 0.1, ease: "power3.out" });
    gsap.fromTo(".dv-card",
      { opacity: 0, y: 40 },
      { opacity: 1, y: 0, duration: 0.8, stagger: 0.12, ease: "power2.out", scrollTrigger: { trigger: ".dv-grid", start: "top 80%" } }
    );
  }, { scope: ref });

  return (
    <main ref={ref} className="pt-20 bg-black text-white min-h-screen">
      <SEO
        title="Dịch Vụ | Active Fox"
        description="Hệ sinh thái dịch vụ Active Fox: Group Training, Phục hồi & Trị liệu, Gym và chương trình Kid — NextGen Foundation cho trẻ 11-17 tuổi tại TP.HCM."
        path="/dich-vu"
      />

      {/* Hero */}
      <section className="border-t border-white/10 py-24 md:py-32 px-6 md:px-12">
        <div className="max-w-7xl mx-auto">
          <div className="dv-hero text-brand-orange font-bold uppercase tracking-[0.4em] text-xs md:text-sm mb-6 flex items-center gap-3">
            <span className="w-8 h-px bg-brand-orange" /> Hệ sinh thái Active Fox
          </div>
          <h1 className="dv-hero text-[13vw] md:text-[9vw] lg:text-[7rem] font-black uppercase leading-[0.85] tracking-tighter mb-8">
            Dịch <span className="text-brand-orange">Vụ</span>
          </h1>
          <p className="dv-hero max-w-xl text-neutral-400 text-lg md:text-xl font-medium leading-relaxed border-l-2 border-brand-orange pl-6">
            Bốn mũi nhọn xoay quanh một mục tiêu: giúp bạn vận động khỏe hơn, phục hồi nhanh hơn và bền bỉ hơn mỗi ngày.
          </p>
        </div>
      </section>

      {/* Service cards */}
      <section className="pb-28 px-6 md:px-12">
        <div className="max-w-7xl mx-auto dv-grid grid grid-cols-1 md:grid-cols-2 gap-6">
          {SERVICES.map((s, i) => {
            const Icon = s.icon;
            return (
              <Link
                key={s.key}
                to={s.to}
                className="dv-card group relative overflow-hidden rounded-3xl border border-white/10 bg-neutral-950 min-h-[400px] md:min-h-[440px] flex flex-col justify-end p-8 md:p-10 hover:border-white/25 transition-colors"
              >
                {/* image */}
                <div className="absolute inset-0 z-0">
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-black/20 z-10" />
                  <img
                    src={s.img}
                    alt={s.label}
                    className="w-full h-full object-cover opacity-60 group-hover:opacity-75 group-hover:scale-105 transition-all duration-700"
                    loading={i < 2 ? "eager" : "lazy"}
                  />
                </div>

                {/* content */}
                <div className="relative z-20">
                  <div className="flex items-center gap-3 mb-5">
                    <span
                      className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0"
                      style={{ background: `${s.accent}22`, color: s.accent }}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: s.accent }}>
                      {s.tag}
                    </span>
                  </div>
                  <h2 className="text-3xl md:text-4xl font-black uppercase tracking-tight mb-3 leading-none">{s.label}</h2>
                  <p className="text-neutral-300 text-sm md:text-base font-medium leading-relaxed max-w-md mb-6">{s.desc}</p>
                  <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-white group-hover:gap-3 transition-all">
                    Tìm hiểu <MoveRight className="w-4 h-4" style={{ color: s.accent }} />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </main>
  );
}
