import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { cmsPages } from './cmsConfig';
import { Menu, X, FileText, LayoutTemplate, LogOut, BarChart3, Images, TreePine } from 'lucide-react';
import { Snow, SantaHat, Garland, XmasTree, useXmas } from './ChristmasDecor';

// Khung CMS theo phong cách CRM nội bộ: menu trái tối, nền nội dung sáng, thẻ trắng.
const navItem = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14px] font-medium transition-colors ${
    isActive ? 'bg-[#2c1d14] text-white' : 'text-[#cfc7bf] hover:bg-white/5 hover:text-white'
  }`;

export default function CMSLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const email = auth.currentUser?.email;
  const xmas = useXmas();

  return (
    <div className="flex h-full w-full">
      {xmas.on && <Snow />}
      {xmas.on && <Garland />}
      {/* Nút mở menu trên mobile */}
      <button
        onClick={() => setSidebarOpen(true)}
        className="md:hidden fixed top-3 left-3 z-40 p-2 bg-[#17120f] text-white rounded-lg shadow-md"
        aria-label="Mở menu"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Sidebar */}
      <aside
        className={`fixed md:relative inset-y-0 left-0 z-50 w-[272px] shrink-0 bg-[#17120f] text-[#cfc7bf] flex flex-col transform transition-transform duration-300 ease-in-out ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className={`flex items-center gap-3 px-5 pb-5 ${xmas.on ? 'pt-9' : 'pt-6'}`}>
          <div className="relative w-10 h-10 rounded-xl bg-brand-orange flex items-center justify-center text-white font-extrabold text-sm">
            AF
            {xmas.on && <SantaHat className="absolute -top-4 -right-3 w-9 h-8 rotate-[14deg] drop-shadow" />}
          </div>
          <div className="leading-tight">
            <div className="text-white font-bold text-[15px]">Active Fox</div>
            <div className="text-xs text-[#9a8f86]">CMS · nội dung &amp; blog</div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="md:hidden ml-auto p-1.5 text-[#9a8f86] hover:text-white" aria-label="Đóng menu">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
          <div className="px-3.5 pt-3 pb-1.5 text-[11px] font-semibold tracking-wider text-[#8a7f76] uppercase">Bài viết</div>
          <NavLink to="/cms/blog-manager" onClick={() => setSidebarOpen(false)} className={navItem}>
            {({ isActive }) => (
              <>
                <FileText className={`w-[18px] h-[18px] ${isActive ? 'text-brand-orange' : 'text-[#9a8f86]'}`} />
                Bài viết &amp; Khách đăng ký
              </>
            )}
          </NavLink>

          <NavLink to="/cms/seo" onClick={() => setSidebarOpen(false)} className={navItem}>
            {({ isActive }) => (
              <>
                <BarChart3 className={`w-[18px] h-[18px] ${isActive ? 'text-brand-orange' : 'text-[#9a8f86]'}`} />
                Hiệu quả SEO
              </>
            )}
          </NavLink>

          <NavLink to="/cms/library" onClick={() => setSidebarOpen(false)} className={navItem}>
            {({ isActive }) => (
              <>
                <Images className={`w-[18px] h-[18px] ${isActive ? 'text-brand-orange' : 'text-[#9a8f86]'}`} />
                Thư viện ảnh
              </>
            )}
          </NavLink>

          <div className="px-3.5 pt-5 pb-1.5 text-[11px] font-semibold tracking-wider text-[#8a7f76] uppercase">Nội dung trang</div>
          {cmsPages.map((page) => (
            <NavLink key={page.id} to={`/cms/pages/${page.id}`} onClick={() => setSidebarOpen(false)} className={navItem}>
              {({ isActive }) => (
                <>
                  <LayoutTemplate className={`w-[18px] h-[18px] ${isActive ? 'text-brand-orange' : 'text-[#9a8f86]'}`} />
                  {page.title}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {xmas.on && <XmasTree />}

        {xmas.season && (
          <button
            onClick={xmas.toggle}
            className="mx-3 mb-3 flex items-center gap-2.5 rounded-xl border border-white/10 px-3.5 py-2.5 text-left hover:bg-white/5 transition-colors"
            title={xmas.on ? 'Tắt hiệu ứng Giáng sinh' : 'Bật hiệu ứng Giáng sinh'}
          >
            <TreePine className={`w-[18px] h-[18px] shrink-0 ${xmas.on ? 'text-[#4ade80]' : 'text-[#6b625a]'}`} />
            <span className="min-w-0 flex-1 text-[12px] leading-snug text-[#cfc7bf]">
              {xmas.on ? 'Hiệu ứng Giáng sinh: đang bật' : 'Bật hiệu ứng Giáng sinh'}
            </span>
          </button>
        )}

        <div className="border-t border-white/10 px-5 py-4 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] text-white truncate">{email || 'Chế độ xem thử'}</div>
            <div className="text-[11px] text-[#9a8f86]">Quản trị viên</div>
          </div>
          {email && (
            <button
              onClick={() => signOut(auth)}
              className="p-2 rounded-lg text-[#9a8f86] hover:text-white hover:bg-white/10 transition-colors"
              title="Đăng xuất"
              aria-label="Đăng xuất"
            >
              <LogOut className="w-[18px] h-[18px]" />
            </button>
          )}
        </div>
      </aside>

      {/* Nội dung */}
      <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden pt-14 md:pt-0">
        <Outlet />
      </main>

      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setSidebarOpen(false)} />}
    </div>
  );
}
