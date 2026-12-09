import React from "react";
import { Link } from "react-router-dom";
import { Flame, Clock, Users, Zap, CheckCircle2, ArrowRight, Activity, ShieldCheck } from "lucide-react";
import { SEO } from "./components/SEO";
import { useRegistration } from "./RegistrationContext";

export default function DoKhop() {
  const { openModal } = useRegistration();

  const coaches = [
    {
      name: "Roger",
      role: "Senior Recovery Coach",
      spec: "Cử Nhân Quản Lý TDTT & Vật Lý Trị Liệu • Chuyên Gia Phục Hồi Mobility",
      img: "/roger.jpg"
    },
    {
      name: "Master Alex",
      role: "Specialist Advisor",
      spec: "Chuyên Gia Nắn Chỉnh & Tối Ưu Biên Độ Khớp Vai, Hông, Cột Sống",
      img: "https://i.postimg.cc/J0v0cSmD/z7751230846798-e0477becc3f1e9c57d8a6358dbb24a35.jpg"
    }
  ];

  const pillars = [
    {
      step: "LỢI ÍCH 01",
      title: "GIẢI TỎA CĂNG CỨNG BÓ CƠ CHUYÊN SÂU",
      desc: "Giải phóng màng cơ (Myofascial Release) bị co rút do làm việc văn phòng sai tư thế hoặc vận động thể thao cường độ cao kéo dài, khôi phục độ đàn hồi cơ bắp.",
      bullets: [
        "Triệt tiêu các điểm nút đau (Trigger Points) trên bó cơ",
        "Giải tỏa tức thì tình trạng căng mỏi vai cổ & thắt lưng",
        "Tăng tuần hoàn máu nuôi dưỡng dải cơ bắp"
      ],
      img: "https://i.postimg.cc/zBVVTK86/DSC00751-(1).jpg"
    },
    {
      step: "LỢI ÍCH 02",
      title: "MỞ RỘNG BIÊN ĐỘ VẬN ĐỘNG Ổ KHỚP",
      desc: "Kỹ thuật giải nén & nắn chỉnh giúp phục hồi tầm vận động tối đa cho ổ khớp vai, khớp hông, gối và cột sống. Giúp bạn chuyển động linh hoạt và nhẹ nhàng hơn.",
      bullets: [
        "Mở rộng biên độ xoay khớp vai & xoay hông chuẩn",
        "Cải thiện độ gập cổ chân & tính linh hoạt khớp gối",
        "Tăng chiều sâu chuyển động khi gánh tạ / chạy bộ"
      ],
      img: "https://i.postimg.cc/9Xk1ZQ5D/DSC06431.jpg"
    },
    {
      step: "LỢI ÍCH 03",
      title: "PHÒNG NGỪA CHẤN THƯƠNG TÍCH LŨY",
      desc: "Hệ cơ khớp linh hoạt là lá chắn bảo vệ bạn khỏi các rủi ro lệch đĩa đệm, rách cơ hoặc viêm gân tích tụ khi duy trì lịch tập nặng hoặc tập thể thao.",
      bullets: [
        "Bảo vệ các đầu khớp khỏi áp lực chèn ép quá tải",
        "Định hình lại tư thế cột sống & khung chậu tự nhiên",
        "Rút ngắn thời gian phục hồi sau các buổi tập tạ nặng"
      ],
      img: "https://i.postimg.cc/k47ZzJzN/z7751230846876-0bf177f1917ee91d81bfca6260a95e26.jpg"
    }
  ];

  return (
    <main className="pt-20 bg-black text-white min-h-screen font-sans selection:bg-brand-orange selection:text-black">
      <SEO
        title="Độ Khớp — Phục Hồi Biên Độ & Giải Tỏa Bó Cơ | Active Fox"
        description="Lớp Độ Khớp tại Active Fox: Giải tỏa căng cứng bó cơ, phục hồi biên độ linh hoạt khớp gối, vai, hông, cột sống và phòng ngừa chấn thương hiệu quả."
        path="/bo-mon/do-khop"
      />

      {/* 1. HERO BANNER */}
      <section className="relative min-h-[85vh] flex flex-col justify-end pb-16 px-6 md:px-12 overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 z-0">
          <img
            src="https://i.postimg.cc/zBVVTK86/DSC00751-(1).jpg"
            alt="Độ Khớp"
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
            ĐỘ <span className="text-brand-orange">KHỚP</span>
          </h1>

          <p className="max-w-2xl text-lg md:text-xl text-neutral-300 font-light leading-relaxed mb-8 border-l-2 border-brand-orange pl-5">
            Lớp tập giải tỏa chuyên sâu — <strong className="text-white font-semibold">Giải tỏa căng cứng bó cơ</strong>, khôi phục biên độ vận động linh hoạt của <strong className="text-brand-orange font-semibold">Khớp Gối, Vai, Hông & Cột Sống</strong>, giúp triệt tiêu đau mỏi và phòng ngừa chấn thương.
          </p>

          <div className="flex flex-wrap items-center gap-4">
            <button
              onClick={() => openModal("Độ Khớp - Phục Hồi Biên Độ Khớp & Giải Bó Cơ")}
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
              <div className="text-xs text-neutral-400 font-medium">Thời lượng 1 buổi giải tỏa</div>
            </div>
          </div>
          <div className="p-6 rounded-2xl bg-neutral-900/80 border border-white/10 flex flex-col justify-between">
            <Users className="w-6 h-6 text-brand-orange mb-4" />
            <div>
              <div className="text-2xl md:text-3xl font-monument font-bold text-white mb-1">MOBILITY</div>
              <div className="text-xs text-neutral-400 font-medium">Tập trung giải tỏa bó cơ</div>
            </div>
          </div>
          <div className="p-6 rounded-2xl bg-neutral-900/80 border border-white/10 flex flex-col justify-between">
            <Zap className="w-6 h-6 text-brand-orange mb-4" />
            <div>
              <div className="text-2xl md:text-3xl font-monument font-bold text-white mb-1">MỞ BIÊN ĐỘ</div>
              <div className="text-xs text-neutral-400 font-medium">Vai, Hông, Gối, Cột Sống</div>
            </div>
          </div>
          <div className="p-6 rounded-2xl bg-neutral-900/80 border border-white/10 flex flex-col justify-between">
            <Flame className="w-6 h-6 text-brand-orange mb-4" />
            <div>
              <div className="text-2xl md:text-3xl font-monument font-bold text-white mb-1">NGỪA CHẤN THƯƠNG</div>
              <div className="text-xs text-neutral-400 font-medium">Bảo vệ hệ xương khớp</div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. UNIFIED TEXT + IMAGE FEATURE BLOCKS */}
      <section className="py-24 px-6 md:px-12 bg-black border-b border-white/10">
        <div className="max-w-7xl mx-auto space-y-20">
          <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
            <span className="text-brand-orange text-xs font-monument uppercase tracking-widest font-bold">LỢI ÍCH CHUYÊN SÂU</span>
            <h2 className="text-3xl md:text-5xl font-monument uppercase tracking-tight text-white">
              LỢI ÍCH NỔI BẬT <span className="text-brand-orange">ĐỘ KHỚP</span>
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
            <span className="text-brand-orange text-xs font-monument uppercase tracking-widest font-bold">HLV PHỤ TRÁCH ĐỘ KHỚP</span>
            <h2 className="text-3xl md:text-5xl font-monument uppercase tracking-tight text-white">
              ĐỘI NGŨ <span className="text-brand-orange">HLV ĐỘ KHỚP</span>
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
              TẬP THỬ ĐỘ KHỚP <br/><span className="text-brand-orange">59K / BUỔI</span>
            </h2>
            <ul className="space-y-2 text-xs md:text-sm text-neutral-300 font-light">
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-brand-orange shrink-0" /> Giải tỏa căng cứng bó cơ & trị liệu đau mỏi vai cổ ngay ca đầu</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-brand-orange shrink-0" /> HLV nắn chỉnh và kiểm tra biên độ linh hoạt ổ khớp 1-1</li>
              <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-brand-orange shrink-0" /> Trải nghiệm linh hoạt tại 2 chi nhánh Sala Q2 & Cao Thắng Q10</li>
            </ul>
          </div>

          <div className="w-full md:w-auto shrink-0 flex flex-col gap-4">
            <button
              onClick={() => openModal("Độ Khớp - Phục Hồi Biên Độ Khớp & Giải Bó Cơ")}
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
