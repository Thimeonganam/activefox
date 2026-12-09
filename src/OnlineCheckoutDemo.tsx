import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  Check,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Plus,
  Minus,
  RotateCcw,
  Copy,
  Clock,
  Search,
  X,
  MapPin,
  FileText,
} from 'lucide-react';
import {
  CLUB_LOCATIONS,
  SERVICE_CATEGORIES,
  ADDONS_CATALOG,
  ONLINE_PACKAGES,
  formatVND,
  type PackageItem,
  type ServiceCategory,
} from './data/onlinePackages';

const LOGO_URL = 'https://i.postimg.cc/Hx3dJ54h/Noi-dung-doan-van-ban-cua-ban-(9).png';

const STEPS = [
  { id: 1, num: '01', title: 'Chọn gói tập' },
  { id: 2, num: '02', title: 'Add-on' },
  { id: 3, num: '03', title: 'Thông tin & CRM' },
  { id: 4, num: '04', title: 'Ký hợp đồng' },
  { id: 5, num: '05', title: 'Thanh toán' },
  { id: 6, num: '06', title: 'Hoàn tất' },
];

type CrmStatus = 'idle' | 'checking' | 'eligible' | 'ineligible';
type PaymentState = 'awaiting' | 'pending_hold' | 'paid';

export default function OnlineCheckoutDemo() {
  const [step, setStep] = useState<number>(1);

  // Step 1
  const [clubId, setClubId] = useState<string>(CLUB_LOCATIONS[0].id);
  const [packageTab, setPackageTab] = useState<'trial' | 'standard'>('trial');
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedPackageId, setSelectedPackageId] = useState<string>('gym-trial-activate');
  const [showTrialConditions, setShowTrialConditions] = useState<boolean>(false);

  // Step 2
  const [addonsQty, setAddonsQty] = useState<Record<string, number>>({});
  const [showAllAddons, setShowAllAddons] = useState<boolean>(false);

  // Step 3
  const [fullName, setFullName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [cccd, setCccd] = useState<string>('');
  const [crmStatus, setCrmStatus] = useState<CrmStatus>('idle');
  const [formError, setFormError] = useState<string>('');

  // Step 4
  const [agreedTerms, setAgreedTerms] = useState<boolean>(false);
  const [hasSignature, setHasSignature] = useState<boolean>(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef<boolean>(false);

  // Step 5
  const [paymentState, setPaymentState] = useState<PaymentState>('awaiting');
  const [countdownSec, setCountdownSec] = useState<number>(15 * 60);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Modal
  const [showContractModal, setShowContractModal] = useState<boolean>(false);

  const [orderCode] = useState<string>(() => {
    const rand = Math.floor(100000 + Math.random() * 900000);
    return `AF${rand}`;
  });
  const contractCode = `HD-${orderCode}`;
  const activationCode = `ACT-${orderCode.slice(2)}`;

  const selectedClub = useMemo(
    () => CLUB_LOCATIONS.find((c) => c.id === clubId) || CLUB_LOCATIONS[0],
    [clubId]
  );

  const selectedPackage = useMemo<PackageItem>(
    () => ONLINE_PACKAGES.find((p) => p.id === selectedPackageId) || ONLINE_PACKAGES[0],
    [selectedPackageId]
  );

  const filteredPackages = useMemo(() => {
    return ONLINE_PACKAGES.filter((pkg) => {
      if (packageTab === 'trial' && !pkg.isTrial) return false;
      if (packageTab === 'standard' && !pkg.isPostTrial) return false;
      if (selectedCategory !== 'all' && pkg.category !== selectedCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !pkg.name.toLowerCase().includes(q) &&
          !pkg.categoryLabel.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [packageTab, selectedCategory, searchQuery]);

  const effectivePackagePrice = useMemo(() => {
    if (crmStatus === 'ineligible') return selectedPackage.regularPrice;
    return selectedPackage.price;
  }, [selectedPackage, crmStatus]);

  const addonsList = useMemo(() => {
    return Object.entries(addonsQty)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => ({
        item: ADDONS_CATALOG[id],
        qty,
        subtotal: (ADDONS_CATALOG[id]?.price || 0) * qty,
      }))
      .filter((x) => Boolean(x.item));
  }, [addonsQty]);

  const addonsTotal = useMemo(
    () => addonsList.reduce((acc, row) => acc + row.subtotal, 0),
    [addonsList]
  );

  const grandTotal = effectivePackagePrice + addonsTotal;

  const totalSavings = useMemo(() => {
    if (crmStatus === 'ineligible') return 0;
    return Math.max(0, selectedPackage.regularPrice - selectedPackage.price);
  }, [selectedPackage, crmStatus]);

  useEffect(() => {
    if (step !== 5 || paymentState !== 'awaiting') return;
    const timer = setInterval(() => {
      setCountdownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, paymentState]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [step]);

  // Signature canvas
  const initCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  useEffect(() => {
    if (step === 4) initCanvas();
  }, [step]);

  const getPointerPos = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    if ('touches' in e) {
      const touch = e.touches[0];
      return {
        x: (touch.clientX - rect.left) * scaleX,
        y: (touch.clientY - rect.top) * scaleY,
      };
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const startDrawing = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    initCanvas();
    const { x, y } = getPointerPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    isDrawingRef.current = true;
  };

  const draw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPointerPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!hasSignature) setHasSignature(true);
  };

  const stopDrawing = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (canvasRef.current && hasSignature) {
      setSignatureDataUrl(canvasRef.current.toDataURL('image/png'));
    }
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
    setSignatureDataUrl('');
  };

  const drawSampleSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(80, 112);
    ctx.bezierCurveTo(100, 42, 134, 34, 138, 96);
    ctx.bezierCurveTo(142, 130, 172, 62, 198, 76);
    ctx.bezierCurveTo(216, 84, 206, 114, 238, 96);
    ctx.bezierCurveTo(266, 80, 290, 62, 320, 86);
    ctx.bezierCurveTo(346, 106, 384, 70, 420, 86);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(116, 124);
    ctx.quadraticCurveTo(250, 110, 400, 120);
    ctx.stroke();
    setHasSignature(true);
    setSignatureDataUrl(canvas.toDataURL('image/png'));
  };

  const updateAddonQty = (addonId: string, delta: number) => {
    setAddonsQty((prev) => ({
      ...prev,
      [addonId]: Math.max(0, (prev[addonId] || 0) + delta),
    }));
  };

  const handleSelectPackage = (pkg: PackageItem) => {
    setSelectedPackageId(pkg.id);
    if (crmStatus !== 'idle') setCrmStatus('idle');
  };

  const handleFillDemoInfo = () => {
    setFullName('Nguyễn Minh Khoa');
    setPhone('0908123456');
    setEmail('minhkhoa@gmail.com');
    setCccd('2345');
    setFormError('');
  };

  const handleCheckCrm = (forcedOutcome?: 'eligible' | 'ineligible') => {
    if (!fullName.trim() || !phone.trim() || !email.trim() || !cccd.trim()) {
      setFormError('Vui lòng nhập đầy đủ họ tên, số điện thoại, email và 4 số cuối CCCD.');
      return;
    }
    if (cccd.trim().length !== 4) {
      setFormError('Vui lòng nhập đúng 4 số cuối CCCD.');
      return;
    }
    setFormError('');
    setCrmStatus('checking');
    setTimeout(() => {
      if (forcedOutcome) {
        setCrmStatus(forcedOutcome);
        return;
      }
      setCrmStatus(phone.trim().endsWith('999') ? 'ineligible' : 'eligible');
    }, 800);
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const qrContent = encodeURIComponent(
    `ACTIVEFOX|${orderCode}|${grandTotal}|${selectedClub.shortName}`
  );
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=8&color=000000&bgcolor=FFFFFF&data=${qrContent}`;

  const suggestedAddons = useMemo(() => {
    const ids = selectedPackage.suggestedAddonIds;
    if (showAllAddons || ids.length === 0) return Object.values(ADDONS_CATALOG);
    return ids.map((id) => ADDONS_CATALOG[id]).filter(Boolean);
  }, [selectedPackage, showAllAddons]);

  const todayFormatted = new Date().toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const primaryAction = useMemo(() => {
    if (step === 1) {
      return {
        label: 'Tiếp tục — Chọn Add-on',
        disabled: false,
        onClick: () => setStep(2),
      };
    }
    if (step === 2) {
      return {
        label: addonsList.length > 0 ? 'Tiếp tục — Thông tin người tập' : 'Bỏ qua & Tiếp tục',
        disabled: false,
        onClick: () => setStep(3),
      };
    }
    if (step === 3) {
      return {
        label:
          crmStatus === 'idle'
            ? 'Kiểm tra CRM để tiếp tục'
            : crmStatus === 'checking'
            ? 'Đang đối chiếu CRM...'
            : 'Tiếp tục — Xem hợp đồng',
        disabled: crmStatus === 'checking',
        onClick: () => {
          if (crmStatus === 'idle') {
            handleCheckCrm();
          } else {
            setStep(4);
          }
        },
      };
    }
    if (step === 4) {
      return {
        label: 'Ký hợp đồng & Thanh toán',
        disabled: !agreedTerms || !hasSignature,
        onClick: () => {
          setPaymentState('awaiting');
          setCountdownSec(15 * 60);
          setStep(5);
        },
      };
    }
    return null;
  }, [step, addonsList.length, crmStatus, agreedTerms, hasSignature, fullName, phone, email, cccd]);

  const progressPct = (step / STEPS.length) * 100;

  return (
    <div
      className="min-h-screen bg-[#FFFFFF] text-[#000000] selection:bg-[#FF6129] selection:text-white"
      style={{ fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, sans-serif" }}
    >
      <Helmet>
        <title>Đăng Ký Hội Viên Online | Active Fox</title>
        <meta name="robots" content="noindex, nofollow" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </Helmet>

      {/* BOLD BLACK HEADER — STANDS OUT SHARPLY AGAINST WHITE PAGE BELOW */}
      <header className="sticky top-0 z-40 bg-[#0A0A0B] text-white shadow-[0_8px_30px_rgba(0,0,0,0.16)]">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-6">
          {/* Active Fox Logo — scaled cleanly to crop PNG padding */}
          <Link to="/" className="flex items-center gap-3.5 shrink-0">
            <div className="h-12 sm:h-14 w-28 sm:w-32 overflow-hidden flex items-center justify-center">
              <img
                src={LOGO_URL}
                alt="Active Fox"
                className="h-24 sm:h-28 max-w-none object-contain"
              />
            </div>
            <div className="hidden sm:flex flex-col border-l border-white/15 pl-3.5">
              <span className="text-xs font-bold tracking-[0.14em] uppercase text-white leading-none">
                Active Fox
              </span>
              <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#FF7145] mt-1 leading-none">
                Online Membership
              </span>
            </div>
          </Link>

          {/* Typographic Stepper (desktop) */}
          <nav className="hidden lg:flex items-center gap-6" aria-label="Tiến trình đăng ký">
            {STEPS.map((s) => {
              const isActive = step === s.id;
              const isDone = step > s.id;
              const canJump = isDone && step < 6;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={!canJump}
                  onClick={() => canJump && setStep(s.id)}
                  className={`flex items-center gap-2 text-xs transition-colors ${
                    isActive
                      ? 'text-white font-semibold'
                      : isDone
                      ? 'text-white/65 hover:text-white cursor-pointer'
                      : 'text-white/30 cursor-default'
                  }`}
                >
                  <span
                    className={`text-[11px] ${
                      isActive ? 'text-[#FF6129] font-semibold' : isDone ? 'text-[#FF7145]' : ''
                    }`}
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    {isDone ? '✓' : s.num}
                  </span>
                  <span>{s.title}</span>
                </button>
              );
            })}
          </nav>

          {/* Mobile step indicator */}
          <div className="lg:hidden text-xs text-white/65 font-medium">
            <span
              className="text-[#FF6129] font-semibold"
              style={{ fontFamily: "'JetBrains Mono', monospace" }}
            >
              0{step}
            </span>{' '}
            / 06 · {STEPS[step - 1].title}
          </div>

          <a
            href="tel:0377823856"
            className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.08] border border-white/15 hover:border-[#FF6129] text-[11px] font-medium text-white/90 hover:text-white transition-colors"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF6129]" />
            <span>0377 823 856</span>
          </a>
        </div>

        {/* Orange Progress Rail */}
        <div className="h-[3px] w-full bg-white/10">
          <div
            className="h-full bg-gradient-to-r from-[#FC3B00] via-[#FF6129] to-[#FF7145] transition-all duration-500 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* MAIN CONTENT ON PURE WHITE CANVAS */}
      <main className="max-w-[1320px] mx-auto px-5 sm:px-8 py-10 lg:py-14 pb-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* LEFT STAGE */}
          <div className={step === 6 ? 'lg:col-span-12' : 'lg:col-span-8'}>
            {/* ==================== STEP 1: CHỌN CLB & GÓI TẬP ==================== */}
            {step === 1 && (
              <div className="space-y-12">
                <div>
                  <p
                    className="text-[11px] uppercase tracking-[0.2em] text-[#FF6129] font-medium mb-3"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    01 / Chọn CLB & Gói tập
                  </p>
                  <h1 className="text-3xl sm:text-[42px] font-semibold tracking-[-0.03em] leading-[1.12] text-black">
                    Bắt đầu hành trình tại Active Fox.
                  </h1>
                </div>

                {/* 1A. Club Selector with Real Photography */}
                <section className="space-y-4">
                  <div className="flex items-baseline justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-black/55">
                      Chọn cơ sở tập luyện
                    </h2>
                    <span className="text-xs text-black/45">06:00 – 21:30 hằng ngày</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {CLUB_LOCATIONS.map((club) => {
                      const active = club.id === clubId;
                      return (
                        <button
                          key={club.id}
                          type="button"
                          onClick={() => setClubId(club.id)}
                          className={`group text-left bg-white overflow-hidden rounded-2xl transition-all duration-300 ${
                            active
                              ? 'ring-2 ring-[#FF6129] shadow-[0_12px_32px_rgba(255,97,41,0.12)]'
                              : 'border border-black/12 hover:border-black/35'
                          }`}
                        >
                          <div className="aspect-[16/9] w-full overflow-hidden bg-neutral-100 relative">
                            <img
                              src={club.image}
                              alt={club.name}
                              className={`w-full h-full object-cover transition-transform duration-700 ${
                                active
                                  ? 'scale-[1.03]'
                                  : 'grayscale-[20%] group-hover:grayscale-0 group-hover:scale-[1.03]'
                              }`}
                            />
                            {active && (
                              <div className="absolute top-3 right-3 w-7 h-7 rounded-full bg-[#FF6129] text-white flex items-center justify-center shadow-md">
                                <Check className="w-3.5 h-3.5" />
                              </div>
                            )}
                          </div>
                          <div className="p-5">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-base font-semibold text-black">{club.name}</h3>
                              <span className="text-[11px] font-medium text-black/45">
                                {club.district}
                              </span>
                            </div>
                            <p className="text-xs text-black/60 mt-1.5 leading-relaxed">
                              {club.address}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 1B. Package Selector */}
                <section className="space-y-6 pt-8 border-t border-black/10">
                  {/* Underline Tabs */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/10">
                    <div className="flex items-center gap-7">
                      <button
                        type="button"
                        onClick={() => {
                          setPackageTab('trial');
                          setSelectedCategory('all');
                          setSearchQuery('');
                        }}
                        className={`pb-3.5 text-sm font-semibold transition-colors relative ${
                          packageTab === 'trial'
                            ? 'text-black'
                            : 'text-black/40 hover:text-black'
                        }`}
                      >
                        Gói trải nghiệm (Khách mới)
                        {packageTab === 'trial' && (
                          <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#FF6129]" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPackageTab('standard');
                          setSelectedCategory('all');
                        }}
                        className={`pb-3.5 text-sm font-semibold transition-colors relative ${
                          packageTab === 'standard'
                            ? 'text-black'
                            : 'text-black/40 hover:text-black'
                        }`}
                      >
                        Bảng giá hội viên ({ONLINE_PACKAGES.filter((p) => p.isPostTrial).length})
                        {packageTab === 'standard' && (
                          <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#FF6129]" />
                        )}
                      </button>
                    </div>

                    {packageTab === 'standard' && (
                      <div className="relative pb-2.5 sm:pb-2 sm:w-56">
                        <Search className="w-3.5 h-3.5 text-black/40 absolute left-3 top-[10px]" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Tìm tên gói..."
                          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-neutral-50 border border-black/15 text-xs text-black placeholder:text-black/35 focus:outline-none focus:border-[#FF6129]"
                        />
                      </div>
                    )}
                  </div>

                  {/* Black Collapsible Trial Conditions Bar (matching reference screenshot) */}
                  {packageTab === 'trial' && (
                    <div className="rounded-xl bg-[#0A0A0B] text-white overflow-hidden shadow-sm">
                      <button
                        type="button"
                        onClick={() => setShowTrialConditions((v) => !v)}
                        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] transition-colors"
                      >
                        <div className="flex items-center gap-2.5 text-xs sm:text-[13px] font-medium text-white">
                          <span
                            className={`text-[#FF6129] transition-transform duration-200 inline-block ${
                              showTrialConditions ? 'rotate-90' : ''
                            }`}
                          >
                            ▸
                          </span>
                          <span>Điều kiện ưu đãi lần đầu trải nghiệm tại Active Fox</span>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-white/55 transition-transform duration-200 shrink-0 ${
                            showTrialConditions ? 'rotate-180 text-[#FF6129]' : ''
                          }`}
                        />
                      </button>

                      {showTrialConditions && (
                        <div className="px-5 pb-4 pt-2 border-t border-white/10 text-xs text-white/75 space-y-2 leading-relaxed">
                          <p>
                            • Áp dụng cho khách hàng lần đầu trải nghiệm dịch vụ tại hệ thống Active
                            Fox (đối chiếu tự động qua SĐT & CCCD trên CRM ở Bước 3).
                          </p>
                          <p>
                            • Mỗi khách hàng chỉ được sử dụng ưu đãi trải nghiệm 01 lần cho từng nhóm
                            dịch vụ. Nếu không đủ điều kiện, hệ thống sẽ tự động hiển thị giá thường
                            niêm yết.
                          </p>
                          <p>
                            • Gói trải nghiệm không có giá trị quy đổi thành tiền mặt và không chuyển
                            nhượng cho người khác.
                          </p>
                          <p>
                            • Thời hạn kích hoạt thẻ trong vòng 30 ngày kể từ ngày thanh toán thành
                            công.
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Category Filter Row */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('all')}
                      className={`px-4 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors ${
                        selectedCategory === 'all'
                          ? 'bg-[#0A0A0B] text-white'
                          : 'bg-white border border-black/15 text-black/65 hover:text-black hover:border-black/40'
                      }`}
                    >
                      Tất cả
                    </button>
                    {SERVICE_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`px-4 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors ${
                          selectedCategory === cat.id
                            ? 'bg-[#0A0A0B] text-white'
                            : 'bg-white border border-black/15 text-black/65 hover:text-black hover:border-black/40'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  {/* TRIAL PACKAGES: Editorial 2-Column Grid */}
                  {packageTab === 'trial' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {filteredPackages.map((pkg) => {
                        const active = pkg.id === selectedPackageId;
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            onClick={() => handleSelectPackage(pkg)}
                            className={`text-left p-6 rounded-2xl transition-all duration-200 flex flex-col justify-between gap-6 ${
                              active
                                ? 'bg-[#FFF9F6] ring-2 ring-[#FF6129] shadow-[0_10px_30px_rgba(255,97,41,0.1)]'
                                : 'bg-white border border-black/12 hover:border-black/35'
                            }`}
                          >
                            <div className="space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className="text-[11px] uppercase tracking-[0.14em] text-[#FF6129] font-medium"
                                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                                >
                                  {pkg.categoryLabel}
                                  {pkg.status === 'New' ? ' · Mới' : ''}
                                </span>
                                <span
                                  className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                                    active
                                      ? 'bg-[#FF6129] text-white'
                                      : 'border border-black/25'
                                  }`}
                                >
                                  {active && <Check className="w-3 h-3" />}
                                </span>
                              </div>

                              <h3 className="text-[16px] font-semibold leading-snug text-black">
                                {pkg.name}
                              </h3>

                              {pkg.perks && (
                                <ul className="space-y-1.5 pt-1">
                                  {pkg.perks.map((perk, idx) => (
                                    <li
                                      key={idx}
                                      className="text-xs text-black/65 leading-relaxed flex items-start gap-2"
                                    >
                                      <span className="text-[#FF6129] mt-[1px]">—</span>
                                      <span>{perk}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>

                            <div className="pt-4 border-t border-black/8 flex items-baseline justify-between">
                              <span
                                className="text-xl font-semibold text-black"
                                style={{ fontFamily: "'JetBrains Mono', monospace" }}
                              >
                                {formatVND(pkg.price)}
                              </span>
                              {pkg.regularPrice > pkg.price && (
                                <span
                                  className="text-xs line-through text-black/35"
                                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                                >
                                  {formatVND(pkg.regularPrice)}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    /* STANDARD PACKAGES: Clean Swiss Rate Card Rows */
                    <div className="bg-white rounded-2xl border border-black/12 divide-y divide-black/[0.07] overflow-hidden">
                      {filteredPackages.map((pkg) => {
                        const active = pkg.id === selectedPackageId;
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            onClick={() => handleSelectPackage(pkg)}
                            className={`w-full text-left px-5 py-4 flex items-center justify-between gap-4 transition-colors ${
                              active ? 'bg-[#FFF5F0]' : 'hover:bg-neutral-50'
                            }`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <span
                                className={`w-4 h-4 rounded-full shrink-0 flex items-center justify-center ${
                                  active
                                    ? 'bg-[#FF6129] text-white'
                                    : 'border border-black/25'
                                }`}
                              >
                                {active && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-black truncate">
                                  {pkg.name}
                                </div>
                                <div className="text-[11px] text-black/45 mt-0.5">
                                  {pkg.categoryLabel}
                                  {pkg.unitPrice !== pkg.price && (
                                    <> · Đơn giá {formatVND(pkg.unitPrice)}</>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div
                                className="text-sm font-semibold text-black"
                                style={{ fontFamily: "'JetBrains Mono', monospace" }}
                              >
                                {formatVND(pkg.price)}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                      {filteredPackages.length === 0 && (
                        <div className="py-12 text-center text-sm text-black/45">
                          Không tìm thấy gói phù hợp.
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* ==================== STEP 2: CHỌN ADD-ON ==================== */}
            {step === 2 && (
              <div className="space-y-10">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <p
                      className="text-[11px] uppercase tracking-[0.2em] text-[#FF6129] font-medium mb-3"
                      style={{ fontFamily: "'JetBrains Mono', monospace" }}
                    >
                      02 / Dịch vụ bổ trợ (Tùy chọn)
                    </p>
                    <h1 className="text-3xl sm:text-[38px] font-semibold tracking-[-0.03em] leading-[1.12] text-black">
                      Thêm dịch vụ theo nhu cầu.
                    </h1>
                    <p className="text-sm text-black/55 mt-2">
                      Gợi ý đi kèm với{' '}
                      <span className="text-black font-medium">{selectedPackage.name}</span>.
                    </p>
                  </div>

                  {selectedPackage.suggestedAddonIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAllAddons((v) => !v)}
                      className="text-xs font-medium text-black/60 hover:text-black underline underline-offset-4 self-start sm:self-end shrink-0"
                    >
                      {showAllAddons ? 'Chỉ xem gợi ý' : 'Xem tất cả add-on'}
                    </button>
                  )}
                </div>

                <div className="bg-white rounded-2xl border border-black/12 divide-y divide-black/[0.07]">
                  {suggestedAddons.map((addon) => {
                    const qty = addonsQty[addon.id] || 0;
                    return (
                      <div
                        key={addon.id}
                        className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2.5">
                            <h3 className="text-sm sm:text-[15px] font-semibold text-black">
                              {addon.name}
                            </h3>
                            {addon.duration && (
                              <span className="text-xs text-black/40">{addon.duration}</span>
                            )}
                          </div>
                          <p className="text-xs text-black/60 leading-relaxed max-w-lg">
                            {addon.shortDesc}
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0">
                          <div
                            className="text-sm font-semibold text-black"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}
                          >
                            {formatVND(addon.price)}
                          </div>

                          {qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => updateAddonQty(addon.id, 1)}
                              className="h-9 px-4 rounded-full border border-black/20 hover:border-[#FF6129] hover:text-[#FF6129] text-xs font-medium text-black transition-colors inline-flex items-center gap-1.5"
                            >
                              <Plus className="w-3.5 h-3.5" /> Thêm
                            </button>
                          ) : (
                            <div className="inline-flex items-center border border-[#FF6129] rounded-full h-9 px-1 bg-[#FFF5F0]">
                              <button
                                type="button"
                                onClick={() => updateAddonQty(addon.id, -1)}
                                className="w-7 h-7 rounded-full hover:bg-black/5 flex items-center justify-center text-black"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span
                                className="w-7 text-center text-xs font-semibold text-black"
                                style={{ fontFamily: "'JetBrains Mono', monospace" }}
                              >
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateAddonQty(addon.id, 1)}
                                className="w-7 h-7 rounded-full hover:bg-black/5 flex items-center justify-center text-black"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-black/55 hover:text-black"
                  >
                    <ChevronLeft className="w-4 h-4" /> Quay lại chọn gói
                  </button>
                </div>
              </div>
            )}

            {/* ==================== STEP 3: THÔNG TIN & CRM ==================== */}
            {step === 3 && (
              <div className="space-y-10">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <p
                      className="text-[11px] uppercase tracking-[0.2em] text-[#FF6129] font-medium mb-3"
                      style={{ fontFamily: "'JetBrains Mono', monospace" }}
                    >
                      03 / Thông tin hội viên & CRM
                    </p>
                    <h1 className="text-3xl sm:text-[38px] font-semibold tracking-[-0.03em] leading-[1.12] text-black">
                      Thông tin người tập.
                    </h1>
                    <p className="text-sm text-black/55 mt-2">
                      CRM sẽ đối chiếu SĐT và 4 số cuối CCCD để xác nhận mức giá áp dụng cho gói bạn chọn.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleFillDemoInfo}
                    className="text-xs font-medium text-[#FF6129] hover:text-[#FC3B00] underline underline-offset-4 self-start sm:self-end shrink-0"
                  >
                    Điền nhanh mẫu thử
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-medium text-black/65 mb-2">
                      Họ và tên người tập
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (crmStatus !== 'idle') setCrmStatus('idle');
                      }}
                      placeholder="Nguyễn Minh Khoa"
                      className="w-full h-12 px-4 rounded-xl bg-white border border-black/15 text-sm text-black placeholder:text-black/30 focus:outline-none focus:border-[#FF6129] transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-black/65 mb-2">
                      Số điện thoại
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (crmStatus !== 'idle') setCrmStatus('idle');
                      }}
                      placeholder="0908 123 456"
                      className="w-full h-12 px-4 rounded-xl bg-white border border-black/15 text-sm text-black placeholder:text-black/30 focus:outline-none focus:border-[#FF6129] transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-black/65 mb-2">
                      Email nhận hợp đồng & kích hoạt App
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@email.com"
                      className="w-full h-12 px-4 rounded-xl bg-white border border-black/15 text-sm text-black placeholder:text-black/30 focus:outline-none focus:border-[#FF6129] transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-black/65 mb-2">
                      4 số cuối CCCD
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={cccd}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                        setCccd(digits);
                        if (crmStatus !== 'idle') setCrmStatus('idle');
                      }}
                      placeholder="2345"
                      style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      className="w-full h-12 px-4 rounded-xl bg-white border border-black/15 text-sm text-black placeholder:text-black/30 focus:outline-none focus:border-[#FF6129] transition-colors tracking-[0.2em]"
                    />
                  </div>
                </div>

                {formError && <p className="text-xs text-[#FC3B00] font-medium">{formError}</p>}

                {/* CRM VERIFICATION BLOCK */}
                <div className="bg-white rounded-2xl border border-black/12 overflow-hidden">
                  <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-black">
                        CRM kiểm tra điều kiện ưu đãi
                      </div>
                      <p className="text-xs text-black/55 mt-1">
                        Hệ thống đối chiếu lịch sử hội viên theo SĐT & 4 số cuối CCCD.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={crmStatus === 'checking'}
                      onClick={() => handleCheckCrm()}
                      className="h-10 px-5 rounded-full bg-[#0A0A0B] hover:bg-[#FF6129] text-white text-xs font-semibold transition-colors shrink-0 disabled:opacity-50"
                    >
                      {crmStatus === 'checking' ? 'Đang đối chiếu...' : 'Kiểm tra CRM'}
                    </button>
                  </div>

                  {crmStatus === 'checking' && (
                    <div className="h-[2px] w-full bg-black/10 overflow-hidden">
                      <div className="h-full w-1/2 bg-[#FF6129] animate-pulse" />
                    </div>
                  )}

                  {crmStatus === 'eligible' && (
                    <div className="px-6 py-5 bg-[#FFF5F0] border-t border-[#FF6129]/25">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#FC3B00]">
                          <span className="w-2 h-2 rounded-full bg-[#FF6129]" />
                          ĐỦ ĐIỀU KIỆN — HIỂN THỊ GIÁ ƯU ĐÃI
                        </div>
                        <p className="text-xs text-black/75">
                          Thông tin hợp lệ. Áp dụng mức giá{' '}
                          <span
                            className="font-semibold text-black"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}
                          >
                            {formatVND(selectedPackage.price)}
                          </span>
                          {selectedPackage.regularPrice > selectedPackage.price && (
                            <>
                              {' '}
                              (tiết kiệm{' '}
                              {formatVND(selectedPackage.regularPrice - selectedPackage.price)}).
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                  )}

                  {crmStatus === 'ineligible' && (
                    <div className="px-6 py-5 bg-neutral-100 border-t border-black/10">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs font-semibold text-black">
                          <span className="w-2 h-2 rounded-full bg-black" />
                          KHÔNG ĐỦ ĐIỀU KIỆN — HIỂN THỊ GIÁ THƯỜNG
                        </div>
                        <p className="text-xs text-black/65">
                          SĐT / CCCD đã từng sử dụng gói trải nghiệm. Hệ thống chuyển sang{' '}
                          <span className="font-medium text-black">
                            {selectedPackage.regularLabel || 'giá niêm yết thường'}
                          </span>{' '}
                          (
                          <span
                            className="font-semibold text-black"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}
                          >
                            {formatVND(selectedPackage.regularPrice)}
                          </span>
                          ).
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Quiet Demo Switcher */}
                  <div className="px-6 py-3 bg-neutral-50 border-t border-black/8 flex flex-wrap items-center justify-between gap-2 text-[11px] text-black/50">
                    <span>Giả lập 2 nhánh CRM (Demo):</span>
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => {
                          if (!fullName) handleFillDemoInfo();
                          setCrmStatus('eligible');
                          setFormError('');
                        }}
                        className={`transition-colors ${
                          crmStatus === 'eligible'
                            ? 'text-[#FF6129] font-semibold underline underline-offset-4'
                            : 'hover:text-black'
                        }`}
                      >
                        Đủ điều kiện (Giá ưu đãi)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!fullName) handleFillDemoInfo();
                          setCrmStatus('ineligible');
                          setFormError('');
                        }}
                        className={`transition-colors ${
                          crmStatus === 'ineligible'
                            ? 'text-black font-semibold underline underline-offset-4'
                            : 'hover:text-black'
                        }`}
                      >
                        Không đủ điều kiện (Giá thường)
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-black/55 hover:text-black"
                  >
                    <ChevronLeft className="w-4 h-4" /> Quay lại chọn Add-on
                  </button>
                </div>
              </div>
            )}

            {/* ==================== STEP 4: XEM & KÝ HỢP ĐỒNG ==================== */}
            {step === 4 && (
              <div className="space-y-10">
                <div>
                  <p
                    className="text-[11px] uppercase tracking-[0.2em] text-[#FF6129] font-medium mb-3"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    04 / Hợp đồng điện tử
                  </p>
                  <h1 className="text-3xl sm:text-[38px] font-semibold tracking-[-0.03em] leading-[1.12] text-black">
                    Xem và ký hợp đồng online.
                  </h1>
                </div>

                {/* Legal Paper Contract */}
                <div className="bg-white rounded-2xl border border-black/12 shadow-[0_2px_20px_rgba(0,0,0,0.03)] overflow-hidden">
                  <div className="px-6 sm:px-8 py-6 border-b border-black/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-neutral-50/70">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-[0.14em] text-black">
                        Hợp đồng dịch vụ Active Fox
                      </div>
                      <div
                        className="text-xs text-black/45 mt-0.5"
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      >
                        {contractCode} · Ngày lập {todayFormatted}
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-[#FF6129]">
                      Bản điện tử có giá trị pháp lý
                    </span>
                  </div>

                  <div className="p-6 sm:p-8 space-y-6 text-xs sm:text-[13px] text-black/75 leading-relaxed">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-6 border-b border-black/8">
                      <div>
                        <div className="text-[11px] uppercase tracking-wider text-black/40 mb-1">
                          Bên cung cấp (Bên A)
                        </div>
                        <div className="font-semibold text-black">CÔNG TY TNHH ACTIVE FOX</div>
                        <div className="mt-1">{selectedClub.name}</div>
                        <div className="text-black/50">{selectedClub.address}</div>
                      </div>
                      <div>
                        <div className="text-[11px] uppercase tracking-wider text-black/40 mb-1">
                          Hội viên (Bên B)
                        </div>
                        <div className="font-semibold text-black">{fullName}</div>
                        <div className="mt-1">
                          SĐT: {phone} · CCCD: ********{cccd}
                        </div>
                        <div className="text-black/50">{email}</div>
                      </div>
                    </div>

                    <div className="space-y-3 pb-6 border-b border-black/8">
                      <div className="text-[11px] uppercase tracking-wider text-black/40">
                        Chi tiết quyền lợi & giá trị hợp đồng
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="font-medium text-black">{selectedPackage.name}</span>
                        <span
                          className="font-semibold text-black shrink-0"
                          style={{ fontFamily: "'JetBrains Mono', monospace" }}
                        >
                          {formatVND(effectivePackagePrice)}
                        </span>
                      </div>
                      {addonsList.map(({ item, qty, subtotal }) => (
                        <div key={item.id} className="flex justify-between gap-4 text-black/60">
                          <span>
                            Add-on: {item.name} × {qty}
                          </span>
                          <span
                            className="shrink-0"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}
                          >
                            {formatVND(subtotal)}
                          </span>
                        </div>
                      ))}
                      <div className="pt-3 border-t border-black/8 flex justify-between font-semibold text-black">
                        <span>Tổng thanh toán</span>
                        <span
                          className="text-base text-[#FF6129]"
                          style={{ fontFamily: "'JetBrains Mono', monospace" }}
                        >
                          {formatVND(grandTotal)}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs text-black/60">
                      <p>
                        1. Ngay khi thanh toán thành công qua mã QR, hệ thống tự động xác nhận đơn và
                        gửi hợp đồng PDF về email <span className="text-black">{email}</span>.
                      </p>
                      <p>
                        2. Hội viên kích hoạt thẻ trên App Active Fox và check-in tại quầy lễ tân{' '}
                        {selectedClub.shortName} trong buổi đầu tiên.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Ink-on-Paper Signature Pad */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-black/65">
                      Chữ ký hội viên ({fullName})
                    </span>
                    <div className="flex items-center gap-4 text-xs">
                      <button
                        type="button"
                        onClick={drawSampleSignature}
                        className="text-[#FF6129] font-medium hover:text-[#FC3B00] underline underline-offset-4"
                      >
                        Ký mẫu nhanh
                      </button>
                      <button
                        type="button"
                        onClick={clearSignature}
                        className="text-black/45 hover:text-black inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Xóa
                      </button>
                    </div>
                  </div>

                  <div className="relative bg-white rounded-2xl overflow-hidden border border-black/20">
                    <canvas
                      ref={canvasRef}
                      width={640}
                      height={160}
                      onMouseDown={startDrawing}
                      onMouseMove={draw}
                      onMouseUp={stopDrawing}
                      onMouseLeave={stopDrawing}
                      onTouchStart={startDrawing}
                      onTouchMove={draw}
                      onTouchEnd={stopDrawing}
                      className="w-full h-40 touch-none cursor-crosshair block"
                    />
                    <div className="pointer-events-none absolute left-8 right-8 bottom-6 border-b border-dashed border-black/20" />
                    {!hasSignature && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-black/35">
                        Ký tên trực tiếp tại đây
                      </div>
                    )}
                  </div>

                  <label className="flex items-start gap-3 pt-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={agreedTerms}
                      onChange={(e) => setAgreedTerms(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-[#FF6129] rounded"
                    />
                    <span className="text-xs text-black/65 leading-relaxed">
                      Tôi đã đọc, hiểu rõ quyền lợi và đồng ý ký kết Hợp đồng điện tử với Active Fox.
                    </span>
                  </label>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-black/55 hover:text-black"
                  >
                    <ChevronLeft className="w-4 h-4" /> Quay lại thông tin
                  </button>
                </div>
              </div>
            )}

            {/* ==================== STEP 5: THANH TOÁN QR ==================== */}
            {step === 5 && (
              <div className="space-y-10">
                {paymentState === 'awaiting' ? (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                      <div>
                        <p
                          className="text-[11px] uppercase tracking-[0.2em] text-[#FF6129] font-medium mb-3"
                          style={{ fontFamily: "'JetBrains Mono', monospace" }}
                        >
                          05 / Thanh toán qua QR
                        </p>
                        <h1 className="text-3xl sm:text-[38px] font-semibold tracking-[-0.03em] leading-[1.12] text-black">
                          Quét mã để hoàn tất.
                        </h1>
                      </div>
                      <div
                        className="text-xs text-black/65 inline-flex items-center gap-1.5"
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      >
                        <Clock className="w-3.5 h-3.5 text-[#FF6129]" />
                        Giữ đơn {formatCountdown(countdownSec)}
                      </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-black/12 p-6 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
                      {/* QR Stage */}
                      <div className="md:col-span-5 flex flex-col items-center">
                        <div className="p-4 bg-white rounded-2xl border border-black/12">
                          <img
                            src={qrImageUrl}
                            alt="VietQR Active Fox"
                            className="w-52 h-52 object-contain"
                          />
                        </div>
                        <span
                          className="text-[11px] uppercase tracking-[0.16em] text-black/45 mt-3"
                          style={{ fontFamily: "'JetBrains Mono', monospace" }}
                        >
                          VietQR · Napas 247
                        </span>
                      </div>

                      {/* Bank Details */}
                      <div className="md:col-span-7 divide-y divide-black/[0.08] text-sm">
                        <div className="py-3 flex justify-between gap-3">
                          <span className="text-xs text-black/45">Ngân hàng</span>
                          <span className="font-medium text-black">MB Bank</span>
                        </div>
                        <div className="py-3 flex justify-between gap-3">
                          <span className="text-xs text-black/45">Chủ tài khoản</span>
                          <span className="font-medium text-black">CONG TY TNHH ACTIVE FOX</span>
                        </div>
                        <div className="py-3 flex justify-between gap-3">
                          <span className="text-xs text-black/45">Số tài khoản</span>
                          <button
                            type="button"
                            onClick={() => handleCopy('888868689999', 'stk')}
                            className="inline-flex items-center gap-1.5 font-semibold text-black hover:text-[#FF6129]"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}
                          >
                            8888 6868 9999
                            {copiedKey === 'stk' ? (
                              <Check className="w-3.5 h-3.5 text-[#FF6129]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-black/35" />
                            )}
                          </button>
                        </div>
                        <div className="py-3 flex justify-between gap-3">
                          <span className="text-xs text-black/45">Số tiền</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(String(grandTotal), 'amt')}
                            className="inline-flex items-center gap-1.5 font-semibold text-[#FF6129]"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}
                          >
                            {formatVND(grandTotal)}
                            {copiedKey === 'amt' ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-black/35" />
                            )}
                          </button>
                        </div>
                        <div className="py-3 flex justify-between gap-3">
                          <span className="text-xs text-black/45">Nội dung CK</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(orderCode, 'memo')}
                            className="inline-flex items-center gap-1.5 font-semibold text-black hover:text-[#FF6129]"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}
                          >
                            {orderCode}
                            {copiedKey === 'memo' ? (
                              <Check className="w-3.5 h-3.5 text-[#FF6129]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-black/35" />
                            )}
                          </button>
                        </div>
                        <div className="pt-4 flex items-center gap-2 text-xs text-black/60">
                          <span className="w-2 h-2 rounded-full bg-[#FF6129] animate-pulse shrink-0" />
                          Hệ thống tự động xác nhận ngay khi nhận giao dịch.
                        </div>
                      </div>
                    </div>

                    {/* Demo Trigger Bar */}
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentState('paid');
                          setStep(6);
                        }}
                        className="w-full sm:w-auto h-12 px-7 rounded-full bg-[#FF6129] hover:bg-[#FC3B00] text-white text-sm font-semibold transition-colors"
                      >
                        Mô phỏng: Thanh toán QR thành công
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentState('pending_hold')}
                        className="w-full sm:w-auto h-12 px-6 rounded-full border border-black/15 hover:border-black text-xs font-medium text-black/65 hover:text-black transition-colors"
                      >
                        Chưa thanh toán ngay (Giữ đơn chờ)
                      </button>
                    </div>
                  </>
                ) : (
                  /* PENDING HOLD STATE */
                  <div className="bg-white rounded-2xl border border-black/12 p-8 sm:p-12 max-w-xl space-y-6">
                    <p
                      className="text-[11px] uppercase tracking-[0.2em] text-[#FF6129] font-medium"
                      style={{ fontFamily: "'JetBrains Mono', monospace" }}
                    >
                      Trạng thái · Chờ thanh toán
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-black">
                      Đơn hàng {orderCode} đang được giữ chỗ.
                    </h2>
                    <p className="text-sm text-black/60 leading-relaxed">
                      Hợp đồng đã ký của bạn vẫn được lưu lại. Bạn có thể quay lại quét mã QR bất cứ
                      lúc nào để hoàn tất giao dịch.
                    </p>
                    <div className="pt-2 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => setPaymentState('awaiting')}
                        className="h-11 px-6 rounded-full bg-[#0A0A0B] hover:bg-[#FF6129] text-white text-xs font-semibold transition-colors"
                      >
                        Quay lại quét QR
                      </button>
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="h-11 px-5 rounded-full border border-black/15 hover:border-black text-xs font-medium text-black/65 hover:text-black"
                      >
                        Chọn gói khác
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ==================== STEP 6: HOÀN TẤT (SAU KHI THANH TOÁN) ==================== */}
            {step === 6 && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
                {/* Left: Black & Orange Digital Member Pass */}
                <div className="lg:col-span-5 space-y-6">
                  <div>
                    <p
                      className="text-[11px] uppercase tracking-[0.2em] text-[#FF6129] font-medium mb-3"
                      style={{ fontFamily: "'JetBrains Mono', monospace" }}
                    >
                      06 / Thanh toán thành công
                    </p>
                    <h1 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.03em] leading-[1.1] text-black">
                      Thẻ hội viên đã sẵn sàng.
                    </h1>
                  </div>

                  {/* Matte Black & Orange Luxury Member Pass */}
                  <div className="rounded-[24px] bg-[#0A0A0B] border border-black text-white p-7 sm:p-8 shadow-[0_24px_60px_rgba(0,0,0,0.18)] space-y-8 relative overflow-hidden">
                    <div className="flex items-center justify-between">
                      <div className="h-11 w-24 overflow-hidden flex items-center justify-center -ml-2">
                        <img src={LOGO_URL} alt="Active Fox" className="h-24 max-w-none object-contain" />
                      </div>
                      <span
                        className="text-[10px] uppercase tracking-[0.2em] text-[#FF7145]"
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      >
                        MEMBER PASS
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[11px] text-white/45">Hội viên</div>
                      <div className="text-xl font-semibold tracking-tight">
                        {fullName || 'Hội viên Active Fox'}
                      </div>
                      <div className="text-xs text-white/60 pt-1">{selectedPackage.name}</div>
                    </div>

                    <div className="pt-6 border-t border-white/10 flex items-end justify-between gap-4">
                      <div className="space-y-3 text-xs">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-white/40">
                            Cơ sở
                          </div>
                          <div className="font-medium text-white/90 mt-0.5">
                            {selectedClub.name}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-white/40">
                            Mã kích hoạt App
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(activationCode, 'act')}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF6129] mt-0.5"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}
                          >
                            {activationCode}
                            {copiedKey === 'act' ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 opacity-60" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="bg-white p-2 rounded-xl shrink-0">
                        <img
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=110x110&margin=4&color=000000&bgcolor=FFFFFF&data=CHECKIN-${orderCode}`}
                          alt="QR Check-in"
                          className="w-16 h-16"
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setStep(1);
                      setCrmStatus('idle');
                      setAgreedTerms(false);
                      setHasSignature(false);
                      setSignatureDataUrl('');
                      setPaymentState('awaiting');
                      setAddonsQty({});
                    }}
                    className="inline-flex items-center gap-2 text-xs font-medium text-black/55 hover:text-black"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Trải nghiệm lại luồng từ đầu
                  </button>
                </div>

                {/* Right: 4-Step Editorial Post-Payment Timeline */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-black/12 p-7 sm:p-10">
                  <div className="pb-6 border-b border-black/10 flex items-center justify-between">
                    <h2 className="text-base font-semibold text-black">
                      Hành trình sau khi thanh toán
                    </h2>
                    <span
                      className="text-xs text-black/50"
                      style={{ fontFamily: "'JetBrains Mono', monospace" }}
                    >
                      #{orderCode} · {formatVND(grandTotal)}
                    </span>
                  </div>

                  <ol className="divide-y divide-black/[0.08]">
                    <li className="py-6 flex gap-5">
                      <span
                        className="text-xs font-semibold text-[#FF6129] pt-0.5 shrink-0"
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      >
                        01
                      </span>
                      <div className="space-y-1.5">
                        <h3 className="text-sm font-semibold text-black">Xác nhận đơn tự động</h3>
                        <p className="text-xs text-black/60 leading-relaxed">
                          Cổng thanh toán báo thành công, hệ thống tự động cập nhật đơn. Khách không
                          cần chờ nhân viên xác nhận.
                        </p>
                      </div>
                    </li>

                    <li className="py-6 flex gap-5">
                      <span
                        className="text-xs font-semibold text-[#FF6129] pt-0.5 shrink-0"
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      >
                        02
                      </span>
                      <div className="space-y-2.5">
                        <h3 className="text-sm font-semibold text-black">Nhận email hợp đồng</h3>
                        <p className="text-xs text-black/60 leading-relaxed">
                          Hợp đồng điện tử{' '}
                          <span className="text-black font-medium">{contractCode}</span>, thông tin
                          gói đã mua và link tải App Active Fox đã gửi về{' '}
                          <span className="text-black font-medium">{email}</span>.
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowContractModal(true)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF6129] hover:text-[#FC3B00] underline underline-offset-4"
                        >
                          <FileText className="w-3.5 h-3.5" /> Xem bản hợp đồng đã ký
                        </button>
                      </div>
                    </li>

                    <li className="py-6 flex gap-5">
                      <span
                        className="text-xs font-semibold text-[#FF6129] pt-0.5 shrink-0"
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      >
                        03
                      </span>
                      <div className="space-y-1.5">
                        <h3 className="text-sm font-semibold text-black">
                          Kích hoạt thẻ tập trên App
                        </h3>
                        <p className="text-xs text-black/60 leading-relaxed">
                          Mở App Active Fox, đăng nhập bằng SĐT{' '}
                          <span className="text-black font-medium">{phone}</span> và nhập mã{' '}
                          <span
                            className="text-[#FF6129] font-semibold"
                            style={{ fontFamily: "'JetBrains Mono', monospace" }}
                          >
                            {activationCode}
                          </span>{' '}
                          để kích hoạt thẻ tập.
                        </p>
                      </div>
                    </li>

                    <li className="pt-6 flex gap-5">
                      <span
                        className="text-xs font-semibold text-[#FF6129] pt-0.5 shrink-0"
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      >
                        04
                      </span>
                      <div className="space-y-1.5">
                        <h3 className="text-sm font-semibold text-black">Check-in tại CLB</h3>
                        <p className="text-xs text-black/60 leading-relaxed">
                          Lần đầu đến{' '}
                          <span className="text-black font-medium">{selectedClub.name}</span> (
                          {selectedClub.address}), quét mã QR trên thẻ tại quầy lễ tân.
                        </p>
                      </div>
                    </li>
                  </ol>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT STAGE: CRISP WHITE STICKY ORDER DOSSIER (Steps 1–5) */}
          {step < 6 && (
            <aside className="lg:col-span-4 lg:sticky lg:top-28">
              <div className="bg-white text-black rounded-2xl border border-black/12 p-6 sm:p-7 space-y-6 shadow-[0_8px_30px_rgba(0,0,0,0.05)]">
                <div className="flex items-baseline justify-between pb-4 border-b border-black/10">
                  <span className="text-xs font-semibold uppercase tracking-[0.14em] text-black/55">
                    Đơn đăng ký
                  </span>
                  <span
                    className="text-[11px] text-black/40"
                    style={{ fontFamily: "'JetBrains Mono', monospace" }}
                  >
                    #{orderCode}
                  </span>
                </div>

                {/* Club */}
                <div className="flex items-start gap-2.5 text-xs">
                  <MapPin className="w-3.5 h-3.5 text-[#FF6129] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-black">{selectedClub.name}</div>
                    <div className="text-black/50 mt-0.5">{selectedClub.district}</div>
                  </div>
                </div>

                {/* Package & Add-ons */}
                <div className="space-y-3 pt-4 border-t border-black/10">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-[11px] text-black/50">
                        {selectedPackage.categoryLabel}
                        {crmStatus === 'eligible' && (
                          <span className="text-[#FF6129] font-medium"> · Giá ưu đãi</span>
                        )}
                        {crmStatus === 'ineligible' && (
                          <span className="text-black/80 font-medium"> · Giá thường</span>
                        )}
                      </div>
                      <div className="text-sm font-medium text-black leading-snug">
                        {selectedPackage.name}
                      </div>
                    </div>
                    <div
                      className="text-sm font-semibold text-black shrink-0"
                      style={{ fontFamily: "'JetBrains Mono', monospace" }}
                    >
                      {formatVND(effectivePackagePrice)}
                    </div>
                  </div>

                  {addonsList.map(({ item, qty, subtotal }) => (
                    <div key={item.id} className="flex items-start justify-between gap-3 text-xs">
                      <span className="text-black/65">
                        + {item.name} × {qty}
                      </span>
                      <span
                        className="font-medium text-black shrink-0"
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      >
                        {formatVND(subtotal)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Total */}
                <div className="pt-5 border-t border-black/10 space-y-2">
                  {totalSavings > 0 && (
                    <div className="flex justify-between text-xs text-black/55">
                      <span>Ưu đãi áp dụng</span>
                      <span
                        className="font-medium text-[#FF6129]"
                        style={{ fontFamily: "'JetBrains Mono', monospace" }}
                      >
                        -{formatVND(totalSavings)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-black/60">
                      Tổng thanh toán
                    </span>
                    <span
                      className="text-2xl font-semibold text-[#FF6129]"
                      style={{ fontFamily: "'JetBrains Mono', monospace" }}
                    >
                      {formatVND(grandTotal)}
                    </span>
                  </div>
                </div>

                {/* Primary CTA */}
                {primaryAction && (
                  <button
                    type="button"
                    disabled={primaryAction.disabled}
                    onClick={primaryAction.onClick}
                    className="w-full h-12 rounded-full bg-[#FF6129] hover:bg-[#FC3B00] disabled:bg-black/10 disabled:text-black/30 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <span>{primaryAction.label}</span>
                    {!primaryAction.disabled && <ChevronRight className="w-4 h-4" />}
                  </button>
                )}

                <p className="text-[11px] text-black/45 leading-relaxed text-center">
                  Hợp đồng điện tử gửi tự động qua email ngay sau khi thanh toán QR.
                </p>
              </div>
            </aside>
          )}
        </div>
      </main>

      {/* CONTRACT PREVIEW MODAL */}
      {showContractModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-black/12 rounded-2xl max-w-xl w-full max-h-[85vh] overflow-y-auto p-7 sm:p-8 shadow-2xl space-y-6 text-black">
            <div className="flex items-center justify-between pb-4 border-b border-black/10">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-black">
                  Hợp đồng điện tử đã ký
                </div>
                <div
                  className="text-xs text-black/45 mt-0.5"
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                >
                  {contractCode} · {todayFormatted}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowContractModal(false)}
                className="w-8 h-8 rounded-full hover:bg-black/5 flex items-center justify-center text-black/60 hover:text-black"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs pb-5 border-b border-black/10">
              <div>
                <div className="text-black/45">Hội viên</div>
                <div className="font-semibold text-black mt-0.5">{fullName}</div>
                <div className="text-black/60 mt-0.5">
                  {phone} · ********{cccd}
                </div>
              </div>
              <div>
                <div className="text-black/45">Gói dịch vụ</div>
                <div className="font-semibold text-black mt-0.5">{selectedPackage.name}</div>
                <div
                  className="text-[#FF6129] font-semibold mt-0.5"
                  style={{ fontFamily: "'JetBrains Mono', monospace" }}
                >
                  {formatVND(grandTotal)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-1">
              <div className="p-4 rounded-xl border border-black/10 bg-neutral-50 text-center space-y-2">
                <div className="text-[10px] uppercase tracking-widest text-black/45">Bên A</div>
                <div className="text-xs font-semibold text-black">ACTIVE FOX</div>
                <div className="text-[11px] text-[#FF6129]">Đã xác thực điện tử</div>
              </div>
              <div className="p-4 rounded-xl border border-black/10 bg-white text-center space-y-1 text-black">
                <div className="text-[10px] uppercase tracking-widest text-black/45">
                  Chữ ký Bên B
                </div>
                {signatureDataUrl ? (
                  <img
                    src={signatureDataUrl}
                    alt="Chữ ký"
                    className="h-12 mx-auto object-contain"
                  />
                ) : (
                  <div className="text-xs text-black/40 py-3">(Đã ký)</div>
                )}
                <div className="text-xs font-medium text-black">{fullName}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
