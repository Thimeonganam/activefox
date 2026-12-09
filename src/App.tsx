import { useRef, useEffect, useState } from "react";
import { CheckCircle2, Users, Flame, Activity, Footprints, Wind, Heart, Zap, Shield, Target, HeartPulse, Dumbbell, Timer, Infinity as InfinityIcon, Medal, MoveRight, ArrowRight, Gauge, Anchor, ChevronRight, Play, Menu, X, Phone, MessageCircle } from "lucide-react";
import { BrowserRouter, Routes, Route, Link, useLocation, useNavigate } from "react-router-dom";
import { HelmetProvider, Helmet } from "react-helmet-async";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import Home from "./Home";
import Coaching from "./Coaching";
import Recovery from "./Recovery";
import Schedule from "./Schedule";

import FoxStrength from "./FoxStrength";
import FoxRun from "./FoxRun";
import DoKhop from "./DoKhop";
import HybridTraining from "./HybridTraining";
import HyroxClass from "./HyroxClass";
import NextGenFoundation from "./NextGenFoundation";
import DichVu from "./DichVu";
import GroupTraining from "./GroupTraining";
import FoxmateChat from "./components/FoxmateChat";
import PrivacyPolicy from "./PrivacyPolicy";
import GymService from "./GymService";
import MassageTherapy from "./MassageTherapy";
import IceBath from "./IceBath";
import HighTechTherapy from "./HighTechTherapy";
import { RegistrationProvider, useRegistration } from "./RegistrationContext";
import CMS from "./cms/CMS";
import Blog from "./Blog";
import BlogPost from "./BlogPost";

import SportsMassageLP from "./landing/SportsMassageLP";
import DoKhopLP from "./landing/DoKhopLP";
import FoxRunLP from "./landing/FoxRunLP";
import HyroxLP from "./landing/HyroxLP";
import GymLP from "./landing/GymLP";
import FoxActivateLP from "./landing/FoxActivateLP";
import OnlineCheckoutDemo from "./OnlineCheckoutDemo";

gsap.registerPlugin(ScrollTrigger);

export default function App() {
  return (
    <HelmetProvider>
      <BrowserRouter>
        <RegistrationProvider>
          <AppContent />
        </RegistrationProvider>
      </BrowserRouter>
    </HelmetProvider>
  );
}

