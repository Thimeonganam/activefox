import { useRef } from "react";
import { Cpu, Sparkles, ArrowRight } from "lucide-react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SEO } from "./components/SEO";
import { useRegistration } from "./RegistrationContext";

gsap.registerPlugin(ScrollTrigger);

export default function HighTechTherapy() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { openModal } = useRegistration();

  const indiba = {
    id: "03",
    category: "HIGH-TECH",
    title: "FOXFLEX 448",
    subtitle: "Công nghệ Sóng RF - Tái Tạo Tế Bào",
    desc: "Sử dụng sóng tần số vô tuyến (Radio Frequency) ở ngưỡng 448 kHz được FDA chứng nhận. Công nghệ kích hoạt tái tạo mô từ cấp độ tế bào, vượt qua ranh giới của các bài phục hồi truyền thống.",
    note: "Indiba là công nghệ phục hồi cốt lõi của CLB Barcelona, đồng thời là bí quyết duy trì đỉnh cao của các huyền thoại như Leo Messi, Neymar Jr.",
    breakdowns: [
      {
        step: "PHA 1",
        name: "CÂN BẰNG SINH HỌC",
        detail: "Hoạt động ở mức năng lượng thấp, tần số 448 kHz sửa chữa màng tế bào, thúc đẩy trao đổi chất.",
        img: "https://images.unsplash.com/photo-1530497610245-94d3c16cda28?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80"
      },
      {
        step: "PHA 2",
        name: "VI TUẦN HOÀN",
        detail: "Mô bắt đầu tăng nhiệt nội sinh một cách dễ chịu, gia tăng lượng máu đến khu vực tổn thương.",
        img: "https://i.postimg.cc/rFZ5rhB0/image87-1024x576-1-285x150.png"
      },
      {
        step: "PHA 3",
        name: "TĂNG SINH NHIỆT",
        detail: "Phá vỡ các chèn ép sợi cơ lâu năm, làm mềm mô sẹo thể thao, giảm đau cực nhanh.",
        img: "https://i.postimg.cc/fWB9G2TF/a400d0c4563d20c9cf10cbeaa0bf238b.jpg"
      }
    ]
  };

  const emsculpt = {
    id: "04",
    category: "HIGH-TECH",
    title: "MAGAIR ELITE SCULPT+",
    subtitle: "Kích Hoạt & Căn Chỉnh Hình Thể",
    desc: "Hệ thống kép phối hợp công nghệ kiến tạo cơ bắp HIFEM và phục hồi nén khí tuần hoàn Normatec. Cỗ máy thay bạn luyện tập và chữa lành trong cùng một lúc.",
    note: "Công nghệ được siêu sao Cristiano Ronaldo và huyền thoại Novak Djokovic tin dùng thường xuyên.",
    breakdowns: [
      {
        step: "PHA A",
        name: "SÓNG ĐIỆN TỪ HIFEM",
        detail: "Tạo ra các cơn co thắt 'siêu tối đa' vượt xa khả năng tập luyện chủ động, kéo theo sự thay đổi cấu trúc mô: tăng mật độ cơ và đốt mỡ.",
        img: "https://i.postimg.cc/rsrNJ3vt/ace5fa80ba6864a15902657abae5d253.jpg"
      },
      {
        step: "PHA B",
        name: "NORMATEC COMPRESSION",
        detail: "Hệ thống nén khí mô phỏng chính xác xoa bóp bạch huyết. Các ống nén siết nhả nhịp nhàng đẩy máu tĩnh mạch chứa độc tố ngược về tim.",
        img: "https://i.postimg.cc/VvpM3vB5/2be669c25efc337c87404d2643dac88b.jpg"
      },
      {
        step: "PHA C",
        name: "TUẦN HOÀN CƠ BẮP",
        detail: "Sau liệu trình trên, cơ thể được giải phóng hoàn toàn cảm giác căng cứng. Kết cấu thần kinh cơ được làm dịu cực độ.",
        img: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80"
      }
    ]
  };

  useGSAP(() => {
    gsap.utils.toArray('.rc-fade-in').forEach((el: any) => {
      gsap.fromTo(el,
        { opacity: 0, y: 30 },
        {
          opacity: 1,
          y: 0,
          duration: 0.8,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 85%',
          }
        }
      );
    });
  }, { scope: containerRef });

  return (
    <main ref={containerRef} className="w-full bg-[#fdfbf9] text-[#1a100c] min-h-screen pt-24 pb-32 font-sans selection:bg-[#bd7a58] selection:text-white">
      <SEO 
        title="Phục Hồi Và Trị Liệu Công Nghệ Cao (Indiba & EMSculpt) | Active Fox"
        description="Dịch vụ phục hồi và trị liệu công nghệ cao Indiba 448kHz và EMSculpt HI-EMT tại Active Fox: Phục hồi tế bào sâu, chữa lành chấn thương gân cơ và kiến tạo vóc dáng săn chắc."
        path="/dich-vu/cong-nghe-cao"
      />
      
      {/* High-Tech Services Section */}
      <section className="py-16">
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-center mb-20 rc-fade-in">
            <span className="text-[#bd7a58] text-xs font-monument tracking-[0.3em] uppercase mb-4 block font-bold">
              HIGH-TECH SERVICES
            </span>
            <h1 className="text-3xl md:text-5xl font-monument uppercase tracking-tight text-[#2c1d11]">
              PHỤC HỒI VÀ TRỊ LIỆU CÔNG NGHỆ CAO
            </h1>
          </div>

          <div className="space-y-32">
            {/* Indiba Section */}
            <div id="indiba" className="flex flex-col lg:flex-row gap-12 lg:gap-20 rc-fade-in items-start">
              <div className="w-full lg:w-[45%]">
                <span className="inline-flex items-center gap-2 px-3 py-1 bg-[#ece8e1] rounded-full text-[10px] font-bold uppercase tracking-wider text-brand-orange mb-4">
                  <Cpu className="w-3.5 h-3.5" /> [ {indiba.id} // {indiba.category} ]
                </span>
                <h2 className="text-3xl md:text-5xl font-monument uppercase text-[#2c1d11] leading-none mb-2">
                  {indiba.title}
                </h2>
                <h3 className="text-lg md:text-xl font-seasons italic text-[#bd7a58] mb-6">
                  {indiba.subtitle}
                </h3>
                <p className="text-neutral-600 font-sans font-light leading-relaxed text-sm md:text-base mb-6">
                  {indiba.desc}
                </p>
                <div className="p-4 bg-[#ece8e1]/40 border-l-2 border-[#bd7a58] text-xs italic text-neutral-600 rounded-r-xl leading-relaxed mb-8 font-sans">
                  "{indiba.note}"
                </div>

                <button
                  onClick={() => openModal("Trị liệu Indiba FOXFLEX 448")}
                  className="px-7 py-3.5 bg-[#1a100c] hover:bg-[#bd7a58] text-white text-xs font-monument uppercase tracking-widest rounded-xl transition-all inline-flex items-center gap-2 font-bold active:scale-95"
                >
                  Trải nghiệm Indiba <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="w-full lg:w-[55%] grid grid-cols-1 gap-4">
                {indiba.breakdowns.map((bk, idx) => (
                  <div key={idx} className="flex items-center gap-5 p-5 bg-white text-black border border-neutral-200/80 shadow-md rounded-2xl">
                    <img src={bk.img} width={96} height={96} loading="lazy" decoding="async" className="w-24 h-24 rounded-xl object-cover grayscale shrink-0" crossOrigin="anonymous" referrerPolicy="no-referrer" alt={bk.name} />
                    <div>
                      <span className="text-brand-orange text-[10px] font-bold tracking-widest uppercase mb-1 block">
                        {bk.step}
                      </span>
                      <h4 className="font-monument text-sm text-[#2c1d11] uppercase mb-1">
                        {bk.name}
                      </h4>
                      <p className="text-xs text-neutral-600 font-sans font-light leading-relaxed">
                        {bk.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <hr className="border-neutral-200" />

            {/* EMSculpt Section */}
            <div id="emsculpt" className="flex flex-col lg:flex-row-reverse gap-12 lg:gap-20 rc-fade-in items-start">
              <div className="w-full lg:w-[45%]">
                <span className="inline-flex items-center gap-2 px-3 py-1 bg-[#ece8e1] rounded-full text-[10px] font-bold uppercase tracking-wider text-brand-orange mb-4">
                  <Sparkles className="w-3.5 h-3.5" /> [ {emsculpt.id} // {emsculpt.category} ]
                </span>
                <h2 className="text-3xl md:text-5xl font-monument uppercase text-[#2c1d11] leading-none mb-2">
                  {emsculpt.title}
                </h2>
                <h3 className="text-lg md:text-xl font-seasons italic text-[#bd7a58] mb-6">
                  {emsculpt.subtitle}
                </h3>
                <p className="text-neutral-600 font-sans font-light leading-relaxed text-sm md:text-base mb-6">
                  {emsculpt.desc}
                </p>
                <div className="p-4 bg-[#ece8e1]/40 border-l-2 border-[#bd7a58] text-xs italic text-neutral-600 rounded-r-xl leading-relaxed mb-8 font-sans">
                  "{emsculpt.note}"
                </div>

                <button
                  onClick={() => openModal("Trị liệu EMSculpt Magair Elite")}
                  className="px-7 py-3.5 bg-[#1a100c] hover:bg-[#bd7a58] text-white text-xs font-monument uppercase tracking-widest rounded-xl transition-all inline-flex items-center gap-2 font-bold active:scale-95"
                >
                  Trải nghiệm EMSculpt <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="w-full lg:w-[55%] grid grid-cols-1 gap-4">
                {emsculpt.breakdowns.map((bk, idx) => (
                  <div key={idx} className="flex items-center gap-5 p-5 bg-white text-black border border-neutral-200/80 shadow-md rounded-2xl">
                    <img src={bk.img} width={96} height={96} loading="lazy" decoding="async" className="w-24 h-24 rounded-xl object-cover grayscale shrink-0" crossOrigin="anonymous" referrerPolicy="no-referrer" alt={bk.name} />
                    <div>
                      <span className="text-brand-orange text-[10px] font-bold tracking-widest uppercase mb-1 block">
                        {bk.step}
                      </span>
                      <h4 className="font-monument text-sm text-[#2c1d11] uppercase mb-1">
                        {bk.name}
                      </h4>
                      <p className="text-xs text-neutral-600 font-sans font-light leading-relaxed">
                        {bk.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
