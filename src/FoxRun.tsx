import React from "react";
import { Link } from "react-router-dom";
import { Flame, Clock, Users, Zap, CheckCircle2, ArrowRight, Footprints, Wind, HeartPulse } from "lucide-react";
import { SEO } from "./components/SEO";
import { useRegistration } from "./RegistrationContext";

export default function FoxRun() {
  const { openModal } = useRegistration();

  const coaches = [
    {
      name: "Nôm",
      role: "Head Coach Fox Run",
      spec: "HLV 3 Star Liên Đoàn Cử Tạ TP.HCM • Chuyên Gia Dáng Chạy & Sức Bền",
      img: "https://i.postimg.cc/fbmwvF1n/DSC05571.jpg"
    },
    {
      name: "Donnie",
      role: "Endurance & Trail Run Coach",
      spec: "PR Marathon Sub4 • Chuyên Gia Phân Bổ Nhịp Tim & Nhịp Thở",
      img: "/donnie.jpg"
    }
  ];

  const pillars = [
    {
      step: "LỚP 01 / 3 TRONG 1 KHÓA THÁNG",
      title: "KỸ THUẬT DÁNG CHẠY & TIẾP CHÂN",
      desc: "Chuẩn hóa tư thế chạy bộ (Running Biomechanics), điều chỉnh vị trí tiếp chân chuẩn xác giúp triệt tiêu hoàn toàn áp lực gây chấn thương khớp gối & cổ chân.",
      bullets: [
        "Phân tích dáng chạy trực quan 1-1 bằng video cùng HLV",
        "Tối ưu sải bước & nhịp cadence tiêu chuẩn rèn luyện",
        "Bảo vệ hệ gân cơ và khớp gối khỏi chấn thương tích lũy"
      ],
      img: "https://i.postimg.cc/hPWmnQPY/574044175-122129162336970036-6445286320170226532-n.jpg"
    },
    {
      step: "LỚP 02 / 3 TRONG 1 KHÓA THÁNG",
      title: "TIM PHỔI & KIỂM SOÁT NHỊP THỞ",
      desc: "Bài tập Interval & Base Run thiết kế kiểm soát Zone nhịp tim, giúp làm chủ nhịp thở bụng sâu và duy trì năng lượng dẻo dai trên các cự ly.",
      bullets: [
        "Kiểm soát Zone nhịp tim mục tiêu giúp chạy nhẹ nhàng",
        "Rèn luyện nhịp thở bụng chuẩn không lo hụt hơi",
        "Bứt phá ngưỡng sức bền VO2 Max trên đường dài"
      ],
      img: "https://i.postimg.cc/W4hzgs1V/DAL-6242.jpg"
    },
    {
      step: "LỚP 03 / 3 TRONG 1 KHÓA THÁNG",
      title: "SỨC MẠNH CƠ CHÂN & CORE",
      desc: "Bổ trợ sức mạnh chuyên biệt cho bắp chân, cơ mông, đùi và lõi cơ thể (Core) giúp bạn gia tăng độ nảy sải bước và chống mỏi cơ khi về đích.",
      bullets: [
        "Rèn luyện khung cơ chân & hông chịu lực dẻo dai",
        "Tăng cường độ ổn định của lồng ngực & cơ lõi Core",
        "Gia tăng tốc độ bứt phá dốc và giai đoạn nước rút"
      ],
      img: "https://i.postimg.cc/ZK4qj8qb/555670111-122121722570970036-4976528594734745603-n.jpg"
    }
  ];

  return (
    <main className="pt-20 bg-black text-white min-h-screen font-sans selection:bg-brand-orange selection:text-black">
      <SEO
        title="Fox Run — Khóa Luyện Tập Chạy Bộ Theo Tháng | Active Fox"
        description="Khóa học chạy bộ Fox Run tại Active Fox: Thiết kế theo khóa tháng tích hợp 3 lớp trong 1 (Dáng chạy & tiếp chân, Tim phổi & nhịp thở, Sức mạnh cơ chân & core)."
        path="/bo-mon/fox-run"
      />

      {/* 1. HERO BANNER */}
      <section className="relative min-h-[85vh] flex flex-col justify-end pb-16 px-6 md:px-12 overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 z-0">
          <img
            src="https://i.postimg.cc/LsRg1cZz/DSC09449.jpg"
            alt="Fox Run"
            className="w-full h-full object-cover object-center opacity-40 grayscale"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent" />
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-brand-orange/15 rounded-full blur-[140px] pointer-events-none" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto w-full">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-orange/20 border border-brand-orange/40 text-brand-orange text-xs font-monument uppercase tracking-widest mb-6">
            <Flame className="w-3.5 h-3.5" /> Group Training • Active Fox
          </div>

          <h1 className="text-5xl sm:text-7xl md:text-8xl lg:text-9xl font-monument uppercase tracking-tighter leading-[0.85] text-white mb-6">
            FOX <span className="text-brand-orange">RUN</span>
          </h1>

          <p className="max-w-2xl text-lg md:text-xl text-neutral-300 font-light leading-relaxed mb-8 border-l-2 border-brand-orange pl-5">
            Chương trình rèn luyện chạy bộ chuẩn hóa đi theo <strong className="text-white font-semibold">Khóa Luyện Tập Theo Tháng (1–3 Tháng)</strong> — Tích hợp <strong className="text-brand-orange font-semibold">3 Lớp Trong 1 Khóa</strong> giúp bạn làm chủ dáng chạy, nhân đôi sức bền và bứt phá tốc độ.
          </p>

          <div className="flex flex-wrap items-center gap-4">
            <button
              onClick={() => openModal("Fox Run - Khóa Luyện Tập Theo Tháng")}
              className="px-8 py-4.5 bg-brand-orange hover:bg-white hover:text-black text-white text-xs font-monument uppercase tracking-widest rounded-xl transition-all font-bold active:scale-95 flex items-center gap-3"
            >
              🔥 Đăng Ký Tập Thử (59k/Buổi) <ArrowRight className="w-4 h-4" />
            </button>
            <Link
              to="/lich-tap"
              className="px-8 py-4.5 bg-white/10 hover:bg-white/20 text-white text-xs font-monument uppercase tracking-widest rounded-xl transition-all font-bold backdrop-blur-sm border border-white/15"
            >
              Xem Lịch Tập Lớp
            </Link>
          </div>
        </div>
      </section>

      {/* 2. BENTO HIGHLIGHTS */}
      <section className="py-16 px-6 md:px-12 bg-neutral-950 border-b border-white/10">
        <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-6 rounded-2xl bg-neutral-900/80 border border-white/10 flex flex-col justify-between">
            <Clock className="w-6 h-6 text-brand-orange mb-4" />
            <div>
              <div className="text-2xl md:text-3xl font-monument font-bold text-white mb-1">KHÓA THÁNG</div>
              <div className="text-xs text-neutral-400 font-medium">Lộ trình bài bản 1-3 tháng</div>
            </div>
          </div>
          <div className="p-6 rounded-2xl bg-neutral-900/80 border border-white/10 flex flex-col justify-between">
            <Users className="w-6 h-6 text-brand-orange mb-4" />
            <div>
              <div className="text-2xl md:text-3xl font-monument font-bold text-white mb-1">3 LỚP TRONG 1</div>
              <div className="text-xs text-neutral-400 font-medium">Kỹ thuật + Sức bền + Core</div>
            </div>
          </div>
          <div className="p-6 rounded-2xl bg-neutral-900/80 border border-white/10 flex flex-col justify-between">
            <Zap className="w-6 h-6 text-brand-orange mb-4" />
            <div>
              <div className="text-2xl md:text-3xl font-monument font-bold text-white mb-1">BIOMECHANICS</div>
              <div className="text-xs text-neutral-400 font-medium">Triệt tiêu chấn thương gối</div>
            </div>
          </div>
          <div className="p-6 rounded-2xl bg-neutral-900/80 border border-white/10 flex flex-col justify-between">
            <Flame className="w-6 h-6 text-brand-orange mb-4" />
            <div>
              <div className="text-2xl md:text-3xl font-monument font-bold text-white mb-1">ZONE NHỊP TIM</div>
              <div className="text-xs text-neutral-400 font-medium">Kiểm soát hơi thở khoa học</div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. UNIFIED TEXT + IMAGE FEATURE BLOCKS */}
      <section className="py-24 px-6 md:px-12 bg-black border-b border-white/10">
        <div className="max-w-7xl mx-auto space-y-20">

          {pillars.map((p, idx) => (
            <div
              key={p.step}
              className={`flex flex-col lg:flex-row items-center gap-12 lg:gap-16 p-8 md:p-12 rounded-3xl bg-neutral-950 border border-white/10 ${
                idx % 2 === 1 ? "lg:flex-row-reverse" : ""
              }`}
            >
              {/* Image Side */}
              <div className="w-full lg:w-1/2 rounded-2xl overflow-hidden border border-white/15 aspect-[4/3] shrink-0">
                <img src={p.img} alt={p.title} className="w-full h-full object-cover grayscale hover:grayscale-0 transition-all duration-500" />
              </div>

              {/* Text Side */}
              <div className="w-full lg:w-1/2 space-y-6">
                <h3 className="text-2xl md:text-4xl font-monument uppercase font-bold text-white leading-tight">
                  {p.title}
                </h3>
                <p className="text-neutral-300 text-sm md:text-base font-light leading-relaxed">
                  {p.desc}
                </p>
                <ul className="space-y-3 pt-2">
                  {p.bullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-3 text-xs md:text-sm text-neutral-300 font-light">
                      <CheckCircle2 className="w-4 h-4 text-brand-orange shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. CLASS COACHES */}
      <section className="py-24 px-6 md:px-12 bg-neutral-950 border-b border-white/10">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <span className="text-brand-orange text-xs font-monument uppercase tracking-widest font-bold">HLV DẪN DẮT KHÓA RUN</span>
            <h2 className="text-3xl md:text-5xl font-monument uppercase tracking-tight text-white">
              ĐỘI NGŨ <span className="text-brand-orange">HLV FOX RUN</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            {coaches.map((c) => (
              <div key={c.name} className="flex flex-col sm:flex-row items-center gap-6 p-6 rounded-3xl bg-black border border-white/10">
                <img src={c.img} width={128} height={128} loading="lazy" decoding="async" alt={c.name} referrerPolicy="no-referrer" className="w-32 h-32 rounded-2xl object-cover object-top grayscale hover:grayscale-0 transition-all shrink-0" />
                <div className="space-y-2 text-center sm:text-left">
                  <h3 className="text-2xl font-monument font-bold text-white">{c.name}</h3>
                  <p className="text-xs text-neutral-400 font-light leading-relaxed">{c.spec}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. TRIAL OFFER CTA CARD */}
      <section className="py-24 px-6 md:px-12 bg-black relative overflow-hidden">
        <div className="max-w-5xl mx-auto bg-gradient-to-r from-neutral-900 via-neutral-950 to-neutral-900 border border-brand-orange/40 rounded-3xl p-8 md:p-14 relative z-10 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-10">
          <div className="space-y-4 max-w-lg">
            <span className="inline-block px-3.5 py-1 rounded-full bg-brand-orange text-white text-[10px] font-monument uppercase tracking-widest font-bold">
              TRẢI NGHIỆM KHÓA THÁNG
            </span>
            <h2 className="text-3xl md:text-5xl font-monument uppercase tracking-tight text-white leading-tight">
              TẬP THỬ FOX RUN <br/><span className="text-brand-orange">59K / BUỔI</span>
            </h2>
            <ul className="space-y-2 text-xs md:text-sm text-neutral-300 font-light">
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-brand-orange shrink-0" /> Trải nghiệm đủ cả 3 lớp: Dáng chạy, Sức bền tim phổi & Sức mạnh chân core</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-brand-orange shrink-0" /> HLV quay video phân tích dáng chạy tiếp chân 1-1</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-brand-orange shrink-0" /> Trải nghiệm linh hoạt tại 2 chi nhánh Sala Q2 & Cao Thắng Q10</li>
            </ul>
          </div>

          <div className="w-full md:w-auto shrink-0 flex flex-col gap-4">
            <button
              onClick={() => openModal("Fox Run - Khóa Luyện Tập Theo Tháng")}
              className="px-8 py-5 bg-brand-orange hover:bg-white hover:text-black text-white text-xs font-monument uppercase tracking-widest rounded-2xl transition-all font-bold text-center active:scale-95"
            >
              Đăng Ký Tập Thử Ngay
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