function AppContent() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const overlayRef = useRef<HTMLDivElement>(null);
  const foxRef = useRef<HTMLImageElement>(null);
  const isAnimating = useRef(false);

  const LOGO_URL = "https://i.postimg.cc/Hx3dJ54h/Noi-dung-doan-van-ban-cua-ban-(9).png";

  // Handle manual back/forward navigation or initial load scroll
  useEffect(() => {
    if (!isAnimating.current) {
      window.scrollTo(0, 0);
    }
  }, [pathname]);

  // Trigger GA4 pageview on path change for Single Page Application routing
  useEffect(() => {
    if (typeof (window as any).gtag === 'function') {
      (window as any).gtag('config', 'G-5RENEC0CSB', {
        page_path: pathname + window.location.search
      });
    }
  }, [pathname]);

  // Intercept all internal clicks for page transition
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;

      const target = (e.target as Element).closest('a');
      if (target && target.href && target.target !== '_blank') {
        const url = new URL(target.href);
        if (url.origin === window.location.origin) {
          if (url.pathname === pathname) return;

          e.preventDefault();
          e.stopPropagation();

          // Disable custom transition on mobile/tablet to improve performance
          if (window.innerWidth < 1024) {
             navigate(url.pathname + url.search + url.hash);
             return;
          }

          // Skip global fox transition when navigating to /tri-lieu, /dich-vu/*, or /mua-goi-online
          if (url.pathname === '/tri-lieu' || url.pathname.includes('/dich-vu/') || url.pathname.startsWith('/mua-goi-online')) {
             navigate(url.pathname + url.search + url.hash);
             return;
          }

          if (isAnimating.current) return;
          isAnimating.current = true;

          const tl = gsap.timeline({
            onComplete: () => {
              navigate(url.pathname + url.search + url.hash);
              
              // Wait a tiny bit for render, then scroll and animate out
              setTimeout(() => {
                window.scrollTo(0, 0);
                gsap.to(overlayRef.current, {
                  xPercent: 100,
                  duration: 0.8,
                  ease: "power3.inOut",
                  onComplete: () => {
                    gsap.set(overlayRef.current, { xPercent: -100 });
                    isAnimating.current = false;
                  }
                });
              }, 50);
            }
          });

          // Reset Start Positions
          gsap.set(overlayRef.current, { xPercent: -100 });
          gsap.set(foxRef.current, { x: "-20vw", opacity: 1 });

          // 1. Fox swishes across
          tl.to(foxRef.current, {
            x: "120vw",
            duration: 0.7,
            ease: "power2.inOut"
          });

          // 2. Orange bar sweeps in
          tl.to(overlayRef.current, {
            xPercent: 0,
            duration: 0.6,
            ease: "power3.inOut"
          }, "-=0.3"); // Overlaps with the fox leaving
        }
      }
    };

    document.addEventListener('click', handleClick, { capture: true });
    return () => document.removeEventListener('click', handleClick, { capture: true });
  }, [navigate, pathname]);

  return (
    <div className={`selection:bg-[#FF6129] selection:text-white min-h-screen overflow-x-clip font-sans ${pathname.startsWith('/mua-goi-online') ? 'bg-white text-black' : 'bg-black text-white'}`}>
      
      {/* PAGE TRANSITION OVERLAY */}
      <div 
        ref={overlayRef} 
        className="fixed inset-0 z-[9999] bg-brand-orange pointer-events-none flex items-center justify-center hidden lg:flex"
        style={{ transform: 'translateX(-100%)' }}
      >
        <span className="text-4xl md:text-6xl font-black uppercase text-black italic tracking-tighter">
          Active Fox
        </span>
      </div>

      <img 
        ref={foxRef}
        src={LOGO_URL}
        className="fixed top-1/2 -translate-y-1/2 left-0 z-[10000] h-24 md:h-32 object-contain pointer-events-none drop-shadow-2xl opacity-0 hidden lg:block"
        style={{ transform: 'translateX(-20vw)' }}
        alt="Fox Transition"
      />

      {!pathname.startsWith('/landing/') && !pathname.startsWith('/cms') && !pathname.startsWith('/mua-goi-online') && <Nav LOGO_URL={LOGO_URL} />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/bo-mon/fox-strength" element={<FoxStrength />} />
        <Route path="/bo-mon/fox-run" element={<FoxRun />} />
        <Route path="/bo-mon/do-khop" element={<DoKhop />} />
        <Route path="/bo-mon/hybrid-training" element={<HybridTraining />} />
        <Route path="/bo-mon/hyrox" element={<HyroxClass />} />
        <Route path="/bo-mon/next-gen-foundation" element={<NextGenFoundation />} />
        <Route path="/dich-vu" element={<DichVu />} />
        <Route path="/dich-vu/group-training" element={<GroupTraining />} />
        <Route path="/dich-vu/gym" element={<GymService />} />
        <Route path="/huan-luyen-vien" element={<Coaching />} />
        <Route path="/tri-lieu" element={<Recovery />} />
        <Route path="/dich-vu/massage-tri-lieu" element={<MassageTherapy />} />
        <Route path="/dich-vu/ice-bath" element={<IceBath />} />
        <Route path="/dich-vu/cong-nghe-cao" element={<HighTechTherapy />} />
        <Route path="/lich-tap" element={<Schedule />} />
        <Route path="/chinh-sach-bao-mat" element={<PrivacyPolicy />} />
        <Route path="/blog" element={<Blog />} />
        <Route path="/blog/:slug" element={<BlogPost />} />
        <Route path="/cms/*" element={<CMS />} />
        <Route path="/mua-goi-online" element={<OnlineCheckoutDemo />} />
        
        {/* LANDING PAGES FOR ADVERTISING */}
        <Route path="/landing/sports-massage" element={<SportsMassageLP />} />
        <Route path="/landing/do-khop" element={<DoKhopLP />} />
        <Route path="/landing/fox-run" element={<FoxRunLP />} />
        <Route path="/landing/hyrox" element={<HyroxLP />} />
        <Route path="/landing/gym" element={<GymLP />} />
        <Route path="/landing/fox-activate" element={<FoxActivateLP />} />
      </Routes>
      {!pathname.startsWith('/landing/') && !pathname.startsWith('/mua-goi-online') && <Footer />}
      {!pathname.startsWith('/landing/') && !pathname.startsWith('/cms') && !pathname.startsWith('/mua-goi-online') && <FloatingContact />}
      {/* Chat tư vấn FoxMate: chỉ hiện khi build có VITE_FOXMATE_WEBCHAT=on (xem docs/foxmate-web-chat.md). */}
      {!pathname.startsWith('/landing/') && !pathname.startsWith('/cms') && !pathname.startsWith('/mua-goi-online') && <FoxmateChat />}

    </div>
  );
}

