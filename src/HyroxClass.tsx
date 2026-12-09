import React from "react";
import { Link } from "react-router-dom";
import { Flame, Clock, Users, Zap, CheckCircle2, ArrowRight, Award, Dumbbell, Activity } from "lucide-react";
import { SEO } from "./components/SEO";
import { useRegistration } from "./RegistrationContext";

export default function HyroxClass() {
  const { openModal } = useRegistration();

  const coaches = [
    {
      name: "Brian",
      role: "Head Coach & Founder",
      spec: "Y Sinh Thể Thao & NASM • Chuyên Gia Phục Hồi & Tối Ưu Thể Lực",
      img: "https://i.postimg.cc/wM8HRkw6/DSC06021.jpg"
    },
    {
      name: "Mạnh Kiên",
      role: "Master Strength & Conditioning Coach",
      spec: "Vô Địch Muscle Contest • Tối Ưu Thể Lực & Sức Mạnh Kháng Lực",
      img: "https://i.postimg.cc/2jbVqc8Q/DSC09427.jpg"
    }
  ];

  const pillars = [
    {
      step: "LỢI ÍCH 01",
      title: "CÁC TRẠM THỂ LỰC CHỨC NĂNG CHUẨN THI ĐẤU",
      desc: "Tập luyện trực tiếp trên các trạm thiết bị chuẩn giải đấu HYROX toàn cầu: Sled Push/Pull tạ nặng, SkiErg máy chèo thuyền, Burpee Broad Jump & Wall Balls.",
      bullets: [
        "Luyện tập thành thục kỹ thuật đẩy kéo sled tạ nặng",
        "Tối ưu sức mạnh bùng nổ cơ đùi, vai & lõi cơ thể",
        "Tùy chỉnh tải trọng trạm tương thích với từng cấp độ"
      ],
      img: "https://i.postimg.cc/xTF49bdd/DSC07129.jpg"
    },
    {
      step: "LỢI ÍCH 02",
      title: "CHẠY BỘ XEN KẼ ĐẨY CỰC ĐẠI VO2 MAX",
      desc: "Rèn luyện sức bền tim phổi vượt trội bằng bài chạy bộ xen kẽ giữa từng trạm thể lực nặng, mô phỏng chính xác diễn biến đường đua thực tế của HYROX.",
      bullets: [
        "Tăng cường khả năng chịu đựng mỏi cơ khi nhịp tim cao",
        "Phân bổ sức lực hợp lý để duy trì tốc độ Pace ổn định",
        "Nâng cao chỉ số tim phổi VO2 Max ở mức đỉnh cao"
      ],
      img: "https://i.postimg.cc/LsRg1cZz/DSC09449.jpg"
    },
    {
      step: "LỢI ÍCH 03",
      title: "CHIẾN THUẬT PHÂN BỔ SỨC LỰC GIẢI ĐẤU",
      desc: "Đội ngũ HLV giàu kinh nghiệm thực chiến trực tiếp hướng dẫn chiến thuật chuyển trạm (Transition Zone), giúp bạn tiết kiệm từng giây và chinh phục kỷ lục cá nhân.",
      bullets: [
        "Hướng dẫn chiến thuật chia nhịp thở tại các trạm nặng",
        "Theo sát chỉnh sửa tư thế tránh mất sức vô ích",
        "Sẵn sàng thể lực & tinh thần cho các giải đấu quốc tế"
      ],
      img: "https://i.postimg.cc/0jW4yY8S/z7751230846872-353d2678129a009403d65063ebaafe8a.jpg"
    }
  ];

  return (
    <main className="pt-20 bg-black text-white min-h-screen font-sans selection:bg-brand-orange selection:text-black">
      <SEO
        title="HYROX Training — Mô Hình Fitness Race Quốc Tế | Active Fox"
        description="Lớp HYROX Training tại Active Fox: Mô hình rèn luyện chuẩn Fitness Race quốc tế kết hợp 4 trạm thể lực chức năng & chạy bộ xen kẽ."
        path="/bo-mon/hyrox"
      />

      {/* 1. HERO BANNER */}
      <section className="relative min-h-[85vh] flex flex-col justify-end pb-16 px-6 md:px-12 overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 z-0">
          <img
            src="https://i.postimg.cc/xTF49bdd/DSC07129.jpg"
            alt="HYROX Training"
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
            HYROX <span className="text-brand-orange">TRAINING</span>
          </h1>

          <p className="max-w-2xl text-lg md:text-xl text-neutral-300 font-light leading-relaxed mb-8 border-l-2 border-brand-orange pl-5">
            Mô hình rèn luyện chuẩn <strong className="text-white font-semibold">Fitness Race Quốc Tế</strong> — Kết hợp bài chạy xen kẽ <strong className="text-brand-orange font-semibold">4 Trạm Thể Lực Chức Năng</strong> (Sled Push, SkiErg, Burpee Broad Jump, Wall Balls).
          </p>

          <div className="flex flex-wrap items-center gap-4">
            <button
              onClick={() => openModal("HYROX Training")}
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
              <div className="text-2xl md:text-3xl font-monument font-bold text-white mb-1">60 PHÚT</div>
              <div className="text-xs text-neutral-400 font-medium">Thời lượng 1 ca tập HYROX</div>
            </div>
          </div>
          <div className="p-6 rounded-2xl bg-neutral-900/80 border border-white/10 flex flex-col justify-between">
            <Award className="w-6 h-6 text-brand-orange mb-4" />
            <div>
              <div className="text-2xl md:text-3xl font-monument font-bold text-white mb-1">WORLD CLASS</div>
              <div className="text-xs text-neutral-400 font-medium">Chuẩn giải đấu quốc tế</div>
            </div>
          </div>
          <div className="p-6 rounded-2xl bg-neutral-900/80 border border-white/10 flex flex-col justify-between">
            <Zap className="w-6 h-6 text-brand-orange mb-4" />
            <div>
              <div className="text-2xl md:text-3xl font-monument font-bold text-white mb-1">4 TRẠM CHÍNH</div>
              <div className="text-xs text-neutral-400 font-medium">Push, Pull, Jump, Carry</div>
            </div>
          </div>
          <div className="p-6 rounded-2xl bg-neutral-900/80 border border-white/10 flex flex-col justify-between">
            <Flame className="w-6 h-6 text-brand-orange mb-4" />
            <div>
              <div className="text-2xl md:text-3xl font-monument font-bold text-white mb-1">BỨT PHÁ PACE</div>
              <div className="text-xs text-neutral-400 font-medium">Đẩy cực đại giới hạn thể lực</div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. UNIFIED TEXT + IMAGE FEATURE BLOCKS */}
      <section className="py-24 px-6 md:px-12 bg-black border-b border-white/10">
        <div className="max-w-7xl mx-auto space-y-20">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <span className="text-brand-orange text-xs font-monument uppercase tracking-widest font-bold">MÔ HÌNH THỂ LỰC QUỐC TẾ</span>
            <h2 className="text-3xl md:text-5xl font-monument uppercase tracking-tight text-white">
              LỢI ÍCH NỔI BẬT <span className="text-brand-orange">HYROX TRAINING</span>
            </h2>
          </div>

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
            <span className="text-brand-orange text-xs font-monument uppercase tracking-widest font-bold">HLV PHỤ TRÁCH HYROX</span>
            <h2 className="text-3xl md:text-5xl font-monument uppercase tracking-tight text-white">
              ĐỘI NGŨ <span className="text-brand-orange">HLV HYROX</span>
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
              ƯU ĐÃI DÀNH CHO NGƯỜI MỚI
            </span>
            <h2 className="text-3xl md:text-5xl font-monument uppercase tracking-tight text-white leading-tight">
              TẬP THỬ HYROX <br/><span className="text-brand-orange">59K / BUỔI</span>
            </h2>
            <ul className="space-y-2 text-xs md:text-sm text-neutral-300 font-light">
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-brand-orange shrink-0" /> Trải nghiệm các trạm thể lực chuẩn HYROX quốc tế</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-brand-orange shrink-0" /> Đánh giá thể lực VO2 Max & tư vấn lộ trình thi đấu 1-1</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-brand-orange shrink-0" /> Trải nghiệm linh hoạt tại 2 chi nhánh Sala Q2 & Cao Thắng Q10</li>
            </ul>
          </div>

          <div className="w-full md:w-auto shrink-0 flex flex-col gap-4">
            <button
              onClick={() => openModal("HYROX Training")}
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
