import { useRef } from "react";
import { Sparkles, TrendingUp, Bone, Timer, HeartPulse, Gamepad2, Dumbbell, Zap, Swords, Shield, ArrowRight, MapPin, Users, Trees, Stethoscope, CheckCircle2 } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { SEO } from "./components/SEO";
import { useRegistration } from "./RegistrationContext";

gsap.registerPlugin(ScrollTrigger);

// Tông xanh chủ đạo theo bộ nhận diện chiến dịch Next Gen Foundation
const BLUE = "#1878d1";
const BLUE_DEEP = "#0d5cab";
const SLATE = "#14243a"; // màu chữ tiêu đề trên nền sáng

export default function NextGenFoundation() {
  return (
    <main className="pt-20 bg-white">
      <SEO
        title="Next Gen Foundation — Phát triển thể chất cho trẻ 11-17 tuổi | Active Fox"
        description="Chương trình 12 tuần phát triển thể chất toàn diện cho trẻ 11-17 tuổi theo khung huấn luyện S.T.A.R.S: 36 buổi coaching 1:1, 12 buổi vận động nhóm, outdoor bootcamp và tư vấn dinh dưỡng cùng chuyên gia tại Active Fox."
        path="/bo-mon/next-gen-foundation"
      />
      <NGFHero />
      <NGFStars />
      <NGFRoadmap />
      <NGFPackage />
      <NGFLocations />
    </main>
  );
}