function FloatingContact() {
  return (
    <div className="fixed bottom-4 right-4 md:bottom-6 md:right-6 z-[120] flex flex-row items-center gap-2.5 md:gap-3 bg-black/60 backdrop-blur-md p-2 rounded-full border border-white/10 shadow-2xl">
      {/* Messenger Official Icon */}
      <a
        href="https://m.me/activefox.vn"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Messenger Active Fox"
        className="w-9 h-9 md:w-10 md:h-10 rounded-full bg-gradient-to-tr from-[#0066FF] via-[#A033FF] to-[#FF5252] text-white flex items-center justify-center shadow-lg hover:scale-105 transition-transform shrink-0"
      >
        <svg className="w-5 h-5 fill-white" viewBox="0 0 24 24">
          <path d="M12 2C6.477 2 2 6.145 2 11.258c0 2.91 1.455 5.518 3.735 7.228V22l3.376-1.854c.915.254 1.884.392 2.889.392 5.523 0 10-4.145 10-9.258C22 6.145 17.523 2 12 2zm1.2 12.35l-2.55-2.73-4.95 2.73 5.45-5.78 2.6 2.73 4.9-2.73-5.45 5.78z"/>
        </svg>
      </a>

      {/* Zalo Official App Icon */}
      <a
        href="https://zalo.me/0377823856"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat Zalo với Active Fox"
        className="w-9 h-9 md:w-10 md:h-10 rounded-full overflow-hidden flex items-center justify-center shadow-lg hover:scale-105 transition-transform shrink-0"
      >
        <svg className="w-full h-full" viewBox="0 0 100 100" fill="none">
          <rect width="100" height="100" rx="24" fill="#0068FF" />
          <path d="M20 22 C20 17 25 15 32 15 L68 15 C75 15 80 17 80 22 L80 60 C80 65 75 68 68 68 L34 68 L22 78 L24 65 C20 63 20 60 20 55 Z" fill="white" />
          <text x="50" y="49" textAnchor="middle" dominantBaseline="central" fill="#0068FF" fontWeight="900" fontSize="24" fontFamily="system-ui, -apple-system, sans-serif" letterSpacing="-0.5">Zalo</text>
        </svg>
      </a>

      {/* Hotline Phone Icon */}
      <a
        href="tel:0377823856"
        aria-label="Gọi hotline Active Fox"
        className="w-9 h-9 md:w-10 md:h-10 rounded-full bg-neutral-900 text-white border border-white/20 flex items-center justify-center shadow-lg hover:scale-105 transition-transform shrink-0"
      >
        <Phone className="w-4 h-4 text-brand-orange" />
      </a>
    </div>
  );
}

