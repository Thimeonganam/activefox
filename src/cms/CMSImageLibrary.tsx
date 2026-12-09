import { useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, storage } from '../firebase';
import { Loader2, UploadCloud, Trash2, Search, Copy, X, AlertCircle, Pencil, ShieldCheck, ImageOff } from 'lucide-react';

// Thư viện ảnh dùng chung cho blog. Ảnh nằm trên Firebase Storage (đã nén), danh sách nằm ở
// siteCache/imgLib_meta + siteCache/imgLib_0..N (mỗi nhóm 400 ảnh) để đọc rẻ và để agent AI đọc được qua REST công khai.

export interface LibImage {
  id: string; name: string; folder: string; caption: string; tags: string[];
  approved: boolean; url: string; path: string; w: number; h: number; bytes: number; at: number;
}

const SHARD = 400;
const CAP_BYTES = 50 * 1024 ** 3; // chốt chặn an toàn chống tải nhầm quá nhiều (không hiển thị cho người dùng)

// Đổi lỗi kỹ thuật của Storage thành câu người dùng hiểu được.
function explainUploadError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/unauthorized|permission|403/i.test(msg)) return 'Tài khoản chưa có quyền tải ảnh. Nếu vừa được thêm vào danh sách admin thì đợi tối đa 10 phút, rồi đăng xuất và đăng nhập lại CMS.';
  if (/retry-limit|unknown|network|404|object-not-found|bucket/i.test(msg)) return 'Kho lưu ảnh (Cloud Storage) chưa sẵn sàng hoặc mất kết nối. Báo quản trị kiểm tra.';
  return msg;
}
const DEFAULT_FOLDERS = ['massage-the-thao', 'group-training', 'fox-strength', 'fox-run', 'do-khop', 'hybrid-training', 'hyrox', 'phong-tap-sala', 'phong-tap-cao-thang', 'ktv-hlv', 'phuc-hoi-tri-lieu', 'cong-nghe-cao', 'su-kien'];

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const mb = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(2)} GB` : `${(b / 1024 ** 2).toFixed(1)} MB`);

async function loadAll(): Promise<LibImage[]> {
  const meta = await getDoc(doc(db, 'siteCache', 'imgLib_meta'));
  const shards = meta.exists() ? Number(meta.data().shards) || 0 : 0;
  const parts = await Promise.all(Array.from({ length: shards }, (_, k) => getDoc(doc(db, 'siteCache', `imgLib_${k}`))));
  const items: LibImage[] = [];
  for (const p of parts) if (p.exists() && Array.isArray(p.data().items)) items.push(...(p.data().items as LibImage[]));
  return items.sort((a, b) => b.at - a.at);
}

async function saveAll(items: LibImage[], prevShards: number) {
  const shards = Math.ceil(items.length / SHARD);
  for (let k = 0; k < Math.max(shards, prevShards); k++) {
    await setDoc(doc(db, 'siteCache', `imgLib_${k}`), { items: items.slice(k * SHARD, (k + 1) * SHARD) });
  }
  await setDoc(doc(db, 'siteCache', 'imgLib_meta'), { shards, count: items.length, bytes: items.reduce((t, i) => t + i.bytes, 0), updatedAt: Date.now() });
  return shards;
}

// Nén ảnh: cạnh dài tối đa 1600px, JPEG chất lượng 0,8 (thường còn 150–400KB)
async function compress(file: File): Promise<{ blob: Blob; w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không xử lý được ảnh');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.8));
  if (!blob) throw new Error('Không nén được ảnh');
  return { blob, w, h };
}

export default function CMSImageLibrary() {
  const [items, setItems] = useState<LibImage[]>([]);
  const [shards, setShards] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [folder, setFolder] = useState('');           // lọc
  const [q, setQ] = useState('');
  const [onlyApproved, setOnlyApproved] = useState(false);
  const [limit, setLimit] = useState(60);
  const [upFolder, setUpFolder] = useState(DEFAULT_FOLDERS[0]);
  const [newFolder, setNewFolder] = useState('');
  const [confirmOk, setConfirmOk] = useState(false);
  const [prog, setProg] = useState<{ done: number; total: number; failed: string[] } | null>(null);
  const [edit, setEdit] = useState<LibImage | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const reload = async () => {
    setLoading(true);
    try {
      const all = await loadAll();
      setItems(all);
      setShards(Math.ceil(all.length / SHARD));
    } catch (e) {
      setError('Không tải được thư viện: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { reload(); }, []);

  const used = useMemo(() => items.reduce((t, i) => t + i.bytes, 0), [items]);
  const folders = useMemo(() => {
    const c = new Map<string, number>();
    items.forEach((i) => c.set(i.folder, (c.get(i.folder) || 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [items]);
  const folderOptions = useMemo(() => [...new Set([...DEFAULT_FOLDERS, ...items.map((i) => i.folder)])], [items]);

  const shown = useMemo(() => {
    const f = slug(q);
    return items.filter((i) => (!folder || i.folder === folder) && (!onlyApproved || i.approved)
      && (!f || slug(`${i.name} ${i.caption} ${i.tags.join(' ')} ${i.folder}`).includes(f)));
  }, [items, folder, q, onlyApproved]);

  const persist = async (next: LibImage[]) => {
    const n = await saveAll(next, shards);
    setItems(next);
    setShards(n);
  };

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    const skipped = Array.from(files).length - list.length;
    if (!confirmOk) { setError('Hãy tick xác nhận “ảnh được phép đăng” trước khi tải lên.'); return; }
    const target = slug(newFolder) || upFolder;
    if (!target) { setError('Chọn hoặc nhập thư mục chủ đề.'); return; }
    if (!list.length) { setError('Không có file ảnh hợp lệ (video không tải lên đây, hãy để ở Google Drive).'); return; }
    setError(skipped ? `Đã bỏ qua ${skipped} file không phải ảnh.` : null);
    setProg({ done: 0, total: list.length, failed: [] });
    const added: LibImage[] = [];
    let bytes = used;
    let idx = 0;
    const worker = async () => {
      while (idx < list.length) {
        const file = list[idx++];
        try {
          const { blob, w, h } = await compress(file);
          if (bytes + blob.size > CAP_BYTES) throw new Error('Thư viện đã quá 50GB, báo quản trị trước khi tải thêm');
          bytes += blob.size;
          const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
          const path = `library/${target}/${id}.jpg`;
          const snap = await uploadBytes(ref(storage, path), blob, { contentType: 'image/jpeg', cacheControl: 'public,max-age=31536000' });
          const url = await getDownloadURL(snap.ref);
          added.push({ id, name: file.name.replace(/\.[^.]+$/, ''), folder: target, caption: '', tags: [], approved: true, url, path, w, h, bytes: blob.size, at: Date.now() });
        } catch (e) {
          setProg((p) => (p ? { ...p, failed: [...p.failed, `${file.name}: ${explainUploadError(e)}`] } : p));
        } finally {
          setProg((p) => (p ? { ...p, done: p.done + 1 } : p));
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (added.length) {
      try { await persist([...added, ...items]); } catch (e) { setError('Đã tải ảnh lên nhưng lưu danh sách lỗi: ' + (e instanceof Error ? e.message : String(e))); }
    }
    setNewFolder('');
  };

  const remove = async (img: LibImage) => {
    if (!window.confirm(`Xóa ảnh “${img.name}”? Ảnh sẽ bị xóa khỏi kho và bài viết nào đang dùng ảnh này sẽ mất ảnh.`)) return;
    try { await deleteObject(ref(storage, img.path)); } catch { /* ảnh đã mất ở Storage vẫn gỡ khỏi danh sách */ }
    try { await persist(items.filter((i) => i.id !== img.id)); } catch (e) { setError('Không xóa được: ' + (e instanceof Error ? e.message : String(e))); }
  };

  const saveEdit = async () => {
    if (!edit) return;
    try {
      await persist(items.map((i) => (i.id === edit.id ? { ...edit, folder: slug(edit.folder) || i.folder } : i)));
      setEdit(null);
    } catch (e) { setError('Không lưu được: ' + (e instanceof Error ? e.message : String(e))); }
  };

  const uploading = !!prog && prog.done < prog.total;

  return (
    <div className="p-6 md:p-10 max-w-[1480px] mx-auto">
      <h1 className="text-2xl font-bold text-[#1c1917]">Thư viện ảnh</h1>
      <p className="text-sm text-[#78716c] mt-1">Kho ảnh dùng chung cho blog. AI viết bài sẽ tìm và chọn ảnh từ đây. Chỉ tải ảnh đã được phép đăng.</p>

      <div className="bg-white border border-[#eceae6] rounded-2xl p-5 mt-5">
        <span className="font-semibold text-[#1c1917]">{items.length} ảnh · đã dùng {mb(used)}</span>
      </div>

      {error && <div className="flex gap-2.5 items-start p-4 mt-4 bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /><span className="break-words">{error}</span></div>}

      <div className="bg-white border border-[#eceae6] rounded-2xl p-5 mt-5">
        <h2 className="font-bold text-[#1c1917] mb-3">Tải ảnh lên</h2>
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <label className="text-sm">
            <span className="block text-[12px] text-[#78716c] mb-1">Thư mục chủ đề</span>
            <select value={upFolder} onChange={(e) => setUpFolder(e.target.value)} className="px-3 py-2 bg-white border border-[#eceae6] rounded-xl text-sm text-[#1c1917] focus:outline-none focus:border-brand-orange">
              {folderOptions.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <label className="text-sm">
            <span className="block text-[12px] text-[#78716c] mb-1">…hoặc tạo thư mục mới</span>
            <input value={newFolder} onChange={(e) => setNewFolder(e.target.value)} placeholder="vd: ice-bath" className="px-3 py-2 w-48 bg-white border border-[#eceae6] rounded-xl text-sm text-[#1c1917] focus:outline-none focus:border-brand-orange" />
          </label>
        </div>
        <label className="flex items-start gap-2.5 text-sm text-[#44403c] mb-3 cursor-pointer">
          <input type="checkbox" checked={confirmOk} onChange={(e) => setConfirmOk(e.target.checked)} className="mt-0.5 w-4 h-4 accent-brand-orange" />
          <span><ShieldCheck className="w-4 h-4 inline -mt-0.5 text-green-700" /> Tôi xác nhận các ảnh này <b>được phép đăng</b> (không có khách hàng nhận diện được khi chưa có đồng ý).</span>
        </label>
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
          onClick={() => input.current?.click()}
          className={`rounded-2xl border-2 border-dashed p-8 text-center cursor-pointer transition-colors ${drag ? 'border-brand-orange bg-orange-50' : 'border-[#ddd8d2] hover:border-brand-orange bg-[#faf9f7]'}`}
        >
          <UploadCloud className="w-8 h-8 mx-auto text-brand-orange mb-2" />
          <div className="font-semibold text-[#1c1917]">Kéo thả nhiều ảnh vào đây, hoặc bấm để chọn</div>
          <div className="text-xs text-[#78716c] mt-1">JPG, PNG, WebP. Tự nén khi tải lên. Không tải video.</div>
          <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ''; }} />
        </div>
        {prog && (
          <div className="mt-3">
            <div className="flex justify-between text-sm text-[#44403c] mb-1"><span>{uploading ? 'Đang tải lên…' : 'Hoàn tất'} {prog.done}/{prog.total}</span>{uploading && <Loader2 className="w-4 h-4 animate-spin text-brand-orange" />}</div>
            <div className="h-1.5 rounded-full bg-[#f3f1ee] overflow-hidden"><div className="h-full bg-brand-orange" style={{ width: `${(prog.done / prog.total) * 100}%` }} /></div>
            {prog.failed.length > 0 && <ul className="mt-2 text-xs text-red-600 space-y-0.5">{prog.failed.slice(0, 6).map((f) => <li key={f}>• {f}</li>)}{prog.failed.length > 6 && <li>…và {prog.failed.length - 6} ảnh lỗi khác</li>}</ul>}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 mt-6 mb-4">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#a8a29e]" />
          <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(60); }} placeholder="Tìm ảnh…" className="pl-9 pr-3 py-2 w-56 bg-white border border-[#eceae6] text-sm text-[#1c1917] rounded-xl focus:outline-none focus:border-brand-orange" />
        </div>
        <label className="flex items-center gap-2 text-sm text-[#44403c] cursor-pointer"><input type="checkbox" checked={onlyApproved} onChange={(e) => setOnlyApproved(e.target.checked)} className="w-4 h-4 accent-brand-orange" /> Chỉ ảnh được phép đăng</label>
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => { setFolder(''); setLimit(60); }} className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold ${!folder ? 'bg-[#17120f] text-white' : 'bg-white border border-[#eceae6] text-[#57534e] hover:border-[#d6d0c8]'}`}>Tất cả ({items.length})</button>
          {folders.map(([f, n]) => <button key={f} onClick={() => { setFolder(f); setLimit(60); }} className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold ${folder === f ? 'bg-[#17120f] text-white' : 'bg-white border border-[#eceae6] text-[#57534e] hover:border-[#d6d0c8]'}`}>{f} ({n})</button>)}
        </div>
      </div>

      {loading ? <div className="flex justify-center py-16"><Loader2 className="w-7 h-7 animate-spin text-brand-orange" /></div> : shown.length === 0 ? (
        <div className="bg-white border border-[#eceae6] rounded-2xl p-12 text-center text-[#78716c]"><ImageOff className="w-8 h-8 mx-auto mb-2 text-[#a8a29e]" />{items.length ? 'Không có ảnh nào khớp bộ lọc.' : 'Chưa có ảnh nào. Kéo thả ảnh vào khung phía trên để bắt đầu.'}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
            {shown.slice(0, limit).map((i) => (
              <div key={i.id} className="group bg-white border border-[#eceae6] rounded-xl overflow-hidden">
                <div className="aspect-[4/3] bg-[#f3f1ee] relative">
                  <img src={i.url} alt={i.caption || i.name} loading="lazy" className="w-full h-full object-cover" />
                  {!i.approved && <span className="absolute top-2 left-2 text-[10px] font-bold bg-amber-100 text-amber-800 rounded-full px-2 py-0.5">Chưa duyệt</span>}
                  <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button title="Sao chép link ảnh" onClick={() => { navigator.clipboard?.writeText(i.url); setCopied(i.id); setTimeout(() => setCopied(null), 1500); }} className="p-1.5 rounded-lg bg-white/95 text-[#44403c] hover:text-brand-orange shadow"><Copy className="w-3.5 h-3.5" /></button>
                    <button title="Sửa" onClick={() => setEdit({ ...i })} className="p-1.5 rounded-lg bg-white/95 text-[#44403c] hover:text-brand-orange shadow"><Pencil className="w-3.5 h-3.5" /></button>
                    <button title="Xóa" onClick={() => remove(i)} className="p-1.5 rounded-lg bg-white/95 text-red-600 hover:bg-red-600 hover:text-white shadow"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                  {copied === i.id && <span className="absolute bottom-2 left-2 text-[11px] font-semibold bg-[#17120f] text-white rounded-full px-2 py-0.5">Đã sao chép</span>}
                </div>
                <div className="p-2.5">
                  <div className="text-[12px] font-semibold text-[#1c1917] line-clamp-1">{i.caption || i.name}</div>
                  <div className="text-[11px] text-[#78716c] mt-0.5">{i.folder} · {i.w}×{i.h} · {Math.round(i.bytes / 1024)}KB</div>
                </div>
              </div>
            ))}
          </div>
          {shown.length > limit && <div className="text-center mt-5"><button onClick={() => setLimit((l) => l + 60)} className="px-5 py-2.5 rounded-xl bg-white border border-[#eceae6] text-sm font-semibold text-[#44403c] hover:border-brand-orange">Xem thêm ({shown.length - limit} ảnh)</button></div>}
        </>
      )}

      {edit && (
        <div className="fixed inset-0 z-[400] bg-black/60 flex items-center justify-center p-4" onClick={() => setEdit(null)}>
          <div className="bg-white rounded-2xl w-full max-w-lg p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4"><h3 className="font-bold text-[#1c1917]">Sửa thông tin ảnh</h3><button onClick={() => setEdit(null)} className="p-1 text-[#78716c] hover:text-[#1c1917]"><X className="w-5 h-5" /></button></div>
            <img src={edit.url} alt="" className="w-full max-h-56 object-contain bg-[#f3f1ee] rounded-xl mb-4" />
            <div className="space-y-3">
              <label className="block text-sm"><span className="block text-[12px] text-[#78716c] mb-1">Mô tả ngắn (AI dùng để chọn ảnh, cũng là alt cho SEO)</span><input value={edit.caption} onChange={(e) => setEdit({ ...edit, caption: e.target.value })} placeholder="vd: KTV massage vai cho khách tại Sala" className="w-full px-3 py-2 border border-[#eceae6] rounded-xl text-sm focus:outline-none focus:border-brand-orange" /></label>
              <label className="block text-sm"><span className="block text-[12px] text-[#78716c] mb-1">Thư mục chủ đề</span><input value={edit.folder} onChange={(e) => setEdit({ ...edit, folder: e.target.value })} className="w-full px-3 py-2 border border-[#eceae6] rounded-xl text-sm focus:outline-none focus:border-brand-orange" /></label>
              <label className="block text-sm"><span className="block text-[12px] text-[#78716c] mb-1">Từ khóa (cách nhau bằng dấu phẩy)</span><input value={edit.tags.join(', ')} onChange={(e) => setEdit({ ...edit, tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} className="w-full px-3 py-2 border border-[#eceae6] rounded-xl text-sm focus:outline-none focus:border-brand-orange" /></label>
              <label className="flex items-center gap-2 text-sm text-[#44403c] cursor-pointer"><input type="checkbox" checked={edit.approved} onChange={(e) => setEdit({ ...edit, approved: e.target.checked })} className="w-4 h-4 accent-brand-orange" /> Được phép đăng (AI chỉ chọn ảnh có tick này)</label>
            </div>
            <div className="flex justify-end gap-2 mt-5"><button onClick={() => setEdit(null)} className="px-4 py-2 rounded-xl bg-[#f3f1ee] text-sm font-semibold text-[#44403c]">Hủy</button><button onClick={saveEdit} className="px-4 py-2 rounded-xl bg-brand-orange text-white text-sm font-semibold">Lưu</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
