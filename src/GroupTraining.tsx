import { useRef } from "react";
import { Link } from "react-router-dom";
import { Users, ArrowLeft, MoveRight } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { SEO } from "./components/SEO";
import { useRegistration } from "./RegistrationContext";

gsap.registerPlugin(ScrollTrigger);

// Group Training — trang tổng các lớp tập nhóm. Mỗi lớp link sang trang bộ môn có sẵn.
const CLASSES = [
  { name: "Fox Strength", desc: "Sức mạnh toàn thân, đốt mỡ, tính cộng đồng — tạ tự do & kháng lực.", to: "/bo-mon/fox-strength", img: "https://i.postimg.cc/02svP9gQ/DSC02364.jpg" },
  { name: "Fox Run", desc: "Chạy bộ nền tảng: kỹ thuật, sức bền, cộng đồng runner đông vui.", to: "/bo-mon/fox-run", img: "https://i.postimg.cc/LsRg1cZz/DSC09449.jpg" },
  { name: "Độ Khớp", desc: "Mở biên độ vận động khớp, phòng chấn thương — lớp mobility độc quyền.", to: "/bo-mon/do-khop", img: "https://i.postimg.cc/zBVVTK86/DSC00751-(1).jpg" },
  { name: "Fox Hybrid Training", desc: "Strength + cardio cường độ cao trong một buổi — đốt mỡ, siết cơ.", to: "/bo-mon/hybrid-training", img: "https://i.postimg.cc/gkPttKQy/DSC06944.jpg" },
  { name: "HYROX Training", desc: "Mô hình fitness race quốc tế — chạy bộ xen 4 trạm thể lực chức năng.", to: "/bo-mon/hyrox", img: "https://i.postimg.cc/xTF49bdd/DSC07129.jpg" },
];