function Nav({ LOGO_URL }: { LOGO_URL: string }) {
  const navRef = useRef<HTMLDivElement>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { openModal } = useRegistration();
  const { pathname } = useLocation();
  
  useGSAP(() => {
    let mm = gsap.matchMedia();
    mm.add("(min-width: 1024px)", () => {
      gsap.from(navRef.current, {
        y: -50,
        opacity: 0,
        duration: 1,
        ease: "power3.out"
      });
    });
  });

  const isActive = (path: string) => pathname === path ? "text-brand-orange" : "hover:text-white transition-colors";
  const isBoMonActive = pathname.startsWith('/bo-mon/');
  const isDichVuActive = pathname.startsWith('/dich-vu');

  return (
    <>
      <nav 
        ref={navRef}
        className="fixed top-0 left-0 w-full z-[100] px-4 md:px-8 py-4 bg-black/80 backdrop-blur-md border-b border-white/5 flex justify-between items-center transition-all"
      >
        <Link to="/" className="flex items-center gap-2 relative z-[101]" onClick={() => setIsMobileMenuOpen(false)}>
          {LOGO_URL ? (
            <img src={LOGO_URL} alt="Active Fox Logo" className="h-[2.5rem] md:h-[3.5rem] lg:h-[4rem] object-contain block py-1" />
          ) : (
            <span className="text-xl font-monument uppercase tracking-tight text-white">ACTIVE <span className="text-brand-orange">FOX</span></span>
          )}
        </Link>
        
        {/* Desktop Menu - 4 Mảng Dịch Vụ Chính */}
        <div className="hidden lg:flex items-center gap-8 text-xs tracking-[0.15em] font-bold uppercase text-neutral-300">
          <Link to="/" className={isActive('/')}>Trang Chủ</Link>
          
          {/* 1. Group Training */}
          <div className="relative group cursor-pointer h-16 flex items-center">
            <Link to="/dich-vu/group-training" className={pathname.startsWith('/bo-mon/') || pathname === '/dich-vu/group-training' ? "text-brand-orange" : "hover:text-white transition-colors"}>
              Group Training
            </Link>
            <div className="absolute top-16 left-1/2 -translate-x-1/2 min-w-[220px] bg-neutral-950 border border-white/10 rounded-xl p-3 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 flex flex-col gap-1 shadow-[0_10px_40px_rgba(0,0,0,0.8)] pointer-events-none group-hover:pointer-events-auto">
              <Link to="/bo-mon/fox-strength" className={`px-4 py-2.5 hover:bg-white/5 hover:text-brand-orange rounded-lg transition-colors whitespace-nowrap ${pathname === '/bo-mon/fox-strength' ? 'text-brand-orange bg-white/5' : ''}`}>Fox Strength</Link>
              <Link to="/bo-mon/fox-run" className={`px-4 py-2.5 hover:bg-white/5 hover:text-brand-orange rounded-lg transition-colors whitespace-nowrap ${pathname === '/bo-mon/fox-run' ? 'text-brand-orange bg-white/5' : ''}`}>Fox Run</Link>
              <Link to="/bo-mon/do-khop" className={`px-4 py-2.5 hover:bg-white/5 hover:text-brand-orange rounded-lg transition-colors whitespace-nowrap ${pathname === '/bo-mon/do-khop' ? 'text-brand-orange bg-white/5' : ''}`}>Độ Khớp</Link>
              <Link to="/bo-mon/hybrid-training" className={`px-4 py-2.5 hover:bg-white/5 hover:text-brand-orange rounded-lg transition-colors whitespace-nowrap ${pathname === '/bo-mon/hybrid-training' ? 'text-brand-orange bg-white/5' : ''}`}>Fox Hybrid Training</Link>
              <Link to="/bo-mon/hyrox" className={`px-4 py-2.5 hover:bg-white/5 hover:text-yellow-500 rounded-lg transition-colors whitespace-nowrap ${pathname === '/bo-mon/hyrox' ? 'text-yellow-500 bg-white/5' : ''}`}>HYROX Training</Link>
            </div>
          </div>

          {/* 2. Phục Hồi & Trị Liệu */}
          <div className="relative group cursor-pointer h-16 flex items-center">
            <Link to="/tri-lieu" className={pathname === '/tri-lieu' || pathname.startsWith('/dich-vu/massage') || pathname.startsWith('/dich-vu/ice-bath') ? "text-brand-orange" : "hover:text-white transition-colors"}>
              Phục Hồi & Trị Liệu
            </Link>
            <div className="absolute top-16 left-1/2 -translate-x-1/2 min-w-[240px] bg-neutral-950 border border-white/10 rounded-xl p-3 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 flex flex-col gap-1 shadow-[0_10px_40px_rgba(0,0,0,0.8)] pointer-events-none group-hover:pointer-events-auto">
              <Link to="/dich-vu/massage-tri-lieu" className={`px-4 py-2.5 hover:bg-white/5 hover:text-brand-orange rounded-lg transition-colors whitespace-nowrap ${pathname === '/dich-vu/massage-tri-lieu' ? 'text-brand-orange bg-white/5' : ''}`}>Sports Massage</Link>
              <Link to="/dich-vu/ice-bath" className={`px-4 py-2.5 hover:bg-white/5 hover:text-brand-orange rounded-lg transition-colors whitespace-nowrap ${pathname === '/dich-vu/ice-bath' ? 'text-brand-orange bg-white/5' : ''}`}>Ngâm Lạnh Ice Bath</Link>
            </div>
          </div>

          {/* 3. Công Nghệ Cao */}
          <div className="relative group cursor-pointer h-16 flex items-center">
            <Link to="/dich-vu/cong-nghe-cao" className={pathname === '/dich-vu/cong-nghe-cao' ? "text-brand-orange" : "hover:text-white transition-colors"}>
              Công Nghệ Cao
            </Link>
            <div className="absolute top-16 left-1/2 -translate-x-1/2 min-w-[160px] bg-neutral-950 border border-white/10 rounded-xl p-3 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 flex flex-col gap-1 shadow-[0_10px_40px_rgba(0,0,0,0.8)] pointer-events-none group-hover:pointer-events-auto">
              <Link to="/dich-vu/cong-nghe-cao#indiba" className="px-4 py-2.5 hover:bg-white/5 hover:text-brand-orange rounded-lg transition-colors whitespace-nowrap">Indiba</Link>
              <Link to="/dich-vu/cong-nghe-cao#emsculpt" className="px-4 py-2.5 hover:bg-white/5 hover:text-brand-orange rounded-lg transition-colors whitespace-nowrap">EMSculpt</Link>
            </div>
          </div>

          {/* 4. Kid */}
          <Link to="/bo-mon/next-gen-foundation" className={pathname === '/bo-mon/next-gen-foundation' ? "text-sky-400 font-bold" : "hover:text-sky-400 transition-colors"}>
            Kid
          </Link>

          <Link to="/lich-tap" className={isActive('/lich-tap')}>Lịch Tập</Link>
          <Link to="/huan-luyen-vien" className={isActive('/huan-luyen-vien')}>Huấn Luyện Viên</Link>
          <Link to="/blog" className={pathname.startsWith('/blog') ? "text-brand-orange" : "hover:text-white transition-colors"}>Blog</Link>
        </div>
        
        <div className="hidden lg:block">
          <button onClick={() => openModal()} className="text-xs tracking-[0.1em] font-bold border border-brand-orange bg-brand-orange text-white px-6 py-3 rounded-full hover:bg-white hover:text-black transition-all uppercase">
            Tham Gia
          </button>
        </div>

        {/* Mobile Menu Toggle */}
        <div className="lg:hidden flex items-center gap-4 relative z-[101]">
          <button onClick={() => { setIsMobileMenuOpen(false); openModal(); }} className="text-[10px] tracking-[0.1em] font-bold border border-brand-orange bg-brand-orange text-white px-4 py-2 rounded-full hover:bg-brand-red transition-all uppercase">
            Tham Gia
          </button>
          <button 
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} 
            className="text-white hover:text-brand-orange transition-colors duration-300"
          >
            {isMobileMenuOpen ? <X size={28} /> : <Menu size={28} />}
          </button>
        </div>
      </nav>

      {/* Mobile Navigation Overlay */}
      <div 
        className={`fixed inset-0 z-[90] bg-black/95 backdrop-blur-xl transition-all duration-500 flex flex-col pt-28 px-8 lg:hidden ${isMobileMenuOpen ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'}`}
      >
        <div className="flex flex-col gap-5 text-lg font-monument uppercase tracking-tight overflow-y-auto pb-20">
          <Link to="/" onClick={() => setIsMobileMenuOpen(false)} className={isActive('/')}>Trang Chủ</Link>
          
          {/* 1. Group Training */}
          <div className="flex flex-col gap-3">
            <Link to="/dich-vu/group-training" onClick={() => setIsMobileMenuOpen(false)} className="text-brand-orange text-base font-bold flex items-center justify-between">
              <span>Group Training</span> <ChevronRight className="w-4 h-4" />
            </Link>
            <div className="flex flex-col gap-3 pl-4 border-l-2 border-brand-orange/40 text-sm text-neutral-300">
              <Link to="/bo-mon/fox-strength" onClick={() => setIsMobileMenuOpen(false)}>Fox Strength</Link>
              <Link to="/bo-mon/fox-run" onClick={() => setIsMobileMenuOpen(false)}>Fox Run</Link>
              <Link to="/bo-mon/do-khop" onClick={() => setIsMobileMenuOpen(false)}>Độ Khớp</Link>
              <Link to="/bo-mon/hybrid-training" onClick={() => setIsMobileMenuOpen(false)}>Fox Hybrid Training</Link>
              <Link to="/bo-mon/hyrox" onClick={() => setIsMobileMenuOpen(false)} className="text-yellow-500">HYROX Training</Link>
            </div>
          </div>
          
          <div className="w-full h-px bg-white/10"></div>

          {/* 2. Phục Hồi & Trị Liệu */}
          <div className="flex flex-col gap-3">
            <Link to="/tri-lieu" onClick={() => setIsMobileMenuOpen(false)} className="text-brand-orange text-base font-bold flex items-center justify-between">
              <span>Phục Hồi & Trị Liệu</span> <ChevronRight className="w-4 h-4" />
            </Link>
            <div className="flex flex-col gap-3 pl-4 border-l-2 border-brand-orange/40 text-sm text-neutral-300">
              <Link to="/dich-vu/massage-tri-lieu" onClick={() => setIsMobileMenuOpen(false)}>Sports Massage</Link>
              <Link to="/dich-vu/ice-bath" onClick={() => setIsMobileMenuOpen(false)}>Ngâm Lạnh Ice Bath</Link>
            </div>
          </div>

          <div className="w-full h-px bg-white/10"></div>

          {/* 3. Công Nghệ Cao */}
          <Link to="/dich-vu/cong-nghe-cao" onClick={() => setIsMobileMenuOpen(false)} className="text-brand-orange text-base font-bold flex items-center justify-between">
            <span>Công Nghệ Cao</span> <ChevronRight className="w-4 h-4" />
          </Link>

          {/* 4. Kid */}
          <Link to="/bo-mon/next-gen-foundation" onClick={() => setIsMobileMenuOpen(false)} className="text-sky-400 text-base font-bold flex items-center justify-between">
            <span>Kid — NextGen Foundation</span> <ChevronRight className="w-4 h-4" />
          </Link>

          <div className="w-full h-px bg-white/10"></div>

          <Link to="/lich-tap" onClick={() => setIsMobileMenuOpen(false)} className={isActive('/lich-tap')}>Lịch Tập</Link>
          <Link to="/huan-luyen-vien" onClick={() => setIsMobileMenuOpen(false)} className={isActive('/huan-luyen-vien')}>Huấn Luyện Viên</Link>
          <Link to="/blog" onClick={() => setIsMobileMenuOpen(false)} className={pathname.startsWith('/blog') ? "text-brand-orange" : "hover:text-white transition-colors"}>Blog</Link>
        </div>
      </div>
    </>
  );
}

