import { useEffect, useState } from 'react';
import { Routes, Route, useNavigate, Navigate } from 'react-router-dom';
import { onAuthStateChanged, User, signInWithPopup, signInWithRedirect, GoogleAuthProvider, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import CMSLayout from './CMSLayout';
import CMSPageEditor from './CMSPageEditor';
import CMSBlogManager from './CMSBlogManager';
import CMSSeoDashboard from './CMSSeoDashboard';
import CMSImageLibrary from './CMSImageLibrary';
import { LogIn, Loader2, AlertCircle } from 'lucide-react';
import { handleFirestoreError, OperationType } from '../lib/firebaseUtils';

// Chỉ khi chạy dev (npm run dev) và có ?preview trên URL: bỏ qua đăng nhập để xem giao diện.
// Bản build production loại bỏ nhánh này (import.meta.env.DEV = false).
const DEV_PREVIEW = import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('preview');

export default function CMS() {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      if (u) {
        setUser(u);
        try {
          const docRef = doc(db, 'admins', u.uid);
          const docSnap = await getDoc(docRef);
          setIsAdmin(docSnap.exists());
          // Làm mới token để nhận claim `cmsAdmin` (quyền tải ảnh lên Storage) khi vừa được cấp.
          if (docSnap.exists()) u.getIdToken(true).catch(() => {});
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, 'admins/' + u.uid);
        }
      } else {
        setUser(null);
        setIsAdmin(false);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const shell = 'cms-crm fixed inset-0 z-[300] bg-[#f7f6f4] text-[#1c1917] font-sans';

  if (loading && !DEV_PREVIEW) {
    return (
      <div className={`${shell} flex items-center justify-center`}>
        <Loader2 className="w-8 h-8 animate-spin text-brand-orange" />
      </div>
    );
  }

  if (!DEV_PREVIEW && (!user || isAdmin === false)) {
    return (
      <div className={`${shell} overflow-y-auto flex items-center justify-center px-4 py-10`}>
        <div className="w-full max-w-md bg-white border border-[#eceae6] rounded-2xl p-8 shadow-[0_8px_30px_rgba(28,25,23,0.06)] flex flex-col items-center">
          <div className="w-12 h-12 rounded-xl bg-brand-orange flex items-center justify-center text-white font-extrabold mb-5">AF</div>
          <h2 className="text-2xl font-bold text-[#1c1917] text-center mb-1.5">Active Fox CMS</h2>
          <p className="text-[#78716c] text-center text-sm mb-7 leading-relaxed">
            Hệ thống quản trị nội dung website.
            {!user && ' Vui lòng đăng nhập bằng tài khoản admin.'}
            {user && isAdmin === false && (
              <span className="text-brand-orange block mt-4 text-left">
                Tài khoản của bạn không có quyền truy cập. <br /><br />
                Vui lòng vào Firebase Console &gt; Firestore, tạo một document trong collection <b>admins</b> với document ID là UID của bạn:<br />
                <code className="bg-[#f7f6f4] text-[#1c1917] px-2 py-1.5 mt-2 block w-full truncate border border-[#eceae6] rounded-lg select-all">{user.uid}</code>
              </span>
            )}
          </p>

          {!user ? (
            <div className="w-full space-y-3">
              <button
                onClick={async () => {
                  setAuthError(null);
                  const provider = new GoogleAuthProvider();
                  try {
                    await signInWithPopup(auth, provider);
                  } catch (e: any) {
                    console.error(e);
                    setAuthError(`Lỗi Popup: ${e.message || String(e)}`);
                  }
                }}
                className="w-full py-3.5 px-6 bg-[#17120f] text-white font-semibold text-sm rounded-xl flex justify-center items-center gap-3 hover:bg-[#2c1d14] transition-colors"
              >
                <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-5 h-5" alt="Google" />
                Đăng nhập với Google
              </button>

              <button
                onClick={async () => {
                  setAuthError(null);
                  const provider = new GoogleAuthProvider();
                  try {
                    await signInWithRedirect(auth, provider);
                  } catch (e: any) {
                    console.error(e);
                    setAuthError(`Lỗi Redirect: ${e.message || String(e)}`);
                  }
                }}
                className="w-full py-3 px-6 bg-[#f7f6f4] text-[#57534e] border border-[#eceae6] font-medium text-xs rounded-xl flex justify-center items-center gap-2 hover:bg-[#efede9] transition-colors"
              >
                Đăng nhập bằng Redirect (nếu trình duyệt chặn Popup)
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                setAuthError(null);
                signOut(auth);
              }}
              className="w-full py-3.5 px-6 bg-red-50 text-red-600 font-semibold text-sm rounded-xl flex justify-center items-center hover:bg-red-100 transition-colors"
            >
              Đăng xuất
            </button>
          )}

          {authError && (
            <div className="mt-6 flex gap-2.5 items-start p-4 bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl w-full">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-left">Lỗi đăng nhập:</p>
                <p className="opacity-90 break-words text-left">{authError}</p>
                <p className="opacity-70 text-[11px] mt-2 text-left leading-relaxed">
                  *Nếu lỗi "auth/unauthorized-domain", cần thêm tên miền "activefox.vn" vào "Authorized Domains" trong Firebase Authentication &gt; Settings.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={shell}>
      <Routes>
        <Route element={<CMSLayout />}>
          <Route path="/" element={<Navigate to="/cms/blog-manager" replace />} />
          <Route path="/pages/:pageId" element={<CMSPageEditor />} />
          <Route path="/blog-manager" element={<CMSBlogManager />} />
          <Route path="/seo" element={<CMSSeoDashboard />} />
          <Route path="/library" element={<CMSImageLibrary />} />
        </Route>
      </Routes>
    </div>
  );
}
