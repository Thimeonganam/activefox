import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

// Danh sách bài blog được gom thành MỘT document (siteCache/blogIndex) chỉ gồm phần
// nhẹ (tiêu đề, mô tả, ảnh bìa, metadata) — không có thân bài. Trang chủ, /blog và
// "bài liên quan" chỉ cần đọc 1 document này thay vì cả collection (~50 lượt đọc/lần
// xem), giúp tiết kiệm quota Firestore. CMS giữ document này đồng bộ khi lưu/xóa bài.

export interface BlogRow {
  id: string;
  data: {
    title?: string;
    description?: string;
    subtitle?: string;
    mediaUrl?: string;
    mediaUrl2?: string;
  };
}

const INDEX_REF = () => doc(db, 'siteCache', 'blogIndex');
const BLOCKS = () => collection(db, 'pages', 'blog', 'blocks');

// Bài nháp (subtitle.draft) không được lộ ra ngoài: loại khỏi index và danh sách công khai.
export const isDraftData = (data: any): boolean => {
  try {
    return !!(data?.subtitle && JSON.parse(data.subtitle).draft);
  } catch {
    return false;
  }
};

const toRow = (id: string, data: any): BlogRow => ({
  id,
  data: {
    title: data.title || '',
    description: String(data.description || '').slice(0, 400),
    subtitle: data.subtitle || '',
    mediaUrl: data.mediaUrl || '',
    mediaUrl2: data.mediaUrl2 || '',
  },
});

let cached: Promise<BlogRow[]> | null = null;

// Đọc danh sách bài cho phía khách. Nếu chưa có index (chưa từng đồng bộ) thì rơi về
// đọc cả collection như cũ để site không bao giờ bị trống.
export function fetchBlogRows(): Promise<BlogRow[]> {
  if (!cached) {
    cached = (async () => {
      const snap = await getDoc(INDEX_REF());
      const posts = snap.exists() ? snap.data().posts : null;
      if (Array.isArray(posts)) return posts as BlogRow[];
      const all = await getDocs(BLOCKS());
      const rows: BlogRow[] = [];
      all.forEach((d) => {
        if (!isDraftData(d.data())) rows.push(toRow(d.id, d.data()));
      });
      return rows;
    })().catch((e) => {
      cached = null;
      throw e;
    });
  }
  return cached;
}

// ---- Phía CMS ----

const writeIndex = (rows: BlogRow[]) =>
  setDoc(INDEX_REF(), { posts: rows, updatedAt: Date.now() });

// Dựng lại index từ danh sách document đã đọc sẵn (không tốn thêm lượt đọc).
export async function writeBlogIndexFromDocs(docs: { id: string; data: () => any }[]) {
  const rows = docs.filter((d) => !isDraftData(d.data())).map((d) => toRow(d.id, d.data())).sort((a, b) => a.id.localeCompare(b.id));
  await writeIndex(rows);
}

// Cập nhật (hoặc xóa khi data = null) đúng một bài trong index.
export async function upsertBlogIndexEntry(id: string, data: any | null) {
  const snap = await getDoc(INDEX_REF());
  let rows: BlogRow[];
  if (snap.exists() && Array.isArray(snap.data().posts)) {
    rows = (snap.data().posts as BlogRow[]).filter((r) => r.id !== id);
    if (data && !isDraftData(data)) rows.push(toRow(id, data));
  } else {
    const all = await getDocs(BLOCKS());
    rows = [];
    all.forEach((d) => {
      if (d.id !== id && !isDraftData(d.data())) rows.push(toRow(d.id, d.data()));
    });
    if (data && !isDraftData(data)) rows.push(toRow(id, data));
  }
  rows.sort((a, b) => a.id.localeCompare(b.id));
  await writeIndex(rows);
}