function Footer() {
  const footerRef = useRef<HTMLDivElement>(null);
  const { openModal } = useRegistration();

  useGSAP(() => {
    let mm = gsap.matchMedia();
    mm.add("(min-width: 1024px)", () => {
      gsap.from(".footer-content", {
        y: 50,
        opacity: 0,
        duration: 1,
        ease: "power2.out",
        scrollTrigger: {
          trigger: footerRef.current,
          start: "top 80%",
        }
      });
    });
  }, { scope: footerRef });

  return (
    <section ref={footerRef} className="min-h-[70vh] flex flex-col items-center justify-center bg-black relative z-20 py-20 mt-12 lg:mt-0 border-t border-white/10">
      <div className="footer-content flex flex-col items-center px-4 text-center max-w-4xl">
        <div className="w-16 h-16 bg-brand-orange rounded-full flex items-center justify-center mb-8 mx-auto shadow-[0_0_40px_rgba(255,97,41,0.4)]">
          <Flame className="w-8 h-8 text-white" />
        </div>
        <h2 className="uppercase font-black text-4xl md:text-7xl lg:text-8xl mb-6 tracking-tighter">
          ĐÃ SẴN SÀNG<br/><span className="text-neutral-600">ĐỘT PHÁ?</span>
        </h2>
        <p className="text-neutral-400 mb-12 max-w-xl text-sm md:text-base px-4">
          Gia nhập cộng đồng Active Fox ngay hôm nay. Vượt qua giới hạn, xây dựng sức mạnh thực sự cùng đội ngũ chuyên gia.
        </p>

        <button onClick={() => openModal()} className="group relative px-10 py-5 cursor-pointer overflow-hidden border border-white bg-black w-full sm:w-auto rounded-full">
          <span className="relative z-10 text-xs md:text-sm tracking-[0.2em] font-bold uppercase transition-colors duration-500 group-hover:text-black">
            Đăng Ký TẬP THỬ
          </span>
          <div className="absolute inset-0 bg-white translate-y-full transition-transform duration-500 ease-in-out group-hover:translate-y-0 rounded-full"></div>
        </button>
      </div>
      
      {/* Footer minimal info */}
      <div className="w-full flex flex-col items-center text-center px-8 mt-16 text-[10px] tracking-widest text-neutral-500 font-bold uppercase gap-5">
        <a href="tel:0377823856" className="flex items-center gap-2 text-neutral-300 hover:text-brand-orange transition-colors normal-case text-xs tracking-wide">
          <Phone className="w-3.5 h-3.5 text-brand-orange" /> Hotline: 037 782 3856
        </a>
        <div className="flex gap-6">
          <a href="https://www.facebook.com/activefox.vn" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">Facebook</a>
          <a href="https://www.instagram.com/activefox" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">Instagram</a>
          <a href="https://zalo.me/0377823856" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">Zalo</a>
        </div>
        <div className="flex gap-4 items-center">
          <span>© {new Date().getFullYear()} Active Fox</span>
          <span className="w-1 h-1 rounded-full bg-neutral-700"></span>
          <span>62 Hoàng Thế Thiện, P. An Khánh · 175B Cao Thắng, P. Hòa Hưng · TP.HCM</span>
        </div>
        <Link to="/chinh-sach-bao-mat" className="hover:text-white transition-colors">Chính sách bảo vệ dữ liệu cá nhân</Link>
      </div>
    </section>
  );
}