function NGFHero() {
  const ref = useRef<HTMLDivElement>(null);
  const { openModal } = useRegistration();

  useGSAP(() => {
    gsap.fromTo(".ngf-hero-el", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.8, stagger: 0.08, ease: "power3.out" });
  }, { scope: ref });

  const stats = [
    { icon: TrendingUp, value: "80%", label: "Chiều cao trưởng thành", sub: "được quyết định trước tuổi 18" },
    { icon: Bone, value: "90%", label: "Khối lượng xương đỉnh", sub: "được tích lũy trước tuổi 18 - 20" },
    { icon: Timer, value: "2-4", label: "Năm cửa sổ tăng trưởng", sub: "sau dậy thì, tốc độ phát triển giảm đáng kể" },
    { icon: HeartPulse, value: "60'", label: "Vận động mỗi ngày", sub: "khuyến nghị từ WHO để phát triển toàn diện" },
  ];

  return (
    <section ref={ref} className="relative overflow-hidden" style={{ background: `linear-gradient(160deg, ${BLUE} 0%, ${BLUE_DEEP} 100%)` }}>
      <div className="max-w-7xl mx-auto px-6 lg:px-12 py-20 md:py-28 relative z-10">
        <div className="flex flex-col lg:flex-row gap-14 lg:gap-20 items-center">
          {/* Copy */}
          <div className="lg:w-3/5">
            <div className="ngf-hero-el inline-flex items-center gap-2 bg-white/15 border border-white/25 text-white text-[10px] md:text-xs font-monument uppercase tracking-[0.3em] px-4 py-2 rounded-full mb-8">
              <Sparkles className="w-3.5 h-3.5" /> Chương trình dành cho trẻ 11 - 17 tuổi
            </div>
            <h1 className="ngf-hero-el text-5xl md:text-7xl font-black uppercase text-white leading-[0.95] tracking-tighter mb-6">
              Next Gen<br />Foundation
            </h1>
            <div className="ngf-hero-el inline-block bg-brand-orange text-white font-monument uppercase tracking-wide text-sm md:text-base px-5 py-2.5 rounded-xl -rotate-1 shadow-lg mb-8">
              11 - 17 tuổi: thời điểm vàng để trẻ phát triển thể chất toàn diện
            </div>
            <p className="ngf-hero-el text-white/85 text-base md:text-lg font-sans font-light leading-relaxed max-w-xl mb-10">
              Hành trình 12 tuần xây dựng nền tảng cơ bắp và thể chất vững chắc trong giai đoạn
              dậy thì của trẻ — chiến lược chủ động, bền vững giúp giảm thiểu nguy cơ béo phì ở
              tuổi trưởng thành và mở khóa tối đa tiềm năng vận động.
            </p>
            <div className="ngf-hero-el flex flex-wrap gap-4">
              <button
                onClick={() => openModal("Next Gen Foundation")}
                className="px-8 py-4 bg-brand-orange hover:bg-white hover:text-black text-white text-xs font-monument tracking-widest uppercase rounded-full transition-all duration-300 flex items-center gap-2"
              >
                Đăng ký ngay <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#ngf-package"
                className="px-8 py-4 bg-white/10 hover:bg-white hover:text-black border border-white/25 text-white text-xs font-monument tracking-widest uppercase rounded-full transition-all duration-300"
              >
                Xem gói 12 tuần
              </a>
            </div>
          </div>

          {/* Visual */}
          <div className="lg:w-2/5 ngf-hero-el">
            <img
              src="/KID/hero.webp"
              alt="Next Gen Foundation — 11-17 tuổi thời điểm vàng phát triển thể chất toàn diện"
              className="w-full max-w-md mx-auto rounded-[2rem] shadow-[0_30px_60px_rgba(0,0,0,0.35)]"
              loading="eager"
            />
          </div>
        </div>

        {/* Science stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 mt-16 md:mt-20">
          {stats.map((s, i) => {
            const Icon = s.icon;
            return (
              <div key={i} className="ngf-hero-el bg-white/10 backdrop-blur border border-white/15 rounded-2xl p-5 md:p-6">
                <Icon className="w-6 h-6 text-white/70 mb-4" />
                <div className="text-4xl md:text-5xl font-black text-white tracking-tight mb-1">{s.value}</div>
                <div className="text-white font-bold text-xs md:text-sm uppercase tracking-wide">{s.label}</div>
                <div className="text-white/65 text-[11px] md:text-xs font-sans font-light mt-1 leading-snug">{s.sub}</div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function NGFStars() {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    gsap.fromTo(".ngf-star-item", { opacity: 0, x: -20 }, { opacity: 1, x: 0, duration: 0.6, stagger: 0.1, ease: "power2.out", scrollTrigger: { trigger: ref.current, start: "top 80%" } });
    gsap.fromTo(".ngf-star-img", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.8, ease: "power2.out", scrollTrigger: { trigger: ref.current, start: "top 80%" } });
  }, { scope: ref });

  const stars = [
    { letter: "S", color: "bg-green-600", title: "Structure", desc: "Kỹ năng vận động cơ bản qua trò chơi", icon: Gamepad2 },
    { letter: "T", color: "bg-blue-700", title: "Technique", desc: "Kỹ thuật chuyển động: Squat, Push-up, Lunge", icon: Dumbbell },
    { letter: "A", color: "bg-amber-500", title: "Agility", desc: "Tối đa tiềm năng: Tốc độ, Sức mạnh, Phản xạ", icon: Zap },
    { letter: "R", color: "bg-purple-600", title: "Reaction", desc: "Thích nghi môi trường cạnh tranh, trò chơi", icon: Swords },
    { letter: "S", color: "bg-brand-orange", title: "Sport-Specific", desc: "Huấn luyện đặc thù và phòng ngừa chấn thương", icon: Shield },
  ];

  return (
    <section ref={ref} className="py-24 bg-white border-t border-neutral-100">
      <div className="max-w-7xl mx-auto px-6 lg:px-12 flex flex-col lg:flex-row gap-14 lg:gap-20 items-center">
        <div className="lg:w-1/2">
          <h2 className="ngf-star-item font-bold uppercase tracking-[0.3em] text-xs md:text-sm mb-4 flex items-center gap-3" style={{ color: BLUE }}>
            <Sparkles className="w-4 h-4" /> Khung huấn luyện khoa học
          </h2>
          <div className="ngf-star-item text-5xl md:text-7xl font-black uppercase tracking-tighter mb-6" style={{ color: SLATE }}>S.T.A.R.S</div>
          <p className="ngf-star-item text-neutral-600 font-sans font-light leading-relaxed mb-4 max-w-lg">
            Phát triển sức mạnh, tốc độ, phản xạ và kỹ năng vận động thông qua lộ trình khoa học,
            xây dựng nền tảng thể chất vững chắc cho tương lai.
          </p>
          <p className="ngf-star-item text-neutral-400 text-xs font-sans italic mb-10 max-w-lg">
            Tham chiếu từ nghiên cứu "Stand Up to Childhood Obesity: How Fitness Pros Can Impact the Future" — Maria Luque, PhD.
          </p>

          <div className="space-y-4">
            {stars.map((s, i) => {
              const Icon = s.icon;
              return (
                <div key={i} className="ngf-star-item flex items-center gap-5 bg-[#f7f9fc] border border-neutral-200/70 rounded-2xl p-4 md:p-5 hover:border-[#1878d1]/40 hover:shadow-[0_10px_30px_rgba(24,120,209,0.08)] transition-all">
                  <div className={`w-12 h-12 md:w-14 md:h-14 ${s.color} rounded-full flex items-center justify-center text-white font-black text-xl md:text-2xl flex-shrink-0`}>
                    {s.letter}
                  </div>
                  <div className="flex-grow">
                    <div className="font-black uppercase tracking-wide text-lg md:text-xl" style={{ color: SLATE }}>{s.title}</div>
                    <div className="text-neutral-500 text-sm font-sans font-light">{s.desc}</div>
                  </div>
                  <Icon className="w-6 h-6 text-neutral-300 hidden md:block" />
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:w-1/2 ngf-star-img">
          <img
            src="/KID/stars.webp"
            alt="Mô hình phát triển thể chất trẻ em theo khung huấn luyện S.T.A.R.S"
            className="w-full max-w-md mx-auto rounded-[2rem] border border-neutral-200/70 shadow-[0_25px_50px_rgba(0,0,0,0.08)]"
            loading="lazy"
          />
        </div>
      </div>
    </section>
  );
}

function NGFRoadmap() {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    gsap.fromTo(".ngf-phase", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.15, ease: "power2.out", scrollTrigger: { trigger: ref.current, start: "top 80%" } });
  }, { scope: ref });

  const phases = [
    { tag: "MOVE", color: "bg-blue-700", title: "Khơi mở tiềm năng vận động", desc: "Xây dựng nền tảng chuyển động và hình thành thói quen vận động tích cực." },
    { tag: "GROW", color: "bg-green-600", title: "Phát triển thể chất toàn diện", desc: "Nâng cao sức mạnh, tốc độ, khả năng phối hợp và sự tự tin." },
    { tag: "THRIVE", color: "bg-brand-orange", title: "Bứt phá hiệu suất vận động", desc: "Sẵn sàng cho thể thao, thử thách bản thân và phát triển lâu dài." },
  ];

  return (
    <section ref={ref} className="py-24 bg-[#f7f9fc] border-t border-neutral-100">
      <div className="max-w-7xl mx-auto px-6 lg:px-12">
        <h2 className="ngf-phase font-bold uppercase tracking-[0.3em] text-xs md:text-sm mb-4 flex items-center gap-3" style={{ color: BLUE }}>
          <TrendingUp className="w-4 h-4" /> Lộ trình vận động theo từng giai đoạn phát triển
        </h2>
        <div className="ngf-phase text-4xl md:text-6xl font-black uppercase tracking-tighter mb-14" style={{ color: SLATE }}>
          Move → Grow → Thrive
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {phases.map((p, i) => (
            <div key={i} className="ngf-phase relative bg-white border border-neutral-200/70 rounded-3xl p-8 md:p-10 overflow-hidden group hover:border-[#1878d1]/40 hover:shadow-[0_20px_40px_rgba(24,120,209,0.08)] transition-all">
              <div className="text-[7rem] font-black text-neutral-100 absolute -top-6 -right-2 pointer-events-none select-none">{i + 1}</div>
              <span className={`inline-block ${p.color} text-white font-black uppercase tracking-widest text-sm px-4 py-1.5 rounded-lg mb-6 relative z-10`}>{p.tag}</span>
              <h3 className="font-black uppercase tracking-tight text-xl md:text-2xl mb-4 leading-tight relative z-10" style={{ color: SLATE }}>{p.title}</h3>
              <p className="text-neutral-500 font-sans font-light text-sm leading-relaxed relative z-10">{p.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function NGFPackage() {
  const ref = useRef<HTMLDivElement>(null);
  const { openModal } = useRegistration();

  useGSAP(() => {
    gsap.fromTo(".ngf-pkg", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.1, ease: "power2.out", scrollTrigger: { trigger: ref.current, start: "top 80%" } });
  }, { scope: ref });

  const items = [
    { num: "36", unit: "session", title: "Coaching 1:1", desc: "Cá nhân hóa theo thể trạng và mục tiêu của trẻ", icon: Users },
    { num: "12", unit: "session", title: "Vận động nhóm", desc: "Rèn luyện kỹ năng và tinh thần đồng đội", icon: HeartPulse },
    { num: "01", unit: "buổi", title: "Outdoor Bootcamp", desc: "Trải nghiệm vận động thực tế ngoài trời", icon: Trees },
    { num: "03", unit: "buổi", title: "Tư vấn cùng chuyên gia", desc: "Dinh dưỡng và định hướng phát triển toàn diện", icon: Stethoscope },
  ];

  return (
    <section id="ngf-package" ref={ref} className="py-24 relative overflow-hidden" style={{ background: `linear-gradient(200deg, ${BLUE} 0%, ${BLUE_DEEP} 100%)` }}>
      <div className="max-w-7xl mx-auto px-6 lg:px-12 relative z-10">
        <div className="flex flex-col lg:flex-row gap-14 lg:gap-20 items-center">
          <div className="lg:w-3/5">
            <h2 className="ngf-pkg text-white/80 font-bold uppercase tracking-[0.3em] text-xs md:text-sm mb-4">
              Đầu tư cho tương lai thể chất của trẻ
            </h2>
            <div className="ngf-pkg text-4xl md:text-6xl font-black uppercase tracking-tighter text-white mb-3">
              Trọn vẹn hành trình <span className="text-brand-orange">12 tuần</span>
            </div>
            <div className="ngf-pkg text-white text-2xl md:text-4xl font-black tracking-tight mb-12">
              35.400.000<span className="text-base md:text-xl align-top ml-1">VNĐ</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {items.map((it, i) => {
                const Icon = it.icon;
                return (
                  <div key={i} className="ngf-pkg bg-white/10 backdrop-blur border border-white/15 rounded-2xl p-6">
                    <div className="flex items-baseline gap-2 mb-2">
                      <span className="text-5xl font-black text-white tracking-tight">{it.num}</span>
                      <span className="text-white/60 uppercase tracking-widest text-[10px] font-bold">{it.unit}</span>
                    </div>
                    <div className="text-white font-black uppercase tracking-wide text-base mb-1.5 flex items-center gap-2">
                      <Icon className="w-4 h-4 text-white/60" /> {it.title}
                    </div>
                    <p className="text-white/65 text-xs font-sans font-light leading-relaxed">{it.desc}</p>
                  </div>
                );
              })}
            </div>

            <button
              onClick={() => openModal("Next Gen Foundation")}
              className="ngf-pkg mt-10 px-10 py-4 bg-brand-orange hover:bg-white hover:text-black text-white text-xs font-monument tracking-widest uppercase rounded-full transition-all duration-300 flex items-center gap-2"
            >
              Đăng ký tham gia ngay <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="lg:w-2/5 ngf-pkg">
            <img
              src="/KID/package.webp"
              alt="Gói Next Gen Foundation 12 tuần: 36 session coaching 1:1, 12 session vận động nhóm, outdoor bootcamp và tư vấn chuyên gia"
              className="w-full max-w-md mx-auto rounded-[2rem] shadow-[0_30px_60px_rgba(0,0,0,0.35)]"
              loading="lazy"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function NGFLocations() {
  const ref = useRef<HTMLDivElement>(null);
  const { openModal } = useRegistration();

  useGSAP(() => {
    gsap.fromTo(".ngf-loc", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.1, ease: "power2.out", scrollTrigger: { trigger: ref.current, start: "top 85%" } });
  }, { scope: ref });

  const locations = [
    { name: "Active Fox Cao Thắng", address: "175B Cao Thắng, P. Hoà Hưng, TP. HCM" },
    { name: "Active Fox Sala", address: "62 Hoàng Thế Thiện, P. An Khánh, TP. HCM" },
  ];

  const benefits = [
    "Giai đoạn 11-17 tuổi là cửa sổ vàng phát triển chiều cao và mật độ xương",
    "HLV được đào tạo chuyên biệt về huấn luyện thể chất lứa tuổi thanh thiếu niên",
    "Phòng ngừa chấn thương và xây dựng thói quen vận động trọn đời",
  ];

  return (
    <section ref={ref} className="py-24 bg-white border-t border-neutral-100">
      <div className="max-w-7xl mx-auto px-6 lg:px-12">
        <div className="flex flex-col lg:flex-row gap-12 items-start">
          <div className="lg:w-1/2">
            <h2 className="ngf-loc text-3xl md:text-5xl font-black uppercase tracking-tighter mb-8 leading-tight" style={{ color: SLATE }}>
              Đồng hành cùng con,<br />bắt đầu <span style={{ color: BLUE }}>hôm nay</span>
            </h2>
            <ul className="space-y-4 mb-10">
              {benefits.map((b, i) => (
                <li key={i} className="ngf-loc flex items-start gap-3 text-neutral-600 font-sans font-light text-sm md:text-base leading-relaxed">
                  <CheckCircle2 className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: BLUE }} /> {b}
                </li>
              ))}
            </ul>
            <button
              onClick={() => openModal("Next Gen Foundation")}
              className="ngf-loc px-10 py-4 text-white text-xs font-monument tracking-widest uppercase rounded-full transition-all duration-300 hover:brightness-110"
              style={{ background: BLUE }}
            >
              Đăng ký tư vấn miễn phí
            </button>
          </div>

          <div className="lg:w-1/2 w-full space-y-5">
            {locations.map((l, i) => (
              <div key={i} className="ngf-loc bg-[#f7f9fc] border border-neutral-200/70 rounded-2xl p-6 md:p-8 flex items-start gap-5">
                <div className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: `${BLUE}1a` }}>
                  <MapPin className="w-5 h-5" style={{ color: BLUE }} />
                </div>
                <div>
                  <div className="font-black uppercase tracking-wide text-lg mb-1" style={{ color: SLATE }}>{l.name}</div>
                  <div className="text-neutral-500 font-sans font-light text-sm">{l.address}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