export default function GroupTraining() {
  const ref = useRef<HTMLDivElement>(null);
  const { openModal } = useRegistration();

  useGSAP(() => {
    gsap.from(".gt-hero", { opacity: 0, y: 30, duration: 0.9, stagger: 0.1, ease: "power3.out" });
    gsap.fromTo(".gt-card",
      { opacity: 0, y: 40 },
      { opacity: 1, y: 0, duration: 0.7, stagger: 0.1, ease: "power2.out", scrollTrigger: { trigger: ".gt-grid", start: "top 82%" } }
    );
  }, { scope: ref });

  return (
    <main ref={ref} className="pt-20 bg-black text-white min-h-screen">
      <SEO
        title="Group Training — Lớp tập nhóm | Active Fox"
        description="Các lớp tập nhóm nhỏ có HLV dẫn dắt tại Active Fox: Fox Strength, Fox Run, Độ Khớp, Hybrid Training và HYROX. Năng lượng cộng đồng, giáo án chuẩn cho mọi trình độ."
        path="/dich-vu/group-training"
      />

      {/* Hero */}
      <section className="border-t border-white/10 py-24 md:py-28 px-6 md:px-12">
        <div className="max-w-7xl mx-auto">
          <Link to="/dich-vu" className="gt-hero inline-flex items-center gap-2 text-neutral-400 hover:text-brand-orange transition-colors text-xs font-bold uppercase tracking-widest mb-10">
            <ArrowLeft className="w-4 h-4" /> Dịch vụ
          </Link>
          <div className="gt-hero text-brand-orange font-bold uppercase tracking-[0.4em] text-xs md:text-sm mb-6 flex items-center gap-3">
            <Users className="w-4 h-4" /> Lớp tập nhóm
          </div>
          <h1 className="gt-hero text-6xl md:text-8xl font-black uppercase leading-[0.85] tracking-tighter mb-8">
            Group <span className="text-brand-orange">Training</span>
          </h1>
          <p className="gt-hero max-w-xl text-neutral-400 text-lg md:text-xl font-medium leading-relaxed border-l-2 border-brand-orange pl-6">
            Tập theo nhóm nhỏ 10–15 người, có HLV theo sát từng người. Đông vui hơn, kỷ luật hơn, khó bỏ cuộc hơn.
          </p>
        </div>
      </section>

      {/* Classes grid */}
      <section className="pb-16 px-6 md:px-12">
        <div className="max-w-7xl mx-auto gt-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {CLASSES.map((c, ci) => (
            <Link
              key={c.name}
              to={c.to}
              className="gt-card group relative overflow-hidden rounded-2xl border border-white/10 bg-neutral-950 min-h-[320px] flex flex-col justify-end p-7 hover:border-brand-orange/40 transition-colors"
            >
              <div className="absolute inset-0 z-0">
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent z-10" />
                <img src={c.img} alt={c.name} className="w-full h-full object-cover opacity-55 group-hover:opacity-70 group-hover:scale-105 transition-all duration-700" width={800} height={600} decoding="async" loading={ci < 3 ? "eager" : "lazy"} fetchPriority={ci === 0 ? "high" : undefined} />
              </div>
              <div className="relative z-20">
                <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight mb-2 leading-none">{c.name}</h2>
                <p className="text-neutral-300 text-sm font-medium leading-relaxed mb-4">{c.desc}</p>
                <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-white group-hover:gap-3 transition-all">
                  Xem chi tiết <MoveRight className="w-4 h-4 text-brand-orange" />
                </span>
              </div>
            </Link>
          ))}

          {/* CTA card */}
          <div className="gt-card rounded-2xl border border-brand-orange/30 bg-brand-orange/5 min-h-[320px] flex flex-col justify-center items-start p-8">
            <h3 className="text-2xl font-black uppercase tracking-tight mb-3 leading-tight">Chưa biết chọn lớp nào?</h3>
            <p className="text-neutral-300 text-sm font-medium leading-relaxed mb-6">Để đội ngũ Active Fox tư vấn lớp phù hợp với mục tiêu và thể trạng của bạn.</p>
            <button onClick={() => openModal("Group Training")} className="inline-flex items-center gap-2 bg-brand-orange hover:bg-white hover:text-black text-white px-7 py-3.5 rounded-full text-xs font-bold uppercase tracking-widest transition-all font-monument">
              Đăng ký tư vấn <MoveRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Prominent Trial Registration Section for Group Training */}
      <section className="py-20 px-6 md:px-12 bg-neutral-950 border-t border-white/10 relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-brand-orange/10 blur-[150px] rounded-full pointer-events-none" />
        <div className="max-w-5xl mx-auto bg-gradient-to-r from-neutral-900 via-black to-neutral-900 border border-brand-orange/40 rounded-3xl p-8 md:p-14 relative z-10 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-10">
          <div className="space-y-4 max-w-lg">
            <span className="inline-block px-3.5 py-1 rounded-full bg-brand-orange text-white text-[10px] font-monument uppercase tracking-widest font-bold">
              Ưu đãi dành cho người mới
            </span>
            <h2 className="text-3xl md:text-5xl font-monument uppercase tracking-tight text-white leading-tight">
              ĐĂNG KÝ TẬP THỬ <br/><span className="text-brand-orange">59K / BUỔI</span>
            </h2>
            <p className="text-neutral-300 text-sm md:text-base font-sans font-light leading-relaxed">
              Tập theo từng buổi, chỉ 59k/buổi, tại tất cả các lớp Group Training (Fox Strength, Fox Run, Độ Khớp, Fox Hybrid Training, HYROX) ở 2 chi nhánh Sala & Cao Thắng.
            </p>
          </div>

          <div className="w-full md:w-auto shrink-0 flex flex-col gap-4">
            <button
              onClick={() => openModal("Group Training - Tập thử 59k/buổi")}
              className="px-8 py-5 bg-brand-orange hover:bg-brand-red text-white text-xs font-monument uppercase tracking-widest rounded-2xl transition-all font-bold shadow-xl shadow-brand-orange/30 text-center active:scale-95"
            >
              Đăng Ký Tập Thử Group Training
            </button>
            <span className="text-[11px] text-neutral-400 text-center font-sans">
              ⚡ Hỗ trợ 1-1 từ HLV & không ràng buộc hợp đồng
            </span>
          </div>
        </div>
      </section>
    </main>
  );
}
