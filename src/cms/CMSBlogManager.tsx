import { useEffect, useRef, useState } from 'react';
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { writeBlogIndexFromDocs, upsertBlogIndexEntry } from '../lib/blogIndex';
import { db, storage } from '../firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Plus, Edit, Trash2, Save, ArrowLeft, Loader2, CheckCircle2, AlertCircle, FileText, Calendar, User, Clock, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Type, Image as ImageIcon, Quote, Heading, Bold, Italic, Link as LinkIcon, Link2, AlignLeft, AlignCenter, AlignRight, Maximize2, Minimize2, List, Upload, Search, X, DownloadCloud, Grid, HelpCircle, Sparkles, Gauge, PhoneCall, MessageSquare, Download, Users, Phone, RefreshCw, Table as TableIcon, Columns, Rows } from 'lucide-react';
import { parseMarkdownToHTML } from '../lib/markdownParser';
import { HIDE_BLOG_IMAGES } from '../components/BlogImage';
import { mockPosts } from '../Blog';
import PostTree from './PostTree';
import { useXmas } from './ChristmasDecor';
import { ReviewGate, sanitizeReview, reviewForStorage, isReviewPending, type ReviewState } from './ReviewGate';

// Các trang nội bộ chính để chèn internal link (hỗ trợ chiến lược liên kết nội bộ SEO:
// bài blog -> trang dịch vụ/bộ môn). Đường dẫn khớp với router trong App.tsx.
// Đồng bộ tay với route thật trong src/App.tsx — cập nhật lại danh sách này mỗi khi
// thêm/xoá trang. Cố tình bỏ /cms/* (trang quản trị) và /landing/* (LDP chạy ads,
// noindex, không nên nhận internal link từ nội dung blog).
const INTERNAL_PAGES: { label: string; path: string }[] = [
  { label: 'Trang chủ', path: '/' },
  { label: 'Bộ môn: Fox Strength (Gym)', path: '/bo-mon/fox-strength' },
  { label: 'Bộ môn: Fox Run (Chạy bộ)', path: '/bo-mon/fox-run' },
  { label: 'Bộ môn: Độ Khớp', path: '/bo-mon/do-khop' },
  { label: 'Bộ môn: Hybrid Training', path: '/bo-mon/hybrid-training' },
  { label: 'Bộ môn: Hyrox', path: '/bo-mon/hyrox' },
  { label: 'Bộ môn: Next Gen Foundation (Kid 11-17 tuổi)', path: '/bo-mon/next-gen-foundation' },
  { label: 'Dịch vụ (tổng quan)', path: '/dich-vu' },
  { label: 'Dịch vụ: Group Training', path: '/dich-vu/group-training' },
  { label: 'Dịch vụ: Gym', path: '/dich-vu/gym' },
  { label: 'Dịch vụ: Massage Trị Liệu', path: '/dich-vu/massage-tri-lieu' },
  { label: 'Dịch vụ: Ice Bath', path: '/dich-vu/ice-bath' },
  { label: 'Dịch vụ: Công Nghệ Cao (Indiba/EMSculpt)', path: '/dich-vu/cong-nghe-cao' },
  { label: 'Phục hồi & Trị liệu (tổng quan)', path: '/tri-lieu' },
  { label: 'Huấn luyện viên', path: '/huan-luyen-vien' },
  { label: 'Lịch tập', path: '/lich-tap' },
  { label: 'Blog (trang danh sách)', path: '/blog' },
];

export interface ArticleBlock {
  id: string;
  type: 'text' | 'image' | 'heading' | 'quote' | 'card_grid' | 'faq' | 'tldr' | 'table';
  value: string;          // faq: câu hỏi | tldr: nội dung tóm tắt | table: JSON {header, rows}
  headingType?: 'h2' | 'h3';
  alignment?: 'left' | 'center' | 'right';
  width?: 'small' | 'medium' | 'full';
  caption?: string;
  altText?: string;
  imageSource?: string;
  answer?: string;        // faq: câu trả lời ngắn 2-3 câu (GEO — AI trích phần này)
}

export interface LeadItem {
  id: string;
  name: string;
  phone: string;
  service?: string;
  course?: string;
  classInterest?: string;
  branch?: string;
  source?: string;
  pageUrl?: string;
  status: 'new' | 'contacted' | 'closed' | 'cancelled';
  createdAt?: any;
  timestamp?: string;
}

interface BlogMetadata {
  category: 'TẬP LUYỆN' | 'MASSAGE' | 'PHỤC HỒI';
  author: string;
  authorRole: string;
  mt?: string;            // meta title tuỳ chỉnh (SEO, ≤60 ký tự)
  md?: string;            // meta description tuỳ chỉnh (SEO, ≤160 ký tự)
  fk?: string;            // từ khoá chính (focus keyword) để đếm mật độ trong bài
  draft?: boolean;        // bản nháp: ẩn khỏi website/sitemap cho tới khi bấm Xuất bản
}

interface BlogTimeline {
  date: string;
  readTime: string;
  coverImgAlt?: string;
  coverImgCaption?: string;
  coverImgSource?: string;
  rv?: ReviewState; // bài AI: chờ duyệt / đã duyệt (xem ReviewGate.tsx)
  pa?: number;      // thời điểm bấm Xuất bản (ms), dùng cho cây thông Giáng sinh
}

export interface DynamicPost {
  slug: string;
  title: string;
  category: 'TẬP LUYỆN' | 'MASSAGE' | 'PHỤC HỒI';
  date: string;
  readTime: string;
  excerpt: string;
  coverImg: string;
  coverImgAlt?: string;
  coverImgCaption?: string;
  coverImgSource?: string;
  author: string;
  authorRole: string;
  content: string;
  metaTitle?: string;
  metaDesc?: string;
  focusKeyword?: string;
  draft?: boolean;
  review?: ReviewState | null;
  publishedAt?: number;
}

export default function CMSBlogManager() {
  const [posts, setPosts] = useState<DynamicPost[]>([]);
  // Bộ lọc + phân trang của danh sách bài
  const POSTS_PER_PAGE = 8;
  const [listCat, setListCat] = useState<'ALL' | 'TẬP LUYỆN' | 'MASSAGE' | 'PHỤC HỒI'>('ALL');
  const [listStatus, setListStatus] = useState<'ALL' | 'PUBLISHED' | 'DRAFT'>('ALL');
  const [listQuery, setListQuery] = useState('');
  const [listPage, setListPage] = useState(1);
  const xmas = useXmas();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Editor states
  const [isEditing, setIsEditing] = useState(false);
  const [isNew, setIsNew] = useState(false);
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<'TẬP LUYỆN' | 'MASSAGE' | 'PHỤC HỒI'>('TẬP LUYỆN');
  const [date, setDate] = useState('');
  const [readTime, setReadTime] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [coverImg, setCoverImg] = useState('');
  const [coverUploading, setCoverUploading] = useState(false);
  const [uploadingBlocks, setUploadingBlocks] = useState<Record<string, boolean>>({});
  const [author, setAuthor] = useState('');
  const [authorRole, setAuthorRole] = useState('');
  const [coverImgAlt, setCoverImgAlt] = useState('');
  const [coverImgCaption, setCoverImgCaption] = useState('');
  const [coverImgSource, setCoverImgSource] = useState('');
  const [autoOptimizeImages, setAutoOptimizeImages] = useState(true);
  // SEO/GEO meta fields (lưu gọn trong subtitle JSON dưới key mt/md)
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDesc, setMetaDesc] = useState('');
  // Từ khoá chính để đếm mật độ xuất hiện trong bài (lưu trong subtitle JSON, key fk)
  const [focusKeyword, setFocusKeyword] = useState('');
  // Bản nháp: không hiện trên website cho tới khi người duyệt bấm Xuất bản (bài AI luôn vào đây).
  const [isDraft, setIsDraft] = useState(false);
  // Bài do AI soạn: null = bài thường; {n:[...]} = chờ duyệt (không xuất bản được); {by,...} = đã duyệt.
  const [review, setReview] = useState<ReviewState | null>(null);
  // Thời điểm xuất bản: null = chưa xuất bản; 0 = đã xuất bản từ trước khi có ghi nhận (không đóng dấu lại); >0 = mốc thật.
  const [publishedAt, setPublishedAt] = useState<number | null>(null);
  const [aiImporting, setAiImporting] = useState(false);
  const aiImportInputRef = useRef<HTMLInputElement>(null);

  // Autosave: lưu ngầm định kỳ trong lúc soạn, tránh mất nội dung khi quên bấm Lưu.
  const [autosaveStatus, setAutosaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastAutosavedAt, setLastAutosavedAt] = useState<Date | null>(null);
  const lastSavedFingerprintRef = useRef<string>('');

  // Quick cover-image management cho bài viết hiện có (đổi ảnh nhanh, không vào full edit)
  const [imageEditPost, setImageEditPost] = useState<DynamicPost | null>(null);
  const [imageEditUrl, setImageEditUrl] = useState('');
  const [imageEditUploading, setImageEditUploading] = useState(false);
  const [imageEditSaving, setImageEditSaving] = useState(false);

  // Custom blocks state
  const [blocks, setBlocks] = useState<ArticleBlock[]>([
    { id: 'init-0', type: 'text', value: '' }
  ]);
  const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit');

  // CMS Main Navigation (Posts vs Leads)
  const [mainNav, setMainNav] = useState<'posts' | 'leads'>('posts');
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [loadingLeads, setLoadingLeads] = useState(false);
  const [leadSearch, setLeadSearch] = useState('');
  const [leadStatusFilter, setLeadStatusFilter] = useState<'all' | 'new' | 'contacted' | 'closed' | 'cancelled'>('all');

  // Internal link picker: blockId của khối text đang mở trình chọn link nội bộ
  const [linkPickerBlock, setLinkPickerBlock] = useState<string | null>(null);
  const [linkSearch, setLinkSearch] = useState('');

  const fetchPosts = async () => {
    setLoading(true);
    setError(null);
    try {
      const querySnapshot = await getDocs(collection(db, 'pages', 'blog', 'blocks'));
      const fetched: DynamicPost[] = [];
      
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        let category: 'TẬP LUYỆN' | 'MASSAGE' | 'PHỤC HỒI' = 'TẬP LUYỆN';
        let author = 'Đội ngũ chuyên môn Active Fox';
        let authorRole = 'Tham vấn y sinh thể thao';
        let date = new Date().toLocaleDateString('vi-VN');
        let readTime = '5 phút đọc';

        let coverImgAlt = '';
        let coverImgCaption = '';
        let coverImgSource = '';
        let metaTitle = '';
        let metaDesc = '';
        let focusKeyword = '';
        let draft = false;
        let review: ReviewState | null = null;
        let publishedAt: number | undefined;

        try {
          if (data.subtitle) {
            const meta: BlogMetadata = JSON.parse(data.subtitle);
            if (meta.category) category = meta.category;
            if (meta.author) author = meta.author;
            if (meta.authorRole) authorRole = meta.authorRole;
            if (meta.mt) metaTitle = meta.mt;
            if (meta.md) metaDesc = meta.md;
            if (meta.fk) focusKeyword = meta.fk;
            if (meta.draft) draft = true;
          }
        } catch (e) {
          console.error("Failed to parse subtitle JSON for blog slug:", doc.id, e);
        }

        try {
          if (data.mediaUrl2) {
            const timeline: BlogTimeline = JSON.parse(data.mediaUrl2);
            if (timeline.date) date = timeline.date;
            if (timeline.readTime) readTime = timeline.readTime;
            if (timeline.coverImgAlt) coverImgAlt = timeline.coverImgAlt;
            if (timeline.coverImgCaption) coverImgCaption = timeline.coverImgCaption;
            if (timeline.coverImgSource) coverImgSource = timeline.coverImgSource;
            review = sanitizeReview(timeline.rv);
            if (typeof timeline.pa === 'number' && timeline.pa > 0) publishedAt = timeline.pa;
          }
        } catch (e) {
          console.error("Failed to parse mediaUrl2 JSON for blog slug:", doc.id, e);
        }

        fetched.push({
          slug: doc.id,
          title: data.title || '',
          category,
          date,
          readTime,
          excerpt: data.description || '',
          coverImg: data.mediaUrl || '',
          coverImgAlt,
          coverImgCaption,
          coverImgSource,
          author,
          authorRole,
          content: data.content || '',
          metaTitle,
          metaDesc,
          focusKeyword,
          draft,
          review,
          publishedAt
        });
      });

      // Firestore trả bài theo thứ tự slug (a-z) nên bài mới rất khó thấy: đưa bài nháp (chờ duyệt) lên đầu danh sách.
      fetched.sort((a, b) => Number(!!b.draft) - Number(!!a.draft));
      setPosts(fetched);
      // Giữ index nhẹ (siteCache/blogIndex) khớp với dữ liệu thật để phía khách chỉ đọc 1 document.
      writeBlogIndexFromDocs(querySnapshot.docs).catch((err) => console.error('Blog index sync failed:', err));
    } catch (e) {
      console.error("Error fetching posts:", e);
      setError('Không thể tải danh sách bài viết từ cơ sở dữ liệu. Chi tiết: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setLoading(false);
    }
  };

  const fetchLeads = async () => {
    setLoadingLeads(true);
    try {
      const snap = await getDocs(collection(db, 'registrations'));
      const list: LeadItem[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        list.push({
          id: docSnap.id,
          name: data.name || 'Khách hàng',
          phone: data.phone || '',
          service: data.service || data.course || 'Đăng ký chung',
          course: data.course,
          classInterest: data.classInterest || data.course || '',
          branch: data.branch || 'Tất cả chi nhánh',
          source: data.source || 'Website',
          pageUrl: data.pageUrl || '',
          status: data.status || 'new',
          createdAt: data.createdAt,
          timestamp: data.timestamp || (data.createdAt?.toDate ? data.createdAt.toDate().toLocaleString('vi-VN') : 'Mới đây')
        });
      });
      list.sort((a, b) => {
        const tA = a.createdAt?.seconds || 0;
        const tB = b.createdAt?.seconds || 0;
        return tB - tA;
      });
      setLeads(list);
    } catch (e) {
      console.error("Error fetching leads:", e);
    } finally {
      setLoadingLeads(false);
    }
  };

  const updateLeadStatus = async (id: string, newStatus: LeadItem['status']) => {
    try {
      await updateDoc(doc(db, 'registrations', id), { status: newStatus });
      setLeads(prev => prev.map(l => l.id === id ? { ...l, status: newStatus } : l));
    } catch (e) {
      console.error('Error updating lead status:', e);
    }
  };

  const deleteLead = async (id: string) => {
    if (!window.confirm('Bạn có chắc chắn muốn xóa lượt đăng ký này?')) return;
    try {
      await deleteDoc(doc(db, 'registrations', id));
      setLeads(prev => prev.filter(l => l.id !== id));
    } catch (e) {
      console.error('Error deleting lead:', e);
    }
  };

  const exportLeadsCSV = () => {
    if (leads.length === 0) return;
    let csv = '\uFEFFHọ và Tên,Số Điện Thoại,Dịch Vụ Quan Tâm,Lớp Cụ Thể,Chi Nhánh,Nguồn Form,URL Trang,Thời Gian,Trạng Thái\n';
    leads.forEach(l => {
      const name = `"${(l.name || '').replace(/"/g, '""')}"`;
      const phone = `"${(l.phone || '').replace(/"/g, '""')}"`;
      const service = `"${(l.service || l.course || '').replace(/"/g, '""')}"`;
      const classInterest = `"${(l.classInterest || l.course || '').replace(/"/g, '""')}"`;
      const branch = `"${(l.branch || '').replace(/"/g, '""')}"`;
      const source = `"${(l.source || '').replace(/"/g, '""')}"`;
      const pageUrl = `"${(l.pageUrl || '').replace(/"/g, '""')}"`;
      const time = `"${(l.timestamp || '').replace(/"/g, '""')}"`;
      const statusMap: Record<string, string> = { new: 'Mới', contacted: 'Đã liên hệ', closed: 'Đã chốt', cancelled: 'Hủy' };
      const status = `"${statusMap[l.status] || 'Mới'}"`;
      csv += `${name},${phone},${service},${classInterest},${branch},${source},${pageUrl},${time},${status}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ActiveFox_Leads_${new Date().toISOString().slice(0,10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  useEffect(() => {
    fetchPosts();
    fetchLeads();
  }, []);

  const handleCreateNew = () => {
    const initial = {
      slug: '', title: '', category: 'TẬP LUYỆN' as const, date: new Date().toLocaleDateString('vi-VN'),
      readTime: '5 phút đọc', excerpt: '',
      coverImg: 'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?ixlib=rb-4.0.3&auto=format&fit=crop&w=1200&q=80',
      coverImgAlt: '', coverImgCaption: '', coverImgSource: '',
      author: 'Đội ngũ chuyên môn Active Fox', authorRole: 'Tham vấn y sinh thể thao',
      metaTitle: '', metaDesc: '', focusKeyword: '', isDraft: false,
      blocks: [{ id: 'block-0', type: 'text' as const, value: '' }]
    };

    setIsEditing(true);
    setIsNew(true);
    setSlug(initial.slug);
    setTitle(initial.title);
    setCategory(initial.category);
    setDate(initial.date);
    setReadTime(initial.readTime);
    setExcerpt(initial.excerpt);
    setCoverImg(initial.coverImg);
    setCoverImgAlt(initial.coverImgAlt);
    setCoverImgCaption(initial.coverImgCaption);
    setCoverImgSource(initial.coverImgSource);
    setAuthor(initial.author);
    setAuthorRole(initial.authorRole);
    setMetaTitle(initial.metaTitle);
    setMetaDesc(initial.metaDesc);
    setFocusKeyword(initial.focusKeyword);
    setIsDraft(false);
    setReview(null);
    setPublishedAt(null);
    setBlocks(initial.blocks);

    // Bài mới trống thì chưa có gì để autosave — chốt fingerprint ngay để
    // interval autosave không ghi bừa cho tới khi khách thực sự gõ gì đó.
    lastSavedFingerprintRef.current = fingerprintOf(initial);
    setAutosaveStatus('idle');
    setLastAutosavedAt(null);

    setActiveTab('edit');
    setError(null);
  };

  const handleEdit = (post: DynamicPost) => {
    setIsEditing(true);
    setIsNew(false);
    setSlug(post.slug);
    setTitle(post.title);
    setCategory(post.category);
    setDate(post.date);
    setReadTime(post.readTime);
    setExcerpt(post.excerpt);
    setCoverImg(post.coverImg);
    setCoverImgAlt(post.coverImgAlt || '');
    setCoverImgCaption(post.coverImgCaption || '');
    setCoverImgSource(post.coverImgSource || '');
    setAuthor(post.author);
    setAuthorRole(post.authorRole);
    setMetaTitle(post.metaTitle || '');
    setMetaDesc(post.metaDesc || '');
    setFocusKeyword(post.focusKeyword || '');
    setIsDraft(!!post.draft);
    setReview(post.review || null);
    setPublishedAt(post.publishedAt ?? (post.draft ? null : 0));

    // Attempt block array deserialization from content
    let resolvedBlocks: ArticleBlock[];
    try {
      const parsed = JSON.parse(post.content);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].type) {
        resolvedBlocks = parsed;
      } else {
        // Fallback for raw text legacy posts
        resolvedBlocks = [{ id: `block-${Date.now()}`, type: 'text', value: post.content }];
      }
    } catch (_) {
      // Fallback if not valid JSON
      resolvedBlocks = [{ id: `block-${Date.now()}`, type: 'text', value: post.content }];
    }
    setBlocks(resolvedBlocks);

    // Chốt fingerprint bằng dữ liệu gốc của bài (không đọc qua state, vì setState
    // ở trên chưa kịp áp dụng trong cùng tick này) để autosave không ghi lại
    // ngay khi vừa mở bài ra đọc, chỉ ghi khi thực sự có thay đổi.
    lastSavedFingerprintRef.current = fingerprintOf({
      slug: post.slug, title: post.title, category: post.category, date: post.date,
      readTime: post.readTime, excerpt: post.excerpt, coverImg: post.coverImg,
      author: post.author, authorRole: post.authorRole,
      coverImgAlt: post.coverImgAlt || '', coverImgCaption: post.coverImgCaption || '',
      coverImgSource: post.coverImgSource || '', metaTitle: post.metaTitle || '',
      metaDesc: post.metaDesc || '', focusKeyword: post.focusKeyword || '', isDraft: !!post.draft, review: post.review || null, blocks: resolvedBlocks
    });
    setAutosaveStatus('idle');
    setLastAutosavedAt(null);

    setActiveTab('edit');
    setError(null);
  };

  const handleDelete = async (postSlug: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa bài viết "${postSlug}" không?`)) return;
    setLoading(true);
    try {
      await deleteDoc(doc(db, 'pages', 'blog', 'blocks', postSlug));
      await upsertBlogIndexEntry(postSlug, null).catch((err) => console.error('Blog index sync failed:', err));
      setSuccess('Xóa bài viết thành công!');
      setTimeout(() => setSuccess(null), 3000);
      await fetchPosts();
    } catch (e) {
      console.error("Error deleting post:", e);
      setError('Có lỗi xảy ra khi xóa bài viết. Chi tiết: ' + (e instanceof Error ? e.message : String(e)));
      setLoading(false);
    }
  };

  // Import các bài viết có sẵn (đang hardcode trong code) vào Firestore để quản lý.
  // Chỉ ghi metadata (content rỗng) — thân bài vẫn render từ JSX gốc cho tới khi
  // được biên tập trong CMS. Không ghi đè bài đã tồn tại.
  const [importing, setImporting] = useState(false);
  const handleImportLegacy = async () => {
    if (!window.confirm(`Nhập ${mockPosts.length} bài viết có sẵn vào CMS?\n\nBài đã có trong CMS sẽ được GIỮ NGUYÊN (không ghi đè). Nội dung thân bài giữ như hiện tại, bạn có thể chỉnh ảnh/tiêu đề/excerpt ngay sau khi nhập.`)) return;
    setImporting(true);
    setError(null);
    try {
      const existing = new Set(posts.map(p => p.slug));
      // Đảm bảo trang 'blog' tồn tại
      await setDoc(doc(db, 'pages', 'blog'), {
        title: 'Active Fox Blog', path: '/blog', updatedAt: Date.now()
      }, { merge: true });

      let imported = 0;
      let skipped = 0;
      for (const mp of mockPosts) {
        if (existing.has(mp.slug)) { skipped++; continue; }
        const subtitleJSON = JSON.stringify({ category: mp.category, author: mp.author, authorRole: mp.authorRole });
        const mediaUrl2JSON = JSON.stringify({ date: mp.date, readTime: mp.readTime });
        await setDoc(doc(db, 'pages', 'blog', 'blocks', mp.slug), {
          name: mp.slug,
          title: mp.title,
          description: mp.excerpt,
          content: '', // rỗng → thân bài vẫn render từ JSX gốc cho tới khi soạn lại
          mediaUrl: mp.coverImg,
          subtitle: subtitleJSON,
          mediaUrl2: mediaUrl2JSON,
          updatedAt: Date.now()
        }, { merge: true });
        imported++;
      }
      setSuccess(`Nhập xong: ${imported} bài mới, ${skipped} bài đã có (giữ nguyên).`);
      setTimeout(() => setSuccess(null), 5000);
      await fetchPosts();
    } catch (e) {
      console.error('Error importing legacy posts:', e);
      setError('Không thể nhập bài viết. Chi tiết: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setImporting(false);
    }
  };

  // Mở trình đổi ảnh bìa nhanh cho 1 bài viết hiện có
  const openImageEditor = (post: DynamicPost) => {
    setImageEditPost(post);
    setImageEditUrl(post.coverImg);
    setError(null);
  };

  // Lưu nhanh ảnh bìa mới (chỉ cập nhật field mediaUrl, không đụng nội dung bài)
  const handleQuickCoverSave = async () => {
    if (!imageEditPost) return;
    if (!imageEditUrl.trim()) {
      setError('Vui lòng chọn hoặc dán ảnh bìa trước khi lưu.');
      return;
    }
    setImageEditSaving(true);
    setError(null);
    try {
      await setDoc(
        doc(db, 'pages', 'blog', 'blocks', imageEditPost.slug),
        { mediaUrl: imageEditUrl.trim(), updatedAt: Date.now() },
        { merge: true }
      );
      setSuccess('Đã cập nhật ảnh bìa thành công!');
      setTimeout(() => setSuccess(null), 3000);
      setImageEditPost(null);
      await fetchPosts();
    } catch (e) {
      console.error('Error updating cover image:', e);
      setError('Không thể cập nhật ảnh bìa. Chi tiết: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setImageEditSaving(false);
    }
  };

  // Block management helper functions
  const addBlock = (type: 'text' | 'image' | 'heading' | 'quote' | 'card_grid' | 'faq' | 'tldr' | 'table', index: number) => {
    const newBlock: ArticleBlock = {
      id: `block-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      type,
      value: type === 'card_grid'
        ? JSON.stringify([{ title: '', description: '' }])
        : type === 'table'
        ? JSON.stringify({ header: true, rows: [['Cột 1', 'Cột 2'], ['', '']] })
        : '',
      headingType: type === 'heading' ? 'h2' : undefined,
      alignment: type === 'image' ? 'center' : undefined,
      width: type === 'image' ? 'full' : undefined,
      caption: type === 'image' ? '' : undefined,
      answer: type === 'faq' ? '' : undefined
    };

    setBlocks(prev => {
      const next = [...prev];
      next.splice(index + 1, 0, newBlock);
      return next;
    });
  };

  const removeBlock = (id: string) => {
    setBlocks(prev => {
      const next = prev.filter(b => b.id !== id);
      if (next.length === 0) {
        return [{ id: `block-${Date.now()}`, type: 'text', value: '' }];
      }
      return next;
    });
  };

  const moveBlock = (id: string, direction: 'up' | 'down') => {
    setBlocks(prev => {
      const idx = prev.findIndex(b => b.id === id);
      if (idx === -1) return prev;
      
      const newIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (newIdx < 0 || newIdx >= prev.length) return prev;
      
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[newIdx];
      next[newIdx] = temp;
      return next;
    });
  };

  const updateBlockValue = (id: string, value: string, extra?: Partial<ArticleBlock>) => {
    setBlocks(prev => prev.map(b => b.id === id ? { ...b, value, ...extra } : b));
  };

  const handleShortcutInsert = (id: string, syntax: string) => {
    setBlocks(prev => prev.map(b => {
      if (b.id === id) {
        return { ...b, value: b.value + syntax };
      }
      return b;
    }));
  };

  // Chèn link nội bộ tại vị trí con trỏ trong khối text. Nếu đang bôi đen chữ thì
  // dùng chữ đó làm anchor text; nếu không thì dùng nhãn trang/tiêu đề bài viết.
  const insertInternalLink = (blockId: string, label: string, path: string) => {
    const ta = document.getElementById(`ta-${blockId}`) as HTMLTextAreaElement | null;
    setBlocks(prev => prev.map(b => {
      if (b.id !== blockId) return b;
      let start = b.value.length;
      let end = b.value.length;
      if (ta && typeof ta.selectionStart === 'number') {
        start = ta.selectionStart;
        end = ta.selectionEnd;
      }
      const selected = b.value.slice(start, end).trim();
      const anchor = selected || label;
      const md = `[${anchor}](${path})`;
      return { ...b, value: b.value.slice(0, start) + md + b.value.slice(end) };
    }));
    setLinkPickerBlock(null);
    setLinkSearch('');
  };

  // Core Image Upload Utility (Firebase Storage + Highly Compressed Base64 Fallback)
  const uploadImageFile = async (file: File): Promise<string> => {
    let processedFile: File | Blob = file;

    // Client-side auto-optimization: resize to 1920x1080 and compress to jpeg < 180kb
    if (autoOptimizeImages) {
      try {
        processedFile = await new Promise<Blob>((resolve) => {
          const reader = new FileReader();
          reader.readAsDataURL(file);
          reader.onload = (event) => {
            const img = new Image();
            img.src = event.target?.result as string;
            img.onload = () => {
              const canvas = document.createElement('canvas');
              const targetWidth = 1920;
              const targetHeight = 1080;
              canvas.width = targetWidth;
              canvas.height = targetHeight;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                resolve(file);
                return;
              }

              // Fit and center crop to 16:9 ratio
              const imgRatio = img.width / img.height;
              const targetRatio = targetWidth / targetHeight;
              let sx = 0, sy = 0, sWidth = img.width, sHeight = img.height;

              if (imgRatio > targetRatio) {
                sWidth = img.height * targetRatio;
                sx = (img.width - sWidth) / 2;
              } else {
                sHeight = img.width / targetRatio;
                sy = (img.height - sHeight) / 2;
              }

              ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, targetWidth, targetHeight);

              // Compress as JPEG with 0.82 quality to target < 180KB
              canvas.toBlob((blob) => {
                if (blob) {
                  resolve(blob);
                } else {
                  resolve(file);
                }
              }, 'image/jpeg', 0.82);
            };
            img.onerror = () => resolve(file);
          };
          reader.onerror = () => resolve(file);
        });
      } catch (e) {
        console.warn("Client-side image processing failed, uploading original file:", e);
      }
    }

    try {
      const fileRef = ref(storage, `blog-images/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9.]/g, '_')}`);
      const snapshot = await uploadBytes(fileRef, processedFile);
      const downloadURL = await getDownloadURL(snapshot.ref);
      return downloadURL;
    } catch (storageError) {
      console.warn("Firebase Storage upload failed or not configured. Falling back to compressed Base64:", storageError);
      
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(processedFile);
        reader.onload = (event) => {
          resolve(event.target?.result as string);
        };
        reader.onerror = (err) => reject(err);
      });
    }
  };

  // Nhập bài do AI/skill viết sẵn: chọn file article.json cùng các ảnh của bài. Ảnh được
  // tải lên Storage, bài mở ra trình soạn ở trạng thái NHÁP để người duyệt đọc/sửa rồi
  // mới Xuất bản. Định dạng article.json mô tả trong .agents/skills/viet-bai-seo/SKILL.md.
  // ---- Nhập bài do AI soạn (article.json + ảnh) ----
  const AI_CATS = ['TẬP LUYỆN', 'MASSAGE', 'PHỤC HỒI'] as const;
  const aiSlugOf = (art: any) =>
    String(art.slug || art.title || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
      .replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '');

  // Chuyển article.json thành dữ liệu bài (tải ảnh lên Storage). Dùng chung cho nhập 1 bài và nhập nhiều bài.
  const buildAiArticle = async (art: any, uploadByName: (name?: string) => Promise<string>, strict = false) => {
    if (!art.title || !Array.isArray(art.blocks) || art.blocks.length === 0) {
      throw new Error('article.json thiếu title hoặc blocks.');
    }
    const TYPES = ['text', 'image', 'heading', 'quote', 'card_grid', 'faq', 'tldr', 'table'];
    const blocksOut: ArticleBlock[] = [];
    for (let i = 0; i < art.blocks.length; i++) {
      const b = art.blocks[i];
      if (!TYPES.includes(b.type)) throw new Error(`Khối #${i + 1} có type không hợp lệ: ${b.type}`);
      if (strict && b.type === 'image' && !b.file) throw new Error(`Khối #${i + 1} là ảnh nhưng chưa đóng gói (thiếu "file"). Chạy package-draft.mjs trước.`);
      const blk: ArticleBlock = { id: `ai-${Date.now()}-${i}`, type: b.type, value: String(b.value ?? '') };
      if (b.type === 'heading') blk.headingType = b.headingType === 'h3' ? 'h3' : 'h2';
      if (b.type === 'image') {
        blk.value = await uploadByName(b.file);
        blk.alignment = b.alignment || 'center';
        blk.width = b.width || 'medium';
        blk.caption = b.caption || '';
        blk.altText = b.alt || '';
        blk.imageSource = b.source || '';
      }
      if (b.type === 'faq') blk.answer = String(b.answer ?? '');
      if (b.type === 'table' && b.table) blk.value = JSON.stringify(b.table);
      if (b.type === 'card_grid' && Array.isArray(b.cards)) blk.value = JSON.stringify(b.cards);
      blocksOut.push(blk);
    }
    const coverUrl = art.cover?.file ? await uploadByName(art.cover.file) : '';
    return {
      cleanSlug: aiSlugOf(art),
      title: String(art.title),
      category: ((AI_CATS as readonly string[]).includes(art.category) ? art.category : 'TẬP LUYỆN') as 'TẬP LUYỆN' | 'MASSAGE' | 'PHỤC HỒI',
      readTime: String(art.readTime || '5 phút đọc'),
      excerpt: String(art.excerpt || ''),
      coverUrl,
      coverAlt: String(art.cover?.alt || ''),
      coverCaption: String(art.cover?.caption || ''),
      coverSource: String(art.cover?.source || ''),
      metaTitle: String(art.metaTitle || ''),
      metaDesc: String(art.metaDesc || ''),
      focusKeyword: String(art.focusKeyword || ''),
      // Bài AI luôn chờ duyệt: ghi chú tự động từ validate-article.mjs (nếu có) thành checklist.
      review: sanitizeReview({ n: Array.isArray(art.reviewNotes) ? art.reviewNotes : [] }) || ({ n: [] } as ReviewState),
      blocks: blocksOut,
    };
  };

  const handleAiImport = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const jsonFile = files.find((f) => f.name === 'article.json') || files.find((f) => f.name.toLowerCase().endsWith('.json') && f.name !== 'review-notes.json');
    if (!jsonFile) {
      setError('Hãy chọn file article.json cùng với các ảnh của bài (chọn nhiều file một lúc).');
      return;
    }
    setAiImporting(true);
    setError(null);
    try {
      const art = JSON.parse(await jsonFile.text());
      const byName = new Map(files.filter((f) => f !== jsonFile).map((f) => [f.name, f] as [string, File]));
      const uploadByName = async (name?: string) => {
        if (!name) return '';
        const f = byName.get(name) || byName.get(name.split('/').pop() || '');
        if (!f) throw new Error(`Thiếu file ảnh "${name}" trong các file đã chọn.`);
        return uploadImageFile(f);
      };
      const p = await buildAiArticle(art, uploadByName);

      setIsEditing(true);
      setIsNew(true);
      setSlug(p.cleanSlug);
      setTitle(p.title);
      setCategory(p.category);
      setDate(new Date().toLocaleDateString('vi-VN'));
      setReadTime(p.readTime);
      setExcerpt(p.excerpt);
      setCoverImg(p.coverUrl);
      setCoverImgAlt(p.coverAlt);
      setCoverImgCaption(p.coverCaption);
      setCoverImgSource(p.coverSource);
      setAuthor('Đội ngũ chuyên môn Active Fox');
      setAuthorRole('Tham vấn y sinh thể thao');
      setMetaTitle(p.metaTitle);
      setMetaDesc(p.metaDesc);
      setFocusKeyword(p.focusKeyword);
      setIsDraft(true);
      setReview(p.review);
      setPublishedAt(null);
      setBlocks(p.blocks);
      // Fingerprint rỗng -> autosave sẽ lưu bài (ở dạng nháp) ngay lần chạy kế tiếp.
      lastSavedFingerprintRef.current = '';
      setAutosaveStatus('idle');
      setLastAutosavedAt(null);
      setActiveTab('edit');
    } catch (e) {
      console.error('AI import error:', e);
      setError('Không nhập được bài: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setAiImporting(false);
      if (aiImportInputRef.current) aiImportInputRef.current.value = '';
    }
  };

  // ---- Nhập nhiều bài một lần: chọn thư mục chứa các thư mục bài (vd blog-drafts) ----
  type BulkResult = { slug: string; title: string; status: 'ok' | 'skip' | 'fail'; msg?: string };
  const [bulk, setBulk] = useState<null | { running: boolean; total: number; done: number; current: string; results: BulkResult[] }>(null);
  const bulkInputRef = useRef<HTMLInputElement>(null);

  const cleanBlocksForSave = (list: ArticleBlock[]) => list.map((b) => {
    const cleaned: ArticleBlock = { id: b.id, type: b.type, value: b.value.trim() };
    if (b.type === 'heading') cleaned.headingType = b.headingType;
    if (b.type === 'image') {
      cleaned.alignment = b.alignment;
      cleaned.width = b.width;
      cleaned.caption = b.caption?.trim();
      cleaned.altText = b.altText?.trim();
      cleaned.imageSource = b.imageSource?.trim();
    }
    if (b.type === 'faq') cleaned.answer = b.answer?.trim();
    return cleaned;
  });

  // Ghi một bài nhập từ AI thành BẢN NHÁP chờ duyệt (không bao giờ tự xuất bản).
  const saveImportedAsDraft = async (p: Awaited<ReturnType<typeof buildAiArticle>>) => {
    const subtitle = JSON.stringify({
      category: p.category,
      author: 'Đội ngũ chuyên môn Active Fox',
      authorRole: 'Tham vấn y sinh thể thao',
      ...(p.metaTitle.trim() ? { mt: p.metaTitle.trim().slice(0, 70) } : {}),
      ...(p.metaDesc.trim() ? { md: p.metaDesc.trim().slice(0, 170) } : {}),
      ...(p.focusKeyword.trim() ? { fk: p.focusKeyword.trim().slice(0, 60) } : {}),
      draft: true,
    });
    const timelineBase = {
      date: new Date().toLocaleDateString('vi-VN'),
      readTime: p.readTime,
      coverImgAlt: p.coverAlt.trim(),
      coverImgCaption: p.coverCaption.trim(),
      coverImgSource: p.coverSource.trim(),
    };
    const rvStored = reviewForStorage(p.review, 1900 - JSON.stringify(timelineBase).length - 10);
    const blockData = {
      name: p.cleanSlug,
      title: p.title.trim(),
      description: p.excerpt.trim(),
      content: JSON.stringify(cleanBlocksForSave(p.blocks)),
      mediaUrl: p.coverUrl,
      subtitle,
      mediaUrl2: JSON.stringify({ ...timelineBase, ...(rvStored ? { rv: rvStored } : {}) }),
      updatedAt: Date.now(),
    };
    await setDoc(doc(db, 'pages', 'blog', 'blocks', p.cleanSlug), blockData);
    await upsertBlogIndexEntry(p.cleanSlug, blockData).catch((err) => console.error('Blog index sync failed:', err));
  };

  const handleBulkImport = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    // Gom file theo thư mục (webkitRelativePath = "blog-drafts/<bài>/<file>")
    const groups = new Map<string, File[]>();
    for (const f of files) {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
      if (!groups.has(dir)) groups.set(dir, []);
      groups.get(dir)!.push(f);
    }
    const articles = [...groups.entries()]
      .filter(([, fs]) => fs.some((f) => f.name === 'article.json'))
      .sort((x, y) => x[0].localeCompare(y[0]));
    if (bulkInputRef.current) bulkInputRef.current.value = '';
    if (articles.length === 0) {
      setError('Không thấy file article.json nào. Hãy chọn thư mục chứa các thư mục bài (ví dụ thư mục blog-drafts).');
      return;
    }
    setError(null);
    const results: BulkResult[] = [];
    setBulk({ running: true, total: articles.length, done: 0, current: '', results: [] });

    // Bảo đảm trang cha tồn tại, giống khi lưu từng bài
    // (trang cha thường đã có sẵn; nếu ghi không được thì từng bài bên dưới sẽ tự báo lỗi quyền)
    await setDoc(doc(db, 'pages', 'blog'), { title: 'Active Fox Blog', path: '/blog', updatedAt: Date.now() }, { merge: true })
      .catch((e) => console.warn('Không cập nhật được trang cha blog:', e));

    for (let i = 0; i < articles.length; i++) {
      const [dir, fs] = articles[i];
      const jsonFile = fs.find((f) => f.name === 'article.json')!;
      let slugShown = dir.split('/').pop() || dir;
      let titleShown = slugShown;
      try {
        const art = JSON.parse(await jsonFile.text());
        slugShown = aiSlugOf(art) || slugShown;
        titleShown = String(art.title || slugShown);
        setBulk((b) => (b ? { ...b, current: titleShown } : b));
        if (!slugShown) throw new Error('Không xác định được slug.');
        // Không bao giờ ghi đè bài đã có (đã đăng hoặc đã nhập trước đó)
        const exists = await getDoc(doc(db, 'pages', 'blog', 'blocks', slugShown));
        if (exists.exists()) {
          results.push({ slug: slugShown, title: titleShown, status: 'skip', msg: 'Đã có bài cùng đường dẫn, không ghi đè.' });
        } else {
          const byName = new Map(fs.filter((f) => f !== jsonFile).map((f) => [f.name, f] as [string, File]));
          const uploadByName = async (name?: string) => {
            if (!name) return '';
            const f = byName.get(name) || byName.get(name.split('/').pop() || '');
            if (!f) throw new Error(`Thiếu file ảnh "${name}" trong thư mục.`);
            return uploadImageFile(f);
          };
          const p = await buildAiArticle(art, uploadByName, true);
          await saveImportedAsDraft(p);
          results.push({ slug: slugShown, title: titleShown, status: 'ok' });
        }
      } catch (e) {
        console.error('Bulk import error:', dir, e);
        results.push({ slug: slugShown, title: titleShown, status: 'fail', msg: e instanceof Error ? e.message : String(e) });
      }
      setBulk({ running: i < articles.length - 1, total: articles.length, done: i + 1, current: titleShown, results: [...results] });
    }
    await fetchPosts();
  };

  // Dựng payload từ state hiện tại của form. Dùng chung cho lưu thủ công và autosave
  // để 2 đường lưu không bao giờ lệch field với nhau.
  const buildArticlePayload = (cleanSlug: string, draftOverride?: boolean, pa?: number) => {
    const draftNow = draftOverride ?? isDraft;
    // Lưu ý: Firestore rules giới hạn subtitle ≤ 500 ký tự nên mt/md bị cắt cứng.
    const subtitleJSON = JSON.stringify({
      category,
      author,
      authorRole,
      ...(metaTitle.trim() ? { mt: metaTitle.trim().slice(0, 70) } : {}),
      ...(metaDesc.trim() ? { md: metaDesc.trim().slice(0, 170) } : {}),
      ...(focusKeyword.trim() ? { fk: focusKeyword.trim().slice(0, 60) } : {}),
      // Bài AI chưa được duyệt thì luôn ở dạng nháp, kể cả khi autosave/lưu với isDraft = false.
      ...(draftNow || isReviewPending(review) ? { draft: true } : {})
    });

    const timelineBase = {
      date,
      readTime,
      coverImgAlt: coverImgAlt.trim(),
      coverImgCaption: coverImgCaption.trim(),
      coverImgSource: coverImgSource.trim(),
      ...(pa ? { pa } : {})
    };
    // mediaUrl2 giới hạn 2000 ký tự theo rules: chừa chỗ cho checklist duyệt.
    const rvBudget = 1900 - JSON.stringify(timelineBase).length - 10;
    const rvStored = reviewForStorage(review, rvBudget);
    const mediaUrl2JSON = JSON.stringify({ ...timelineBase, ...(rvStored ? { rv: rvStored } : {}) });

    const cleanedBlocks = cleanBlocksForSave(blocks);

    return {
      name: cleanSlug,
      title: title.trim(),
      description: excerpt.trim(),
      content: JSON.stringify(cleanedBlocks), // Store entire blocks stack as JSON string
      mediaUrl: coverImg.trim(),
      subtitle: subtitleJSON,
      mediaUrl2: mediaUrl2JSON,
      updatedAt: Date.now()
    };
  };

  const persistArticle = async (cleanSlug: string, draftOverride?: boolean) => {
    // Đóng dấu thời điểm xuất bản đúng lúc bài chuyển từ nháp sang xuất bản (bài cũ giữ nguyên, không đóng dấu lại)
    const willBePublished = !((draftOverride ?? isDraft) || isReviewPending(review));
    let pa: number | undefined;
    if (willBePublished) {
      if (publishedAt === null) pa = Date.now();
      else if (publishedAt > 0) pa = publishedAt;
    }
    const blockData = buildArticlePayload(cleanSlug, draftOverride, pa);

    // Set page metadata as well to ensure page exists
    await setDoc(doc(db, 'pages', 'blog'), {
      title: 'Active Fox Blog',
      path: '/blog',
      updatedAt: Date.now()
    }, { merge: true });

    // Save block under 'blog' page
    await setDoc(doc(db, 'pages', 'blog', 'blocks', cleanSlug), blockData, { merge: true });
    await upsertBlogIndexEntry(cleanSlug, blockData).catch((err) => console.error('Blog index sync failed:', err));
    setPublishedAt(willBePublished ? (pa ?? 0) : null);
  };

  // Nút Xuất bản / Chuyển về nháp: đổi trạng thái VÀ lưu ngay, ở lại trang soạn bài.
  const [publishing, setPublishing] = useState(false);
  const handleSetPublished = async (publish: boolean) => {
    if (!slug.trim() || !title.trim()) { setError('Cần có đường dẫn (slug) và tiêu đề trước khi xuất bản.'); return; }
    if (publish && isReviewPending(review)) { setError('Bài do AI soạn cần người duyệt xác nhận (khung màu vàng) trước khi xuất bản.'); return; }
    const msg = publish ? 'Xuất bản bài này lên website? Khách sẽ thấy bài ngay.' : 'Chuyển bài về Nháp? Bài sẽ biến mất khỏi website.';
    if (!window.confirm(msg)) return;
    const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
    setPublishing(true);
    setError(null);
    setSuccess(null);
    try {
      await persistArticle(cleanSlug, !publish);
      setIsDraft(!publish);
      lastSavedFingerprintRef.current = fingerprintArticle(!publish);
      setLastAutosavedAt(new Date());
      setSuccess(publish ? 'Đã xuất bản. Bài hiện trên website ngay, và tự vào sitemap cho Google trong vòng ít phút.' : 'Đã chuyển về nháp, bài đã ẩn khỏi website.');
      setTimeout(() => setSuccess(null), 6000);
      fetchPosts();
    } catch (e) {
      console.error('Publish error:', e);
      setError('Không đổi được trạng thái bài. Chi tiết: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setPublishing(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug.trim()) {
      setError('Đường dẫn (Slug) không được để trống.');
      return;
    }
    const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      await persistArticle(cleanSlug);
      lastSavedFingerprintRef.current = fingerprintArticle();
      setLastAutosavedAt(new Date());

      setSuccess('Đã lưu bài viết thành công!');
      setTimeout(() => setSuccess(null), 3000);
      setIsEditing(false);
      await fetchPosts();
    } catch (e) {
      console.error("Error during save:", e);
      setError('Có lỗi xảy ra khi lưu bài viết. Chi tiết: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setSaving(false);
    }
  };

  // Chữ ký gọn của nội dung đang soạn, để autosave biết có gì thay đổi thật sự
  // chưa trước khi ghi Firestore (tránh ghi lặp khi khách chỉ đang đọc lại bài).
  // Nhận tham số tường minh thay vì đọc thẳng state, vì lúc mở bài để soạn
  // (handleCreateNew/handleEdit) cần chốt fingerprint ngay bằng giá trị vừa gán,
  // trong khi setState chưa kịp phản ánh vào state ở cùng tick đó.
  const fingerprintOf = (f: {
    slug: string; title: string; category: string; date: string; readTime: string;
    excerpt: string; coverImg: string; author: string; authorRole: string;
    coverImgAlt: string; coverImgCaption: string; coverImgSource: string;
    metaTitle: string; metaDesc: string; focusKeyword: string; isDraft: boolean; review?: ReviewState | null; blocks: ArticleBlock[];
  }) => JSON.stringify({ ...f, review: f.review ?? null });

  const fingerprintArticle = (draftOverride?: boolean) => fingerprintOf({
    slug, title, category, date, readTime, excerpt, coverImg, author, authorRole,
    coverImgAlt, coverImgCaption, coverImgSource, metaTitle, metaDesc, focusKeyword, isDraft: draftOverride ?? isDraft, review, blocks
  });

  // Autosave ngầm: không đổi màn hình, không tắt chế độ soạn, không load lại danh sách.
  // Chỉ chạy khi có slug + tiêu đề hợp lệ, và nội dung thật sự đổi so với lần lưu gần nhất.
  const autosaveArticle = async () => {
    if (!isNew && !slug.trim()) return;
    if (!slug.trim() || !title.trim()) return;
    const fp = fingerprintArticle();
    if (fp === lastSavedFingerprintRef.current) return;

    const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
    setAutosaveStatus('saving');
    try {
      await persistArticle(cleanSlug);
      lastSavedFingerprintRef.current = fp;
      setLastAutosavedAt(new Date());
      setAutosaveStatus('saved');
    } catch (e) {
      console.error('Autosave error:', e);
      setAutosaveStatus('error');
    }
  };

  // Luôn trỏ tới bản autosaveArticle mới nhất (đóng gói state hiện tại), để effect
  // đặt interval bên dưới không cần liệt kê toàn bộ field làm dependency.
  const autosaveArticleRef = useRef(autosaveArticle);
  useEffect(() => { autosaveArticleRef.current = autosaveArticle; });

  // Tự lưu mỗi 2 phút trong lúc đang soạn bài, để không mất nội dung nếu quên bấm Lưu.
  // Cố ý chỉ phụ thuộc `isEditing`: nếu liệt kê thêm title/blocks/... vào deps,
  // mỗi lần gõ chữ sẽ huỷ interval cũ và đặt lại từ đầu — gõ liên tục 2 phút thì
  // autosave không bao giờ kịp chạy. Interval chạy đều đặn, đọc state mới nhất qua ref.
  useEffect(() => {
    if (!isEditing) return;
    const AUTOSAVE_INTERVAL_MS = 2 * 60 * 1000;
    const timer = setInterval(() => { autosaveArticleRef.current(); }, AUTOSAVE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isEditing]);

  // Visual insertion dashed line between block cards
  const renderAddBlockLine = (index: number) => (
    <div className="group relative flex justify-center py-2 my-1">
      <div className="absolute inset-y-0 left-0 right-0 flex items-center" aria-hidden="true">
        <div className="w-full border-t border-dashed border-[#eceae6] group-hover:border-brand-orange/45 transition-colors" />
      </div>
      <div className="relative flex justify-center opacity-0 group-hover:opacity-100 transition-all duration-350 transform scale-95 group-hover:scale-100 z-10">
        <div className="flex gap-2.5 bg-white border border-brand-orange/40 px-4 py-2 rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
          <button 
            type="button" 
            onClick={() => addBlock('text', index)} 
            className="flex items-center gap-1.5 text-[11px] font-semibold text-[#44403c] hover:text-brand-orange transition-colors"
          >
            <Type className="w-3.5 h-3.5" /> + Chữ
          </button>
          <span className="text-neutral-300">|</span>
          <button 
            type="button" 
            onClick={() => addBlock('heading', index)} 
            className="flex items-center gap-1.5 text-[11px] font-semibold text-[#44403c] hover:text-brand-orange transition-colors"
          >
            <Heading className="w-3.5 h-3.5" /> + Tiêu đề
          </button>
          <span className="text-neutral-300">|</span>
          <button 
            type="button" 
            onClick={() => addBlock('image', index)} 
            className="flex items-center gap-1.5 text-[11px] font-semibold text-[#44403c] hover:text-brand-orange transition-colors"
          >
            <ImageIcon className="w-3.5 h-3.5" /> + Ảnh
          </button>
          <span className="text-neutral-300">|</span>
          <button 
            type="button" 
            onClick={() => addBlock('quote', index)} 
            className="flex items-center gap-1.5 text-[11px] font-semibold text-[#44403c] hover:text-brand-orange transition-colors"
          >
            <Quote className="w-3.5 h-3.5" /> + Trích dẫn
          </button>
          <span className="text-neutral-300">|</span>
          <button
            type="button"
            onClick={() => addBlock('card_grid', index)}
            className="flex items-center gap-1.5 text-[11px] font-semibold text-[#44403c] hover:text-brand-orange transition-colors"
          >
            <Grid className="w-3.5 h-3.5" /> + Khối Hộp (Grid)
          </button>
          <span className="text-neutral-300">|</span>
          <button
            type="button"
            onClick={() => addBlock('table', index)}
            className="flex items-center gap-1.5 text-[11px] font-semibold text-[#44403c] hover:text-brand-orange transition-colors"
          >
            <TableIcon className="w-3.5 h-3.5" /> + Bảng
          </button>
          <span className="text-neutral-300">|</span>
          <button
            type="button"
            onClick={() => addBlock('faq', index)}
            className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 hover:text-emerald-700 transition-colors"
            title="Khối Hỏi–Đáp: tự sinh FAQPage schema để AI (ChatGPT, Google AI) trích dẫn"
          >
            <HelpCircle className="w-3.5 h-3.5" /> + Hỏi–Đáp
          </button>
          <span className="text-neutral-300">|</span>
          <button
            type="button"
            onClick={() => addBlock('tldr', index)}
            className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 hover:text-emerald-700 transition-colors"
            title="Khối TL;DR: tóm tắt ngắn đầu bài — AI ưu tiên trích phần này"
          >
            <Sparkles className="w-3.5 h-3.5" /> + TL;DR
          </button>
        </div>
      </div>
    </div>
  );

  // Live visual preview renderer mimicking the real blog page
  const renderLiveBlocksPreview = () => {
    return (
      <div className="font-sans font-light leading-relaxed text-[#78716c] space-y-6">
        {blocks.map((block) => {
          switch (block.type) {
            case 'heading':
              if (block.headingType === 'h3') {
                return (
                  <h3 key={block.id} className="text-xl md:text-2xl font-semibold text-[#2c1d11] mt-8 mb-4 ">
                    {block.value || 'Tiêu đề nhỏ H3'}
                  </h3>
                );
              }
              return (
                <h2 key={block.id} className="text-2xl md:text-3xl font-semibold text-[#2c1d11] mt-12 mb-6 ">
                  {block.value || 'Tiêu đề lớn H2'}
                </h2>
              );
            case 'quote':
              return (
                <blockquote key={block.id} className="my-8 pl-6 border-l-4 border-brand-orange italic text-[#bd7a58] font-sans font-light text-base md:text-lg bg-neutral-50 py-4 pr-4 rounded-r-xl">
                  {block.value || 'Lời trích dẫn truyền cảm hứng hoặc lời khuyên chuyên môn.'}
                </blockquote>
              );
            case 'tldr':
              return (
                <div key={block.id} className="my-8 bg-[#f0f7f4] border border-emerald-200/70 rounded-2xl p-6">
                  <span className="text-[11px] font-semibold text-emerald-700 block mb-2">Tóm tắt nhanh</span>
                  <p className="text-[#a8a29e] font-sans text-sm md:text-base leading-relaxed m-0">{block.value || 'Nội dung tóm tắt TL;DR...'}</p>
                </div>
              );
            case 'faq':
              return (
                <div key={block.id} className="my-6 border border-neutral-200/70 rounded-2xl p-6 bg-white">
                  <h3 className="text-base md:text-lg font-bold text-[#2c1d11] font-sans m-0 mb-2 flex items-start gap-2">
                    <span className="text-[#bd7a58]">Q.</span> {block.value || 'Câu hỏi...'}
                  </h3>
                  <p className="text-[#78716c] font-sans font-light text-sm md:text-base leading-relaxed m-0 pl-6">{block.answer || 'Câu trả lời...'}</p>
                </div>
              );
            case 'image':
              const alignment = block.alignment || 'center';
              const width = block.width || 'full';
              
              let alignClass = 'mx-auto clear-both block';
              if (alignment === 'left') alignClass = 'md:float-left md:mr-8 md:mb-6 clear-none';
              if (alignment === 'right') alignClass = 'md:float-right md:ml-8 md:mb-6 clear-none';
              
              let widthClass = 'w-full';
              if (width === 'small') widthClass = 'w-full md:w-1/3';
              if (width === 'medium') widthClass = 'w-full md:w-1/2';

              return (
                <div key={block.id} className={`my-8 bg-neutral-50 p-2 border border-neutral-200/50 rounded-3xl ${alignClass} ${widthClass}`}>
                  <div className="rounded-2xl overflow-hidden aspect-[16/10] bg-neutral-100 flex items-center justify-center">
                    {block.value ? (
                      <img src={block.value} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    ) : (
                      <div className="text-[#78716c] text-xs font-sans p-6 text-center">Chưa chèn URL hình ảnh bìa</div>
                    )}
                  </div>
                  {block.caption && (
                    <p className="text-center text-xs text-[#bd7a58] italic font-sans font-light mt-3">
                      {block.caption}
                    </p>
                  )}
                </div>
              );
            case 'card_grid':
              let items: { title: string; description: string }[] = [];
              try {
                items = JSON.parse(block.value || '[]');
              } catch (_) {}
              if (!Array.isArray(items)) items = [];
              if (items.length === 0) {
                return (
                  <div key={block.id} className="my-8 p-6 border border-dashed border-neutral-300 rounded-2xl text-center text-xs text-[#78716c] font-sans">
                    Khối Hộp Grid trống...
                  </div>
                );
              }
              return (
                <div key={block.id} className="grid grid-cols-1 md:grid-cols-2 gap-6 my-8 text-left">
                  {items.map((item, idx) => {
                    const num = String(idx + 1).padStart(2, '0');
                    return (
                      <div key={idx} className="p-6 bg-white border border-neutral-200/60 rounded-2xl shadow-sm">
                        <span className="w-10 h-10 rounded-full bg-orange-50 text-brand-orange flex items-center justify-center font-bold text-lg mb-4">{num}</span>
                        <h4 className="font-bold text-[#2c1d11] mb-2 font-sans">{item.title || 'Tiêu đề thẻ'}</h4>
                        <p className="text-xs text-[#78716c] font-sans leading-relaxed">{item.description || 'Mô tả nội dung thẻ...'}</p>
                      </div>
                    );
                  })}
                </div>
              );
            case 'table': {
              let table: { header: boolean; rows: string[][] } = { header: true, rows: [] };
              try {
                const parsed = JSON.parse(block.value || '{}');
                if (Array.isArray(parsed.rows)) table = parsed;
              } catch (_) {}
              if (table.rows.length === 0) {
                return (
                  <div key={block.id} className="my-8 p-6 border border-dashed border-neutral-300 rounded-2xl text-center text-xs text-[#78716c] font-sans">
                    Bảng trống...
                  </div>
                );
              }
              return (
                <div key={block.id} className="my-8 overflow-x-auto">
                  <table className="w-full border-collapse text-sm font-sans">
                    <tbody>
                      {table.rows.map((row, r) => (
                        <tr key={r}>
                          {row.map((cell, c) =>
                            r === 0 && table.header ? (
                              <th key={c} className="border border-neutral-200 bg-neutral-50 px-4 py-2.5 text-left font-bold text-[#2c1d11]">{cell}</th>
                            ) : (
                              <td key={c} className="border border-neutral-200 px-4 py-2.5 text-[#a8a29e]">{cell}</td>
                            )
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            }
            default: // text block
              return (
                <div
                  key={block.id}
                  className="prose prose-neutral max-w-none text-[#78716c] font-sans font-light text-sm md:text-base leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: parseMarkdownToHTML(block.value) || '<p class="italic text-neutral-400">Khối văn bản trống...</p>' }}
                />
              );
          }
        })}
        <div className="clear-both"></div>
      </div>
    );
  };

  if (loading && posts.length === 0) {
    return (
      <div className="flex justify-center p-24">
        <Loader2 className="w-8 h-8 animate-spin text-brand-orange" />
      </div>
    );
  }

  // Lọc danh sách: trạng thái + từ khóa tìm kiếm áp dụng trước, rồi mới đếm theo từng chuyên mục
  const normText = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const q = normText(listQuery.trim());
  const matchesBase = (p: DynamicPost) =>
    (listStatus === 'ALL' || (listStatus === 'DRAFT') === !!p.draft) &&
    (!q || normText(`${p.title} ${p.slug} ${p.focusKeyword || ''}`).includes(q));
  const baseFiltered = posts.filter(matchesBase);
  const catCount = (c: string) => baseFiltered.filter((p) => p.category === c).length;
  const filteredPosts = baseFiltered.filter((p) => listCat === 'ALL' || p.category === listCat);
  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / POSTS_PER_PAGE));
  const curPage = Math.min(listPage, totalPages);
  const pagePosts = filteredPosts.slice((curPage - 1) * POSTS_PER_PAGE, curPage * POSTS_PER_PAGE);
  const pageWindow = (() => {
    // Hiện tối đa 5 số trang quanh trang hiện tại
    const start = Math.max(1, Math.min(curPage - 2, totalPages - 4));
    return Array.from({ length: Math.min(5, totalPages) }, (_, i) => start + i);
  })();

  return (
    <div className="p-6 md:p-10 max-w-[1480px] mx-auto pb-32">
      {success && (
        <div className="fixed top-24 right-6 bg-green-500 text-white px-6 py-4 rounded-xl shadow-lg flex items-center gap-3 z-[999] font-sans">
          <CheckCircle2 className="w-5 h-5" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-600 rounded-xl flex items-center gap-3 font-sans text-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Modal đổi ảnh bìa nhanh cho bài viết hiện có */}
      {imageEditPost && (
        <div
          className="fixed inset-0 z-[998] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm font-sans"
          onClick={() => !imageEditSaving && !imageEditUploading && setImageEditPost(null)}
        >
          <div
            className="w-full max-w-lg bg-white border border-[#eceae6] rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#eceae6] bg-[#f7f6f4]">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-amber-700" /> Đổi ảnh bìa
              </h3>
              <button
                type="button"
                onClick={() => setImageEditPost(null)}
                disabled={imageEditSaving || imageEditUploading}
                className="text-[#78716c] hover:text-[#1c1917] transition-colors disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <p className="text-xs text-[#78716c]">
                Bài viết: <span className="text-[#1c1917] font-bold">{imageEditPost.title}</span>
              </p>

              {/* Dropzone tải ảnh */}
              <div className="relative group border border-dashed border-[#eceae6] hover:border-amber-200 rounded-xl overflow-hidden bg-[#f7f6f4] transition-colors p-4 flex flex-col items-center justify-center text-center cursor-pointer min-h-[150px]">
                <input
                  type="file"
                  accept="image/*"
                  disabled={imageEditUploading || imageEditSaving}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setImageEditUploading(true);
                    setError(null);
                    try {
                      const url = await uploadImageFile(file);
                      setImageEditUrl(url);
                    } catch (err) {
                      console.error('Quick cover upload failed:', err);
                      setError('Không thể tải ảnh lên. Chi tiết: ' + (err instanceof Error ? err.message : String(err)));
                    } finally {
                      setImageEditUploading(false);
                    }
                  }}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 disabled:cursor-not-allowed"
                />
                {imageEditUploading ? (
                  <div className="flex flex-col items-center gap-2 text-amber-700">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span className="text-[11px] font-bold">Đang tải ảnh...</span>
                  </div>
                ) : imageEditUrl ? (
                  <div className="relative w-full aspect-[16/9] bg-[#f7f6f4] overflow-hidden rounded-lg">
                    <img src={imageEditUrl} alt="Ảnh bìa mới" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 text-white">
                      <Upload className="w-5 h-5 text-amber-700 animate-bounce" />
                      <span className="text-[11px] font-bold">Đổi ảnh khác</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <div className="p-3 rounded-full bg-neutral-50 group-hover:bg-amber-100 transition-all">
                      <Upload className="w-5 h-5 text-[#78716c] group-hover:text-amber-700" />
                    </div>
                    <p className="text-[11px] text-[#44403c] font-bold ">Tải ảnh bìa mới</p>
                    <p className="text-[11px] text-[#78716c]">Kéo thả hoặc click để chọn ảnh</p>
                  </div>
                )}
              </div>

              {/* URL nhập tay */}
              <div className="space-y-1">
                <span className="text-[11px] text-[#78716c] block font-bold">Hoặc dán liên kết URL ảnh</span>
                <input
                  type="text"
                  value={imageEditUrl}
                  onChange={(e) => setImageEditUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/photo-..."
                  className="w-full bg-white border border-[#eceae6] px-4 py-2.5 text-[#1c1917] focus:outline-none focus:border-amber-400 transition-colors text-xs font-mono rounded-lg"
                />
              </div>

              {HIDE_BLOG_IMAGES && (
                <div className="flex gap-2.5 items-start p-3 bg-amber-100 border border-amber-200 text-amber-900 text-xs rounded-xl leading-relaxed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Ảnh blog đang được <b>tạm ẩn toàn site</b>. Ảnh mới sẽ lưu nhưng chưa hiện ra cho khách
                    cho tới khi bật lại hiển thị ảnh (đổi <code className="bg-[#f7f6f4] px-1 rounded">HIDE_BLOG_IMAGES</code> = false).
                  </span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 px-6 py-4 border-t border-[#eceae6] bg-[#f7f6f4]">
              <button
                type="button"
                onClick={() => setImageEditPost(null)}
                disabled={imageEditSaving || imageEditUploading}
                className="px-5 py-2.5 text-xs font-semibold text-[#78716c] hover:text-[#1c1917] transition-colors disabled:opacity-40"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleQuickCoverSave}
                disabled={imageEditSaving || imageEditUploading}
                className="flex items-center gap-2 bg-amber-500 hover:bg-white hover:text-[#1c1917] text-[#1c1917] px-6 py-2.5 text-xs font-semibold transition-all rounded-full disabled:opacity-50"
              >
                {imageEditSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {imageEditSaving ? 'Đang lưu...' : 'Lưu ảnh bìa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {!isEditing ? (
        <>
          {/* CMS Main Navigation Tabs */}
          <div className="inline-flex items-center gap-1 mb-8 p-1 rounded-xl bg-[#ece9e4]">
            <button
              type="button"
              onClick={() => setMainNav('posts')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-semibold transition-all ${
                mainNav === 'posts'
                  ? 'bg-white text-[#1c1917] shadow-sm'
                  : 'text-[#78716c] hover:text-[#1c1917]'
              }`}
            >
              <FileText className="w-4 h-4" /> Bài viết blog ({posts.length})
            </button>
            <button
              type="button"
              onClick={() => setMainNav('leads')}
              className={`relative flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-semibold transition-all ${
                mainNav === 'leads'
                  ? 'bg-white text-[#1c1917] shadow-sm'
                  : 'text-[#78716c] hover:text-[#1c1917]'
              }`}
            >
              <Users className="w-4 h-4" /> Khách đăng ký ({leads.length})
              {leads.filter(l => l.status === 'new').length > 0 && (
                <span className="ml-1 px-2 py-0.5 bg-[#17120f] text-white rounded-full text-[11px] font-bold">
                  {leads.filter(l => l.status === 'new').length} mới
                </span>
              )}
            </button>
          </div>

          {mainNav === 'leads' ? (
            /* LEADS MANAGEMENT DASHBOARD */
            <div className="space-y-8 font-sans">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-[#eceae6] pb-6">
                <div>
                  <h2 className="text-3xl font-semibold mb-2">Khách Đăng Ký Tư Vấn (Leads)</h2>
                  <p className="text-[#78716c] text-sm">Danh sách khách hàng điền form đăng ký tập thử 59k/buổi / tư vấn từ website.</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={fetchLeads}
                    disabled={loadingLeads}
                    className="flex items-center gap-2 bg-[#f3f1ee] hover:bg-[#17120f] hover:text-[#1c1917] text-[#44403c] px-4 py-2.5 text-xs font-semibold transition-all rounded-xl border border-[#eceae6]"
                    title="Tải lại danh sách"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingLeads ? 'animate-spin' : ''}`} /> Tải lại
                  </button>
                  <button
                    onClick={exportLeadsCSV}
                    disabled={leads.length === 0}
                    className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-[#1c1917] px-5 py-2.5 text-xs font-semibold transition-all rounded-full shadow-lg shadow-emerald-600/30 disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5" /> Xuất Excel (CSV)
                  </button>
                </div>
              </div>

              {/* Stats Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div className="bg-white border border-[#eceae6] p-6 rounded-2xl">
                  <span className="text-xs text-[#78716c] font-bold block mb-1">Tổng Lượt Đăng Ký</span>
                  <span className="text-3xl font-semibold text-[#1c1917]">{leads.length}</span>
                </div>
                <div className="bg-white border border-amber-200 p-6 rounded-2xl">
                  <span className="text-xs text-amber-700 font-bold block mb-1">Chờ Liên Hệ (Mới)</span>
                  <span className="text-3xl font-semibold text-amber-700">{leads.filter(l => l.status === 'new').length}</span>
                </div>
                <div className="bg-white border border-emerald-200 p-6 rounded-2xl">
                  <span className="text-xs text-emerald-700 font-bold block mb-1">Đã Chốt Đơn</span>
                  <span className="text-3xl font-semibold text-emerald-700">{leads.filter(l => l.status === 'closed').length}</span>
                </div>
              </div>

              {/* Filter Bar */}
              <div className="flex flex-col sm:flex-row gap-4 justify-between items-center bg-[#f7f6f4] p-4 border border-[#eceae6] rounded-2xl">
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#78716c]" />
                  <input
                    type="text"
                    value={leadSearch}
                    onChange={(e) => setLeadSearch(e.target.value)}
                    placeholder="Tìm tên, SĐT hoặc dịch vụ..."
                    className="w-full bg-white border border-[#eceae6] pl-10 pr-4 py-2.5 text-xs text-[#1c1917] placeholder:text-[#78716c] rounded-xl focus:outline-none focus:border-brand-orange"
                  />
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <span className="text-xs text-[#78716c] font-bold whitespace-nowrap">Trạng thái:</span>
                  <select
                    value={leadStatusFilter}
                    onChange={(e) => setLeadStatusFilter(e.target.value as any)}
                    className="bg-white border border-[#eceae6] px-3 py-2 text-xs text-[#1c1917] rounded-xl focus:outline-none focus:border-brand-orange"
                  >
                    <option value="all">Tất cả ({leads.length})</option>
                    <option value="new">Mới (Chưa gọi)</option>
                    <option value="contacted">Đã liên hệ</option>
                    <option value="closed">Đã chốt</option>
                    <option value="cancelled">⚫ Hủy</option>
                  </select>
                </div>
              </div>

              {/* Leads Table */}
              <div className="bg-white border border-[#eceae6] rounded-2xl overflow-hidden shadow-xl">
                {loadingLeads ? (
                  <div className="p-12 text-center text-[#78716c] flex items-center justify-center gap-3">
                    <Loader2 className="w-5 h-5 animate-spin text-brand-orange" /> Đang tải danh sách đăng ký...
                  </div>
                ) : (() => {
                  const filtered = leads.filter(l => {
                    const matchQuery = (l.name || '').toLowerCase().includes(leadSearch.toLowerCase()) ||
                                       (l.phone || '').includes(leadSearch) ||
                                       (l.service || l.course || '').toLowerCase().includes(leadSearch.toLowerCase());
                    const matchStatus = leadStatusFilter === 'all' || l.status === leadStatusFilter;
                    return matchQuery && matchStatus;
                  });

                  if (filtered.length === 0) {
                    return (
                      <div className="p-12 text-center text-[#78716c]">
                        {leads.length === 0 ? 'Chưa có lượt đăng ký nào trong hệ thống.' : 'Không tìm thấy kết quả phù hợp.'}
                      </div>
                    );
                  }

                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#eceae6] bg-[#f7f6f4] text-[#78716c] font-bold ">
                            <th className="p-4 pl-6">Khách Hàng</th>
                            <th className="p-4">SĐT / Liên Hệ</th>
                            <th className="p-4">Dịch Vụ Quan Tâm</th>
                            <th className="p-4">Lớp Cụ Thể</th>
                            <th className="p-4">Chi Nhánh</th>
                            <th className="p-4">Nguồn Form</th>
                            <th className="p-4">Thời Gian</th>
                            <th className="p-4">Trạng Thái</th>
                            <th className="p-4 pr-6 text-right">Thao Tác</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filtered.map((lead) => {
                            const rawPhone = (lead.phone || '').replace(/[^0-9]/g, '');
                            return (
                              <tr key={lead.id} className="border-b border-[#eceae6] hover:bg-neutral-50 transition-colors">
                                <td className="p-4 pl-6 font-bold text-[#1c1917] text-sm">
                                  {lead.name}
                                </td>
                                <td className="p-4">
                                  <div className="flex items-center gap-2 font-mono text-[#44403c]">
                                    <span>{lead.phone}</span>
                                    {rawPhone && (
                                      <>
                                        <a
                                          href={`tel:${rawPhone}`}
                                          className="p-1.5 rounded bg-emerald-100 text-emerald-700 hover:bg-emerald-500 hover:text-white transition-colors"
                                          title="Gọi điện trực tiếp"
                                        >
                                          <PhoneCall className="w-3.5 h-3.5" />
                                        </a>
                                        <a
                                          href={`https://zalo.me/${rawPhone}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="p-1.5 rounded bg-blue-100 text-blue-700 hover:bg-blue-500 hover:text-white transition-colors"
                                          title="Chat Zalo với khách"
                                        >
                                          <MessageSquare className="w-3.5 h-3.5" />
                                        </a>
                                      </>
                                    )}
                                  </div>
                                </td>
                                <td className="p-4 text-[#44403c]">
                                  <span className="px-2.5 py-1 rounded bg-brand-orange/15 text-brand-orange border border-brand-orange/30 font-medium">
                                    {lead.service || 'Tư vấn chung'}
                                  </span>
                                </td>
                                <td className="p-4 text-[#44403c]">
                                  <span className="px-2.5 py-1 rounded bg-neutral-50 border border-[#eceae6] font-medium">
                                    {lead.classInterest || lead.course || '-'}
                                  </span>
                                </td>
                                <td className="p-4 text-[#78716c] text-[11px]">
                                  {lead.branch || 'Sala Q2'}
                                </td>
                                <td className="p-4 text-[#78716c] text-[11px]">
                                  {lead.source || 'Website'}
                                </td>
                                <td className="p-4 text-[#78716c] text-[11px]">
                                  {lead.timestamp || 'Mới đây'}
                                </td>
                                <td className="p-4">
                                  <select
                                    value={lead.status}
                                    onChange={(e) => updateLeadStatus(lead.id, e.target.value as any)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold focus:outline-none ${
                                      lead.status === 'new' ? 'bg-amber-100 text-amber-700 border border-amber-200' :
                                      lead.status === 'contacted' ? 'bg-blue-100 text-blue-700 border border-blue-200' :
                                      lead.status === 'closed' ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' :
                                      'bg-[#f3f1ee] text-[#78716c] border border-[#eceae6]'
                                    }`}
                                  >
                                    <option value="new" className="bg-white text-amber-700">Mới (Chưa gọi)</option>
                                    <option value="contacted" className="bg-white text-blue-700">Đã liên hệ</option>
                                    <option value="closed" className="bg-white text-emerald-700">Đã chốt đơn</option>
                                    <option value="cancelled" className="bg-white text-[#78716c]">⚫ Hủy bỏ</option>
                                  </select>
                                </td>
                                <td className="p-4 pr-6 text-right">
                                  <button
                                    onClick={() => deleteLead(lead.id)}
                                    className="p-2 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white rounded-lg transition-colors"
                                    title="Xóa lượt đăng ký"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>
            </div>
          ) : (
            /* BLOG POSTS MANAGEMENT DASHBOARD */
            <>
              <div className="mb-12 border-b border-[#eceae6] pb-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                  <h2 className="text-3xl font-semibold mb-2">Quản Lý Bài Viết</h2>
                  <p className="text-[#78716c] text-sm font-sans">Đăng tải và chỉnh sửa các bài viết chuẩn SEO cho Active Fox Blog.</p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={handleImportLegacy}
                    disabled={importing}
                    className="flex items-center gap-2 bg-[#f3f1ee] hover:bg-[#17120f] hover:text-[#1c1917] text-[#44403c] px-5 py-3.5 text-xs font-semibold transition-all rounded-xl border border-[#eceae6] disabled:opacity-50"
                    title="Nhập các bài viết có sẵn (đang hiển thị trên web) vào CMS để quản lý"
                  >
                    {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <DownloadCloud className="w-4 h-4" />}
                    {importing ? 'Đang nhập...' : 'Nhập bài có sẵn'}
                  </button>
                  <input
                    ref={aiImportInputRef}
                    type="file"
                    multiple
                    accept=".json,image/*"
                    className="hidden"
                    onChange={(e) => handleAiImport(e.target.files)}
                  />
                  <button
                    onClick={() => aiImportInputRef.current?.click()}
                    disabled={aiImporting}
                    className="flex items-center gap-2 bg-[#f3f1ee] hover:bg-[#17120f] hover:text-[#1c1917] text-[#44403c] px-5 py-3.5 text-xs font-semibold transition-all rounded-xl disabled:opacity-50"
                    title="Chọn file article.json và các ảnh do AI/skill tạo, bài sẽ vào ở dạng bản nháp"
                  >
                    {aiImporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <DownloadCloud className="w-4 h-4" />}
                    {aiImporting ? 'Đang nhập...' : 'Nhập bài từ AI'}
                  </button>
                  <input
                    ref={bulkInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                    onChange={(e) => handleBulkImport(e.target.files)}
                  />
                  <button
                    onClick={() => bulkInputRef.current?.click()}
                    disabled={aiImporting || !!bulk?.running}
                    className="flex items-center gap-2 bg-[#f3f1ee] hover:bg-[#17120f] hover:text-[#1c1917] text-[#44403c] px-5 py-3.5 text-xs font-semibold transition-all rounded-xl disabled:opacity-50"
                    title="Chọn thư mục chứa nhiều bài (vd blog-drafts): mỗi bài tự tạo thành bản nháp, bài trùng đường dẫn sẽ bị bỏ qua"
                  >
                    {bulk?.running ? <Loader2 className="w-4 h-4 animate-spin" /> : <DownloadCloud className="w-4 h-4" />}
                    {bulk?.running ? 'Đang nhập nhiều bài...' : 'Nhập nhiều bài'}
                  </button>
                  <button
                    onClick={handleCreateNew}
                    className="flex items-center gap-2 bg-brand-orange hover:bg-[#17120f] hover:text-white text-white px-6 py-3.5 text-xs font-semibold transition-all rounded-xl"
                  >
                    <Plus className="w-4 h-4" /> Viết Bài Mới
                  </button>
                </div>
              </div>

              {bulk && (
                <div className="mb-6 bg-white border border-[#eceae6] rounded-2xl p-5 md:p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="font-bold text-[#1c1917]">
                        {bulk.running ? 'Đang nhập nhiều bài...' : 'Đã nhập xong'}
                      </h3>
                      <p className="text-sm text-[#78716c] mt-0.5 truncate">
                        {bulk.running
                          ? `Bài ${Math.min(bulk.done + 1, bulk.total)} trên ${bulk.total}${bulk.current ? `: ${bulk.current}` : ''}`
                          : `${bulk.results.filter((r) => r.status === 'ok').length} bài đã tạo thành bản nháp, ${bulk.results.filter((r) => r.status === 'skip').length} bài bỏ qua, ${bulk.results.filter((r) => r.status === 'fail').length} bài lỗi. Bài nháp nằm ở đầu danh sách bên dưới, mở từng bài để duyệt.`}
                      </p>
                    </div>
                    {!bulk.running && (
                      <button type="button" onClick={() => setBulk(null)} className="p-1.5 text-[#78716c] hover:text-[#1c1917]" aria-label="Đóng">
                        <X className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                  <div className="h-2 rounded-full bg-[#f3f1ee] overflow-hidden mt-3">
                    <div className="h-full rounded-full bg-brand-orange transition-all" style={{ width: `${bulk.total ? (bulk.done / bulk.total) * 100 : 0}%` }} />
                  </div>
                  {bulk.results.length > 0 && (
                    <ul className="mt-4 space-y-1.5 max-h-64 overflow-y-auto text-sm">
                      {bulk.results.map((r, i) => (
                        <li key={`${r.slug}-${i}`} className="flex items-start gap-2">
                          {r.status === 'ok' ? <CheckCircle2 className="w-4 h-4 text-green-600 mt-0.5 shrink-0" /> : r.status === 'skip' ? <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />}
                          <span className="min-w-0">
                            <span className="font-semibold text-[#1c1917]">{r.title}</span>
                            <span className={r.status === 'ok' ? 'text-green-700' : r.status === 'skip' ? 'text-amber-700' : 'text-red-600'}>
                              {' · '}{r.status === 'ok' ? 'đã tạo bản nháp' : r.status === 'skip' ? `bỏ qua: ${r.msg}` : `lỗi: ${r.msg}`}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {posts.length > 0 && xmas.on && (
                <PostTree
                  posts={posts}
                  onPick={(p) => { setListQuery(p.slug); setListCat('ALL'); setListStatus('ALL'); setListPage(1); }}
                />
              )}

              {posts.length > 0 && (
                <div className="mb-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {([['ALL', 'Tất cả', baseFiltered.length], ['TẬP LUYỆN', 'Tập luyện', catCount('TẬP LUYỆN')], ['MASSAGE', 'Massage', catCount('MASSAGE')], ['PHỤC HỒI', 'Phục hồi', catCount('PHỤC HỒI')]] as const).map(([key, label, n]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => { setListCat(key); setListPage(1); }}
                        className={`px-4 py-2 rounded-full text-xs font-bold border transition-colors ${listCat === key ? 'bg-[#1c1917] text-white border-[#1c1917]' : 'bg-white text-[#44403c] border-[#d6d3d1] hover:border-[#1c1917]'}`}
                      >
                        {label} <span className={listCat === key ? 'text-white/70' : 'text-[#78716c]'}>({n})</span>
                      </button>
                    ))}
                    <span className="mx-1 h-5 w-px bg-[#e7e2dc] hidden md:block" />
                    {([['ALL', 'Mọi trạng thái'], ['PUBLISHED', 'Đã xuất bản'], ['DRAFT', 'Nháp']] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => { setListStatus(key); setListPage(1); }}
                        className={`px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors ${listStatus === key ? 'bg-brand-orange text-white border-brand-orange' : 'bg-white text-[#44403c] border-[#d6d3d1] hover:border-brand-orange'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="relative max-w-md">
                    <Search className="w-4 h-4 text-[#78716c] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      value={listQuery}
                      onChange={(e) => { setListQuery(e.target.value); setListPage(1); }}
                      placeholder="Tìm theo tiêu đề, slug hoặc từ khóa..."
                      className="w-full bg-white border border-[#d6d3d1] rounded-xl pl-10 pr-9 py-2.5 text-sm text-[#1c1917] focus:outline-none focus:border-brand-orange"
                    />
                    {listQuery && (
                      <button type="button" onClick={() => { setListQuery(''); setListPage(1); }} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#78716c] hover:text-[#1c1917]" aria-label="Xóa tìm kiếm">
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="bg-white border border-[#eceae6] rounded-2xl overflow-hidden">
                {posts.length === 0 ? (
                  <div className="p-12 text-center text-[#78716c] font-sans">
                    Chưa có bài viết động nào được tạo. Nhấn "Viết Bài Mới" để bắt đầu!
                  </div>
                ) : (
                  <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse font-sans">
                      <thead>
                        <tr className="border-b border-[#eceae6] bg-[#f7f6f4] text-[#78716c] text-xs font-bold ">
                          <th className="p-4 pl-6">Ảnh / Tiêu đề</th>
                          <th className="p-4">Chuyên mục</th>
                          <th className="p-4">Tác giả</th>
                          <th className="p-4">Ngày đăng</th>
                          <th className="p-4 pr-6 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagePosts.map((post) => (
                          <tr key={post.slug} className="border-b border-[#eceae6] hover:bg-neutral-50 transition-colors">
                            <td className="p-4 pl-6 max-w-md">
                              <div className="flex items-center gap-4">
                                <div className="w-16 h-10 rounded-md bg-[#f3f1ee] flex-shrink-0 overflow-hidden flex items-center justify-center relative border border-[#eceae6]">
                                  {post.coverImg ? (
                                    <img
                                      src={post.coverImg}
                                      alt=""
                                      referrerPolicy="no-referrer"
                                      onError={(e) => {
                                        (e.currentTarget as HTMLImageElement).style.display = 'none';
                                      }}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <ImageIcon className="w-4 h-4 text-[#78716c]" />
                                  )}
                                </div>
                                <div>
                                  <p className="font-bold text-[#1c1917] line-clamp-1">
                                    {post.draft && <span className="mr-2 align-middle text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200">{isReviewPending(post.review) ? 'Nháp · chờ duyệt' : 'Nháp'}</span>}
                                    {post.title}
                                  </p>
                                  <p className="text-xs text-[#78716c] font-mono mt-1">slug: {post.slug}</p>
                                </div>
                              </div>
                            </td>
                            <td className="p-4">
                              <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${
                                post.category === 'TẬP LUYỆN' ? 'bg-[#f6ece4] text-[#9a5a35]' :
                                post.category === 'MASSAGE' ? 'bg-[#f5f0df] text-[#8a6d1f]' :
                                'bg-[#e8eef7] text-[#3d5a86]'
                              }`}>
                                {post.category}
                              </span>
                            </td>
                            <td className="p-4 text-sm text-[#44403c]">
                              <p className="font-bold">{post.author}</p>
                              <p className="text-xs text-[#78716c] line-clamp-1">{post.authorRole}</p>
                            </td>
                            <td className="p-4 text-xs text-[#78716c]">{post.date}</td>
                            <td className="p-4 pr-6 text-right">
                              <div className="flex justify-end gap-2">
                                <button
                                  onClick={() => openImageEditor(post)}
                                  className="p-2.5 bg-[#f3f1ee] hover:bg-[#e7e2dc] text-[#44403c] rounded-lg transition-colors"
                                  title="Đổi ảnh bìa nhanh"
                                >
                                  <ImageIcon className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleEdit(post)}
                                  className="p-2.5 bg-[#f3f1ee] hover:bg-brand-orange text-[#44403c] hover:text-white rounded-lg transition-colors"
                                  title="Sửa toàn bộ bài viết"
                                >
                                  <Edit className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDelete(post.slug)}
                                  className="p-2.5 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white rounded-lg transition-colors"
                                  title="Xóa bài viết"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {filteredPosts.length === 0 && (
                    <div className="p-10 text-center text-sm text-[#78716c] font-sans">
                      Không có bài nào khớp bộ lọc.{' '}
                      <button
                        type="button"
                        onClick={() => { setListCat('ALL'); setListStatus('ALL'); setListQuery(''); setListPage(1); }}
                        className="font-semibold text-brand-orange hover:underline"
                      >
                        Xóa bộ lọc
                      </button>
                    </div>
                  )}

                  {filteredPosts.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-[#eceae6] bg-[#faf9f7] font-sans">
                      <span className="text-xs text-[#78716c]">
                        Hiển thị {(curPage - 1) * POSTS_PER_PAGE + 1}–{Math.min(curPage * POSTS_PER_PAGE, filteredPosts.length)} trên {filteredPosts.length} bài
                      </span>
                      {totalPages > 1 && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setListPage(curPage - 1)}
                            disabled={curPage === 1}
                            className="p-2 rounded-lg border border-[#d6d3d1] bg-white text-[#44403c] hover:border-[#1c1917] disabled:opacity-35 disabled:cursor-not-allowed"
                            aria-label="Trang trước"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          {pageWindow[0] > 1 && <span className="px-1 text-xs text-[#78716c]">…</span>}
                          {pageWindow.map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setListPage(n)}
                              className={`min-w-[36px] px-2.5 py-2 rounded-lg text-xs font-bold border transition-colors ${n === curPage ? 'bg-[#1c1917] text-white border-[#1c1917]' : 'bg-white text-[#44403c] border-[#d6d3d1] hover:border-[#1c1917]'}`}
                            >
                              {n}
                            </button>
                          ))}
                          {pageWindow[pageWindow.length - 1] < totalPages && <span className="px-1 text-xs text-[#78716c]">…</span>}
                          <button
                            type="button"
                            onClick={() => setListPage(curPage + 1)}
                            disabled={curPage === totalPages}
                            className="p-2 rounded-lg border border-[#d6d3d1] bg-white text-[#44403c] hover:border-[#1c1917] disabled:opacity-35 disabled:cursor-not-allowed"
                            aria-label="Trang sau"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                  </>
                )}
              </div>
            </>
          )}
        </>
      ) : (
        <form onSubmit={handleSave} className="space-y-8 font-sans">
          <div className="border-b border-[#eceae6] pb-6 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="flex items-center gap-2 text-[#78716c] hover:text-[#1c1917] transition-colors text-xs font-semibold "
            >
              <ArrowLeft className="w-4 h-4" /> Quay Lại
            </button>
            <div className="flex flex-col items-center gap-1">
              <h2 className="text-xl font-semibold text-center">
                {isNew ? 'Viết Bài Mới' : 'Chỉnh Sửa Bài Viết'}
              </h2>
              <span className="text-[11px] text-[#78716c] h-4">
                {autosaveStatus === 'saving' && 'Đang tự động lưu…'}
                {autosaveStatus === 'error' && <span className="text-red-600">Tự động lưu lỗi, nhớ bấm Lưu bài viết</span>}
                {autosaveStatus === 'saved' && lastAutosavedAt &&
                  `Đã tự động lưu lúc ${lastAutosavedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`}
              </span>
              <span
                className={`text-xs font-bold px-3 py-1 rounded-full border ${
                  isReviewPending(review) ? 'border-amber-200 text-amber-800 bg-amber-100'
                  : isDraft ? 'border-amber-200 text-amber-800 bg-amber-100'
                  : 'border-green-200 text-green-800 bg-green-100'
                }`}
              >
                {isReviewPending(review) ? 'Nháp · chờ người duyệt' : isDraft ? 'Nháp · khách chưa thấy bài này' : 'Đang hiển thị trên website'}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="submit"
                disabled={saving || publishing}
                className="flex items-center gap-2 bg-white border border-[#d6d3d1] hover:border-[#1c1917] text-[#1c1917] px-5 py-3 text-xs font-semibold transition-all rounded-xl disabled:opacity-50"
                title="Lưu thay đổi và quay về danh sách. Không đổi trạng thái hiển thị."
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {saving ? 'Đang lưu...' : 'Lưu bài viết'}
              </button>
              {isDraft || isReviewPending(review) ? (
                <button
                  type="button"
                  onClick={() => handleSetPublished(true)}
                  disabled={publishing || saving || isReviewPending(review)}
                  className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-6 py-3 text-xs font-bold transition-all rounded-xl disabled:opacity-40 disabled:cursor-not-allowed"
                  title={isReviewPending(review) ? 'Cần người duyệt xác nhận ở khung màu vàng trước khi xuất bản.' : 'Xuất bản bài lên website'}
                >
                  {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  Xuất bản
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSetPublished(false)}
                  disabled={publishing || saving}
                  className="flex items-center gap-2 bg-white border border-amber-300 text-amber-800 hover:bg-amber-50 px-5 py-3 text-xs font-bold transition-all rounded-xl disabled:opacity-50"
                  title="Ẩn bài khỏi website"
                >
                  {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Chuyển về nháp
                </button>
              )}
            </div>
          </div>

          {review && (
            <ReviewGate
              key={`${(review.n || []).length}-${review.by ? 'done' : 'todo'}`}
              review={review}
              onConfirm={(by, role) => setReview({ by, ...(role ? { role } : {}), at: new Date().toLocaleDateString('vi-VN') })}
              onReopen={() => { setReview({ n: [] }); setIsDraft(true); }}
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Main Form Fields */}
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white border border-[#eceae6] rounded-2xl p-6 md:p-8 space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#78716c] block">
                    Đường dẫn bài viết (Slug)
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!isNew}
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, '-'))}
                    placeholder="chan-thuong-pickleball-va-bai-tap-bo-tro"
                    className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors disabled:opacity-50 font-mono rounded-xl"
                  />
                  {isNew && (
                    <p className="text-[11px] text-[#78716c]">
                      * Dùng làm ID tài liệu và URL bài viết. Chỉ cho phép chữ thường, số, dấu gạch ngang (ví dụ: `bai-viet-seo-moi`). Không thể chỉnh sửa sau khi tạo.
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#78716c] block">
                    Tiêu Đề Bài Viết
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Nhập tiêu đề chính bài viết..."
                    className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors rounded-xl"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#78716c] block">
                    Tóm Tắt Bài Viết (Excerpt)
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={excerpt}
                    onChange={(e) => setExcerpt(e.target.value)}
                    placeholder="Mô tả ngắn gọn, hấp dẫn về nội dung bài viết để kích thích người đọc và tối ưu hóa SEO Google..."
                    className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors resize-y min-h-[80px] rounded-xl"
                  />
                </div>

                <div className="space-y-4">
                  {/* Tab switches */}
                  <div className="flex border-b border-[#eceae6] mb-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('edit')}
                      className={`px-5 py-2.5 text-xs font-semibold border-b-2 transition-all ${
                        activeTab === 'edit'
                          ? 'border-brand-orange text-brand-orange font-bold font-semibold'
                          : 'border-transparent text-[#78716c] hover:text-[#1c1917]'
                      }`}
                    >
                      ✍️ Soạn Thảo Khối (Notion)
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('preview')}
                      className={`px-5 py-2.5 text-xs font-semibold border-b-2 transition-all ${
                        activeTab === 'preview'
                          ? 'border-brand-orange text-brand-orange font-bold font-semibold'
                          : 'border-transparent text-[#78716c] hover:text-[#1c1917]'
                      }`}
                    >
                      👁️ Xem Trước Bài Viết
                    </button>
                  </div>

                  {activeTab === 'edit' ? (
                    <div className="space-y-1">
                      {/* Insertion dashed line at the top */}
                      {renderAddBlockLine(-1)}
                      
                      {/* Blocks list stack */}
                      {blocks.map((block, index) => (
                        <div key={block.id} className="space-y-1">
                          <div className="bg-neutral-50 border border-[#eceae6] rounded-2xl overflow-hidden shadow-md">
                            {/* Block header */}
                            <div className="bg-white px-4 py-2 flex justify-between items-center border-b border-[#eceae6] text-[11px] font-bold text-[#78716c] ">
                              <div className="flex items-center gap-2">
                                <span className="text-[#a8a29e]">#{index + 1}</span>
                                <span className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] ${
                                  block.type === 'heading' ? 'bg-blue-100 text-blue-700' :
                                  block.type === 'image' ? 'bg-amber-100 text-amber-700' :
                                  block.type === 'quote' ? 'bg-purple-100 text-purple-700' :
                                  block.type === 'card_grid' ? 'bg-emerald-100 text-emerald-700' :
                                  block.type === 'faq' ? 'bg-teal-100 text-teal-800' :
                                  block.type === 'tldr' ? 'bg-cyan-100 text-cyan-800' :
                                  block.type === 'table' ? 'bg-orange-100 text-orange-700' :
                                  'bg-[#f3f1ee] text-[#44403c]'
                                }`}>
                                  {block.type === 'heading' && <Heading className="w-3 h-3" />}
                                  {block.type === 'image' && <ImageIcon className="w-3 h-3" />}
                                  {block.type === 'quote' && <Quote className="w-3 h-3" />}
                                  {block.type === 'text' && <Type className="w-3 h-3" />}
                                  {block.type === 'card_grid' && <Grid className="w-3 h-3" />}
                                  {block.type === 'faq' && <HelpCircle className="w-3 h-3" />}
                                  {block.type === 'tldr' && <Sparkles className="w-3 h-3" />}
                                  {block.type === 'table' && <TableIcon className="w-3 h-3" />}
                                  {block.type === 'heading' ? `Tiêu đề ${block.headingType || 'h2'}` : block.type === 'image' ? 'Hình ảnh' : block.type === 'quote' ? 'Trích dẫn' : block.type === 'card_grid' ? 'Khối Hộp (Grid)' : block.type === 'faq' ? 'Hỏi–Đáp (GEO)' : block.type === 'tldr' ? 'TL;DR (GEO)' : block.type === 'table' ? 'Bảng' : 'Văn bản'}
                                </span>
                              </div>
                              
                              <div className="flex items-center gap-3">
                                {/* Up/Down block switches */}
                                <div className="flex items-center bg-[#f7f6f4] border border-[#eceae6] rounded-md overflow-hidden">
                                  <button
                                    type="button"
                                    disabled={index === 0}
                                    onClick={() => moveBlock(block.id, 'up')}
                                    className="p-1.5 hover:bg-[#f3f1ee] text-[#78716c] hover:text-[#1c1917] transition-colors disabled:opacity-20"
                                  >
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={index === blocks.length - 1}
                                    onClick={() => moveBlock(block.id, 'down')}
                                    className="p-1.5 border-l border-[#eceae6] hover:bg-[#f3f1ee] text-[#78716c] hover:text-[#1c1917] transition-colors disabled:opacity-20"
                                  >
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeBlock(block.id)}
                                  className="p-1.5 hover:bg-red-50 text-red-500 hover:text-red-600 rounded transition-colors"
                                  title="Xóa khối này"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Block Editors */}
                            <div className="p-4 bg-white">
                              {block.type === 'text' && (
                                <div className="space-y-2">
                                  {/* Text Editor Toolbar */}
                                  <div className="relative flex items-center gap-1.5 bg-[#f7f6f4] px-3 py-1.5 border border-[#eceae6] rounded-lg text-[#78716c]">
                                    <button
                                      type="button"
                                      onClick={() => handleShortcutInsert(block.id, '**Chữ đậm**')}
                                      className="p-1 hover:bg-[#f3f1ee] hover:text-[#1c1917] rounded transition-colors"
                                      title="Chữ in đậm"
                                    >
                                      <Bold className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleShortcutInsert(block.id, '*Chữ nghiêng*')}
                                      className="p-1 hover:bg-[#f3f1ee] hover:text-[#1c1917] rounded transition-colors"
                                      title="Chữ in nghiêng"
                                    >
                                      <Italic className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleShortcutInsert(block.id, '[Mô tả link](https://...)')}
                                      className="p-1 hover:bg-[#f3f1ee] hover:text-[#1c1917] rounded transition-colors"
                                      title="Chèn link ngoài (mở tab mới)"
                                    >
                                      <LinkIcon className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setLinkPickerBlock(prev => prev === block.id ? null : block.id);
                                        setLinkSearch('');
                                      }}
                                      className={`flex items-center gap-1 px-1.5 py-1 rounded transition-colors text-[11px] font-bold ${
                                        linkPickerBlock === block.id
                                          ? 'bg-brand-orange/20 text-brand-orange'
                                          : 'hover:bg-[#f3f1ee] hover:text-[#1c1917]'
                                      }`}
                                      title="Chèn link nội bộ (bài viết / trang dịch vụ)"
                                    >
                                      <Link2 className="w-3.5 h-3.5" /> Nội bộ
                                    </button>
                                    <span className="text-neutral-300 font-light">|</span>
                                    <button
                                      type="button"
                                      onClick={() => handleShortcutInsert(block.id, '* Dòng liệt kê mới')}
                                      className="p-1 hover:bg-[#f3f1ee] hover:text-[#1c1917] rounded transition-colors"
                                      title="Dòng danh sách dấu chấm"
                                    >
                                      <List className="w-3.5 h-3.5" />
                                    </button>

                                    {/* Internal link picker dropdown */}
                                    {linkPickerBlock === block.id && (
                                      <div className="absolute top-full left-0 mt-2 w-[340px] max-w-[90vw] bg-white border border-brand-orange/30 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.6)] z-30 overflow-hidden">
                                        <div className="flex items-center justify-between px-3 py-2 border-b border-[#eceae6] bg-[#f7f6f4]">
                                          <span className="text-[11px] font-semibold text-brand-orange">Chèn link nội bộ</span>
                                          <button
                                            type="button"
                                            onClick={() => setLinkPickerBlock(null)}
                                            className="text-[#78716c] hover:text-[#1c1917] transition-colors"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                        <div className="p-2 border-b border-[#eceae6]">
                                          <div className="flex items-center gap-2 bg-white border border-[#eceae6] rounded-lg px-2.5 py-1.5">
                                            <Search className="w-3.5 h-3.5 text-[#78716c] flex-shrink-0" />
                                            <input
                                              type="text"
                                              autoFocus
                                              value={linkSearch}
                                              onChange={(e) => setLinkSearch(e.target.value)}
                                              placeholder="Tìm bài viết hoặc trang..."
                                              className="w-full bg-transparent text-xs text-[#1c1917] focus:outline-none font-sans"
                                            />
                                          </div>
                                          <p className="text-[11px] text-[#78716c] mt-1.5 px-0.5 font-sans">
                                            Mẹo: bôi đen chữ trước khi chọn để biến chữ đó thành link.
                                          </p>
                                        </div>
                                        <div className="max-h-64 overflow-y-auto py-1">
                                          {(() => {
                                            const q = linkSearch.trim().toLowerCase();
                                            const pageItems = INTERNAL_PAGES
                                              .filter(p => !q || p.label.toLowerCase().includes(q) || p.path.includes(q))
                                              .map(p => ({ key: `page-${p.path}`, label: p.label, path: p.path, kind: 'Trang' }));
                                            const postItems = posts
                                              .filter(p => p.slug !== slug)
                                              .filter(p => !q || p.title.toLowerCase().includes(q) || p.slug.includes(q))
                                              .map(p => ({ key: `post-${p.slug}`, label: p.title, path: `/blog/${p.slug}`, kind: 'Bài viết' }));
                                            const items = [...pageItems, ...postItems];
                                            if (items.length === 0) {
                                              return <p className="px-3 py-4 text-center text-xs text-[#78716c] font-sans">Không tìm thấy kết quả.</p>;
                                            }
                                            return items.map(item => (
                                              <button
                                                key={item.key}
                                                type="button"
                                                onClick={() => insertInternalLink(block.id, item.label, item.path)}
                                                className="w-full text-left px-3 py-2 hover:bg-brand-orange/10 transition-colors group flex items-start gap-2"
                                              >
                                                <span className={`mt-0.5 text-[8px] font-bold px-1.5 py-0.5 rounded flex-shrink-0 ${
                                                  item.kind === 'Bài viết' ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'
                                                }`}>
                                                  {item.kind}
                                                </span>
                                                <span className="min-w-0">
                                                  <span className="block text-xs text-[#44403c] group-hover:text-[#1c1917] line-clamp-1 font-sans">{item.label}</span>
                                                  <span className="block text-[11px] text-[#78716c] font-mono truncate">{item.path}</span>
                                                </span>
                                              </button>
                                            ));
                                          })()}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                  <textarea
                                    id={`ta-${block.id}`}
                                    rows={5}
                                    required
                                    value={block.value}
                                    onChange={(e) => updateBlockValue(block.id, e.target.value)}
                                    placeholder="Gõ văn bản bài viết của bạn tại đây... Sử dụng toolbar bên trên hoặc gõ định dạng Notion/Markdown cơ bản."
                                    className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors font-sans resize-y text-sm leading-relaxed rounded-xl"
                                  />
                                </div>
                              )}

                              {block.type === 'heading' && (
                                <div className="space-y-4">
                                  <div className="flex items-center gap-3">
                                    <span className="text-xs text-[#78716c] font-bold block">Cấp bậc tiêu đề:</span>
                                    <div className="flex bg-white border border-[#eceae6] rounded-lg overflow-hidden">
                                      <button
                                        type="button"
                                        onClick={() => updateBlockValue(block.id, block.value, { headingType: 'h2' })}
                                        className={`px-3 py-1 text-[11px] font-bold ${
                                          block.headingType !== 'h3'
                                            ? 'bg-brand-orange text-white'
                                            : 'text-[#78716c] hover:text-[#1c1917] hover:bg-[#f3f1ee]'
                                        }`}
                                      >
                                        H2 (Mục lớn)
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => updateBlockValue(block.id, block.value, { headingType: 'h3' })}
                                        className={`px-3 py-1 text-[11px] font-bold border-l border-[#eceae6] ${
                                          block.headingType === 'h3'
                                            ? 'bg-brand-orange text-white'
                                            : 'text-[#78716c] hover:text-[#1c1917] hover:bg-[#f3f1ee]'
                                        }`}
                                      >
                                        H3 (Mục phụ)
                                      </button>
                                    </div>
                                  </div>
                                  <input
                                    type="text"
                                    required
                                    value={block.value}
                                    onChange={(e) => updateBlockValue(block.id, e.target.value)}
                                    placeholder={block.headingType === 'h3' ? 'Nhập tiêu đề mục nhỏ...' : 'Nhập tiêu đề mục lớn...'}
                                    className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors font-sans text-sm font-bold rounded-xl"
                                  />
                                </div>
                              )}

                              {block.type === 'quote' && (
                                <textarea
                                  rows={3}
                                  required
                                  value={block.value}
                                  onChange={(e) => updateBlockValue(block.id, e.target.value)}
                                  placeholder="Nhập câu trích dẫn hoặc chia sẻ tâm đắc của chuyên gia..."
                                  className="w-full bg-white border border-l-4 border-l-brand-orange border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors font-sans italic text-sm rounded-xl"
                                />
                              )}

                              {block.type === 'faq' && (
                                <div className="space-y-3">
                                  <p className="text-xs text-[#57534e] font-sans leading-relaxed">
                                    Khối Hỏi–Đáp tự sinh <b>FAQPage schema</b> — giúp AI (ChatGPT, Google AI Overviews, Perplexity) trích dẫn bài viết. Trả lời trực tiếp, gọn 2-3 câu.
                                  </p>
                                  <div className="space-y-1">
                                    <span className="text-[11px] text-[#78716c] block font-bold">Câu hỏi</span>
                                    <input
                                      type="text"
                                      required
                                      value={block.value}
                                      onChange={(e) => updateBlockValue(block.id, e.target.value)}
                                      placeholder="Ví dụ: Đau cổ vai gáy bao lâu thì nên đi trị liệu?"
                                      className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-teal-400 transition-colors font-sans text-sm font-bold"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <span className="text-[11px] text-[#78716c] block font-bold">Câu trả lời (2-3 câu, đi thẳng vào đáp án)</span>
                                    <textarea
                                      rows={3}
                                      required
                                      value={block.answer || ''}
                                      onChange={(e) => updateBlockValue(block.id, block.value, { answer: e.target.value })}
                                      placeholder="Trả lời trực tiếp ngay câu đầu tiên. Sau đó bổ sung 1-2 câu ngữ cảnh nếu cần."
                                      className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-teal-400 transition-colors font-sans text-sm resize-y"
                                    />
                                  </div>
                                </div>
                              )}

                              {block.type === 'tldr' && (
                                <div className="space-y-2">
                                  <p className="text-xs text-[#57534e] font-sans leading-relaxed">
                                    <b>TL;DR</b> — tóm tắt 2-4 câu đặt đầu bài. AI và người đọc lướt đều ưu tiên phần này. Nên đặt khối này ở vị trí #1.
                                  </p>
                                  <textarea
                                    rows={4}
                                    required
                                    value={block.value}
                                    onChange={(e) => updateBlockValue(block.id, e.target.value)}
                                    placeholder="Tóm tắt: bài này trả lời câu hỏi gì, kết luận chính là gì, con số quan trọng nhất..."
                                    className="w-full bg-white border border-l-4 border-l-cyan-400 border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-cyan-400 transition-colors font-sans text-sm resize-y"
                                  />
                                </div>
                              )}

                              {block.type === 'image' && (
                                <div className="space-y-4">
                                  {/* Image File Uploader Dropzone */}
                                  <div className="space-y-1">
                                    <span className="text-[11px] text-[#78716c] block font-bold flex justify-between items-center">
                                      <span>Tải Ảnh Lên</span>
                                      {uploadingBlocks[block.id] && (
                                        <span className="text-[11px] text-brand-orange lowercase flex items-center gap-1 font-sans font-normal">
                                          <Loader2 className="w-2.5 h-2.5 animate-spin" /> đang tải...
                                        </span>
                                      )}
                                    </span>
                                    
                                    <div className="relative group border border-dashed border-[#eceae6] hover:border-brand-orange/40 rounded-xl overflow-hidden bg-[#f7f6f4] transition-colors p-4 flex flex-col items-center justify-center text-center cursor-pointer min-h-[100px]">
                                      <input
                                        type="file"
                                        accept="image/*"
                                        disabled={uploadingBlocks[block.id]}
                                        onChange={async (e) => {
                                          const file = e.target.files?.[0];
                                          if (!file) return;
                                          
                                          setUploadingBlocks(prev => ({ ...prev, [block.id]: true }));
                                          setError(null);
                                          try {
                                            const url = await uploadImageFile(file);
                                            updateBlockValue(block.id, url);
                                          } catch (err) {
                                            console.error("Block image upload failed:", err);
                                            setError("Không thể tải lên hình ảnh khối. Chi tiết: " + (err instanceof Error ? err.message : String(err)));
                                          } finally {
                                            setUploadingBlocks(prev => ({ ...prev, [block.id]: false }));
                                          }
                                        }}
                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 disabled:cursor-not-allowed"
                                      />
                                      
                                      {block.value ? (
                                        <div className="relative w-full aspect-[16/10] bg-[#f7f6f4] overflow-hidden rounded-lg">
                                          <img src={block.value} alt="Block content" referrerPolicy="no-referrer" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                                          <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 text-white">
                                            <Upload className="w-5 h-5 text-brand-orange animate-bounce" />
                                            <span className="text-[11px] font-bold">Đổi hình ảnh</span>
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="flex flex-col items-center gap-2 py-1">
                                          <div className="p-2.5 rounded-full bg-neutral-50 group-hover:bg-brand-orange/10 group-hover:text-brand-orange transition-all">
                                            <Upload className="w-4 h-4 text-[#78716c] group-hover:text-brand-orange" />
                                          </div>
                                          <div>
                                            <p className="text-[11px] text-[#44403c] font-bold ">Chọn ảnh từ máy tính</p>
                                            <p className="text-[8px] text-[#78716c] font-sans mt-0.5">Kéo thả hoặc click vào đây</p>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* URL input fallback */}
                                  <div className="space-y-1">
                                    <span className="text-[11px] text-[#78716c] block font-bold">Hoặc dùng Liên kết hình ảnh (URL)</span>
                                    <input
                                      type="text"
                                      required
                                      value={block.value}
                                      onChange={(e) => updateBlockValue(block.id, e.target.value)}
                                      placeholder="https://images.unsplash.com/photo-..."
                                      className="w-full bg-white border border-[#eceae6] px-4 py-2 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors text-xs font-mono rounded-lg"
                                    />
                                  </div>

                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {/* Alignment controls */}
                                    <div className="space-y-2">
                                      <span className="text-[11px] text-[#78716c] block font-bold">Căn lề ảnh</span>
                                      <div className="flex bg-white border border-[#eceae6] rounded-lg overflow-hidden w-fit">
                                        <button
                                          type="button"
                                          onClick={() => updateBlockValue(block.id, block.value, { alignment: 'left' })}
                                          className={`p-2 ${block.alignment === 'left' ? 'bg-brand-orange text-white' : 'text-[#78716c] hover:text-[#1c1917] hover:bg-[#f3f1ee]'}`}
                                          title="Căn trái (Chữ bao quanh)"
                                        >
                                          <AlignLeft className="w-4 h-4" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => updateBlockValue(block.id, block.value, { alignment: 'center' })}
                                          className={`p-2 border-l border-[#eceae6] ${block.alignment === 'center' || !block.alignment ? 'bg-brand-orange text-white' : 'text-[#78716c] hover:text-[#1c1917] hover:bg-[#f3f1ee]'}`}
                                          title="Căn giữa dòng"
                                        >
                                          <AlignCenter className="w-4 h-4" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => updateBlockValue(block.id, block.value, { alignment: 'right' })}
                                          className={`p-2 border-l border-[#eceae6] ${block.alignment === 'right' ? 'bg-brand-orange text-white' : 'text-[#78716c] hover:text-[#1c1917] hover:bg-[#f3f1ee]'}`}
                                          title="Căn phải (Chữ bao quanh)"
                                        >
                                          <AlignRight className="w-4 h-4" />
                                        </button>
                                      </div>
                                    </div>

                                    {/* Width controls */}
                                    <div className="space-y-2">
                                      <span className="text-[11px] text-[#78716c] block font-bold">Kích thước</span>
                                      <div className="flex bg-white border border-[#eceae6] rounded-lg overflow-hidden w-fit">
                                        <button
                                          type="button"
                                          onClick={() => updateBlockValue(block.id, block.value, { width: 'small' })}
                                          className={`px-3 py-1.5 text-[11px] font-bold ${block.width === 'small' ? 'bg-brand-orange text-white' : 'text-[#78716c] hover:text-[#1c1917] hover:bg-[#f3f1ee]'}`}
                                        >
                                          Nhỏ (33%)
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => updateBlockValue(block.id, block.value, { width: 'medium' })}
                                          className={`px-3 py-1.5 text-[11px] font-bold border-l border-[#eceae6] ${block.width === 'medium' ? 'bg-brand-orange text-white' : 'text-[#78716c] hover:text-[#1c1917] hover:bg-[#f3f1ee]'}`}
                                        >
                                          Vừa (50%)
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => updateBlockValue(block.id, block.value, { width: 'full' })}
                                          className={`px-3 py-1.5 text-[11px] font-bold border-l border-[#eceae6] ${block.width === 'full' || !block.width ? 'bg-brand-orange text-white' : 'text-[#78716c] hover:text-[#1c1917] hover:bg-[#f3f1ee]'}`}
                                        >
                                          Lớn (100%)
                                        </button>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Caption */}
                                  <div className="space-y-1">
                                    <span className="text-[11px] text-[#78716c] block font-bold">Chú thích dưới ảnh</span>
                                    <input
                                      type="text"
                                      value={block.caption || ''}
                                      onChange={(e) => updateBlockValue(block.id, block.value, { caption: e.target.value })}
                                      placeholder="Hình 1: Chuyên gia bóc tách màng cơ tại Sala..."
                                      className="w-full bg-white border border-[#eceae6] px-4 py-2 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors text-xs font-sans rounded-lg"
                                    />
                                  </div>

                                  {/* Alt text & Source */}
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                      <span className="text-[11px] text-[#78716c] block font-bold">Thẻ Alt của ảnh (SEO)</span>
                                      <input
                                        type="text"
                                        value={block.altText || ''}
                                        onChange={(e) => updateBlockValue(block.id, block.value, { altText: e.target.value })}
                                        placeholder="Ví dụ: Giãn cơ vai gáy đúng tư thế"
                                        className="w-full bg-white border border-[#eceae6] px-4 py-2 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors text-xs font-sans rounded-lg"
                                      />
                                    </div>
                                    <div className="space-y-1">
                                      <span className="text-[11px] text-[#78716c] block font-bold">Nguồn ảnh (Source)</span>
                                      <input
                                        type="text"
                                        value={block.imageSource || ''}
                                        onChange={(e) => updateBlockValue(block.id, block.value, { imageSource: e.target.value })}
                                        placeholder="Ví dụ: Active Fox / Unsplash"
                                        className="w-full bg-white border border-[#eceae6] px-4 py-2 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors text-xs font-sans rounded-lg"
                                      />
                                    </div>
                                  </div>

                                  {/* Visual preview */}
                                  {block.value && (
                                    <div className="mt-2 relative w-32 aspect-[16/10] bg-white border border-[#eceae6] rounded-lg overflow-hidden">
                                      <img src={block.value} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                                    </div>
                                  )}
                                </div>
                              )}

                              {block.type === 'card_grid' && (
                                <div className="space-y-4 text-left">
                                  <span className="text-[11px] text-[#78716c] block font-bold">Danh sách thẻ thông tin (Grid 2 cột)</span>
                                  {(() => {
                                    let items: { title: string; description: string }[] = [];
                                    try {
                                      items = JSON.parse(block.value || '[]');
                                    } catch (_) {}
                                    if (!Array.isArray(items)) items = [];
                                    
                                    const updateItems = (newItems: any[]) => {
                                      updateBlockValue(block.id, JSON.stringify(newItems));
                                    };

                                    return (
                                      <div className="space-y-4">
                                        {items.map((item, idx) => (
                                          <div key={idx} className="bg-[#f7f6f4] border border-[#eceae6] p-4 rounded-xl space-y-3 relative">
                                            <div className="flex justify-between items-center">
                                              <span className="w-6 h-6 rounded-full bg-brand-orange/20 text-brand-orange flex items-center justify-center font-bold text-xs">
                                                {String(idx + 1).padStart(2, '0')}
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  const copy = [...items];
                                                  copy.splice(idx, 1);
                                                  updateItems(copy);
                                                }}
                                                className="text-[11px] text-red-500 hover:text-red-600 font-bold transition-colors"
                                              >
                                                Xóa thẻ
                                              </button>
                                            </div>
                                            <div className="space-y-1">
                                              <label className="text-[11px] text-[#78716c] font-bold block">Tiêu đề thẻ</label>
                                              <input
                                                type="text"
                                                value={item.title || ''}
                                                onChange={(e) => {
                                                  const copy = [...items];
                                                  copy[idx] = { ...copy[idx], title: e.target.value };
                                                  updateItems(copy);
                                                }}
                                                placeholder="Ví dụ: Giao bóng dưới thắt lưng..."
                                                className="w-full bg-white border border-[#eceae6] px-3 py-2 text-xs text-[#1c1917] focus:outline-none focus:border-brand-orange rounded-lg"
                                              />
                                            </div>
                                            <div className="space-y-1">
                                              <label className="text-[11px] text-[#78716c] font-bold block">Mô tả thẻ</label>
                                              <textarea
                                                rows={2}
                                                value={item.description || ''}
                                                onChange={(e) => {
                                                  const copy = [...items];
                                                  copy[idx] = { ...copy[idx], description: e.target.value };
                                                  updateItems(copy);
                                                }}
                                                placeholder="Ví dụ: Phát bóng phải đánh thấp hơn thắt lưng, chéo sân..."
                                                className="w-full bg-white border border-[#eceae6] px-3 py-2 text-xs text-[#1c1917] focus:outline-none focus:border-brand-orange rounded-lg resize-y"
                                              />
                                            </div>
                                          </div>
                                        ))}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            updateItems([...items, { title: '', description: '' }]);
                                          }}
                                          className="w-full py-2 bg-[#f3f1ee] hover:bg-[#e9e5e0] text-[#44403c] hover:text-[#1c1917] border border-[#eceae6] rounded-lg text-xs font-bold transition-colors"
                                        >
                                          + Thêm thẻ mới
                                        </button>
                                      </div>
                                    );
                                  })()}
                                </div>
                              )}

                              {block.type === 'table' && (
                                <div className="space-y-4 text-left">
                                  <span className="text-[11px] text-[#78716c] block font-bold">Bảng</span>
                                  {(() => {
                                    let table: { header: boolean; rows: string[][] } = { header: true, rows: [['', '']] };
                                    try {
                                      const parsed = JSON.parse(block.value || '{}');
                                      if (Array.isArray(parsed.rows) && parsed.rows.length > 0) table = parsed;
                                    } catch (_) {}

                                    const colCount = table.rows[0]?.length || 2;
                                    const updateTable = (next: { header: boolean; rows: string[][] }) => {
                                      updateBlockValue(block.id, JSON.stringify(next));
                                    };
                                    const setCell = (r: number, c: number, val: string) => {
                                      const rows = table.rows.map((row) => [...row]);
                                      rows[r][c] = val;
                                      updateTable({ ...table, rows });
                                    };
                                    const addRow = () => {
                                      updateTable({ ...table, rows: [...table.rows, Array(colCount).fill('')] });
                                    };
                                    const removeRow = (r: number) => {
                                      if (table.rows.length <= 1) return;
                                      updateTable({ ...table, rows: table.rows.filter((_, i) => i !== r) });
                                    };
                                    const addCol = () => {
                                      updateTable({ ...table, rows: table.rows.map((row) => [...row, '']) });
                                    };
                                    const removeCol = (c: number) => {
                                      if (colCount <= 1) return;
                                      updateTable({ ...table, rows: table.rows.map((row) => row.filter((_, i) => i !== c)) });
                                    };
                                    const toggleHeader = () => {
                                      updateTable({ ...table, header: !table.header });
                                    };

                                    return (
                                      <div className="space-y-3">
                                        <label className="flex items-center gap-2 text-xs text-[#44403c] font-sans cursor-pointer select-none">
                                          <input type="checkbox" checked={table.header} onChange={toggleHeader} className="accent-brand-orange w-3.5 h-3.5" />
                                          Hàng đầu tiên là tiêu đề (in đậm, nền riêng)
                                        </label>

                                        <div className="overflow-x-auto">
                                          <table className="border-collapse w-full min-w-[420px]">
                                            <tbody>
                                              {table.rows.map((row, r) => (
                                                <tr key={r}>
                                                  {row.map((cell, c) => (
                                                    <td key={c} className="border border-[#eceae6] p-0">
                                                      <input
                                                        type="text"
                                                        value={cell}
                                                        onChange={(e) => setCell(r, c, e.target.value)}
                                                        placeholder={r === 0 && table.header ? `Cột ${c + 1}` : ''}
                                                        className={`w-full min-w-[110px] bg-white px-2.5 py-2 text-xs text-[#1c1917] focus:outline-none focus:bg-white ${
                                                          r === 0 && table.header ? 'font-bold text-brand-orange' : ''
                                                        }`}
                                                      />
                                                    </td>
                                                  ))}
                                                  <td className="border-0 p-0 pl-1 align-middle">
                                                    <button
                                                      type="button"
                                                      onClick={() => removeRow(r)}
                                                      disabled={table.rows.length <= 1}
                                                      title="Xóa hàng"
                                                      className="text-[#78716c] hover:text-red-600 disabled:opacity-20 disabled:hover:text-[#78716c] transition-colors p-1"
                                                    >
                                                      <X className="w-3.5 h-3.5" />
                                                    </button>
                                                  </td>
                                                </tr>
                                              ))}
                                              <tr>
                                                {Array.from({ length: colCount }).map((_, c) => (
                                                  <td key={c} className="border-0 pt-1.5 text-center">
                                                    <button
                                                      type="button"
                                                      onClick={() => removeCol(c)}
                                                      disabled={colCount <= 1}
                                                      title="Xóa cột"
                                                      className="text-[#78716c] hover:text-red-600 disabled:opacity-20 disabled:hover:text-[#78716c] transition-colors p-1"
                                                    >
                                                      <X className="w-3 h-3 mx-auto" />
                                                    </button>
                                                  </td>
                                                ))}
                                              </tr>
                                            </tbody>
                                          </table>
                                        </div>

                                        <div className="flex gap-2">
                                          <button
                                            type="button"
                                            onClick={addRow}
                                            className="flex items-center gap-1.5 px-3 py-2 bg-[#f3f1ee] hover:bg-[#e9e5e0] text-[#44403c] hover:text-[#1c1917] border border-[#eceae6] rounded-lg text-[11px] font-bold transition-colors"
                                          >
                                            <Rows className="w-3.5 h-3.5" /> Thêm hàng
                                          </button>
                                          <button
                                            type="button"
                                            onClick={addCol}
                                            className="flex items-center gap-1.5 px-3 py-2 bg-[#f3f1ee] hover:bg-[#e9e5e0] text-[#44403c] hover:text-[#1c1917] border border-[#eceae6] rounded-lg text-[11px] font-bold transition-colors"
                                          >
                                            <Columns className="w-3.5 h-3.5" /> Thêm cột
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })()}
                                </div>
                              )}
                            </div>
                          </div>
                          
                          {/* Insertion dashed line between blocks */}
                          {renderAddBlockLine(index)}
                        </div>
                      ))}
                    </div>
                  ) : (
                    /* Visual editor mock preview */
                    <div className="p-6 md:p-12 bg-[#fdfbf9] text-[#1a100c] rounded-3xl min-h-[450px] border border-neutral-200 shadow-inner overflow-y-auto max-h-[70vh]">
                      <article className="prose prose-neutral max-w-none">
                        <span className="bg-[#bd7a58] text-[#1c1917] text-[11px] font-semibold px-4 py-1.5 rounded-full shadow-sm mb-6 inline-block">
                          {category}
                        </span>
                        <h1 className="text-3xl md:text-5xl font-semibold text-[#2c1d11] mb-8 leading-tight">
                          {title || 'Tiêu Đề Trực Quan Bài Viết'}
                        </h1>
                        <div className="flex items-center gap-3 py-4 border-y border-neutral-200/50 mb-10 text-[11px] text-[#78716c] font-sans">
                          <span>{author}</span>
                          <span>•</span>
                          <span>{date}</span>
                          <span>•</span>
                          <span>{readTime}</span>
                        </div>
                        
                        {renderLiveBlocksPreview()}
                      </article>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Sidebar Form Fields */}
            <div className="space-y-6">
              <div className="bg-white border border-[#eceae6] rounded-2xl p-6 space-y-6">
                <h3 className="font-bold text-sm border-b border-[#eceae6] pb-3">Phân loại & Cài đặt</h3>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#78716c] block">
                    Chuyên Mục
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as 'TẬP LUYỆN' | 'MASSAGE' | 'PHỤC HỒI')}
                    className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors rounded-xl"
                  >
                    <option value="TẬP LUYỆN">🏋️ TẬP LUYỆN</option>
                    <option value="MASSAGE">💆 MASSAGE</option>
                    <option value="PHỤC HỒI">❤️ PHỤC HỒI</option>
                  </select>
                </div>

                <div className="space-y-3">
                  <label className="text-xs font-bold text-[#78716c] block flex justify-between items-center">
                    <span>Ảnh Bìa Bài Viết</span>
                    {coverUploading && (
                      <span className="text-[11px] text-brand-orange lowercase flex items-center gap-1 font-sans">
                        <Loader2 className="w-3 h-3 animate-spin" /> đang tải...
                      </span>
                    )}
                  </label>
                  
                  {/* File Upload Dropzone / Trigger */}
                  <div className="relative group border border-dashed border-[#eceae6] hover:border-brand-orange/40 rounded-xl overflow-hidden bg-[#f7f6f4] transition-colors p-4 flex flex-col items-center justify-center text-center cursor-pointer min-h-[120px]">
                    <input
                      type="file"
                      accept="image/*"
                      disabled={coverUploading}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setCoverUploading(true);
                        setError(null);
                        try {
                          const url = await uploadImageFile(file);
                          setCoverImg(url);
                        } catch (err) {
                          console.error("Cover image upload failed:", err);
                          setError("Không thể tải lên ảnh bìa. Chi tiết: " + (err instanceof Error ? err.message : String(err)));
                        } finally {
                          setCoverUploading(false);
                        }
                      }}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 disabled:cursor-not-allowed"
                    />
                    
                    {coverImg ? (
                      <div className="relative w-full aspect-[16/10] bg-[#f7f6f4] overflow-hidden rounded-lg">
                        <img src={coverImg} alt="Preview" referrerPolicy="no-referrer" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 text-white">
                          <Upload className="w-6 h-6 text-brand-orange animate-bounce" />
                          <span className="text-[11px] font-bold">Thay đổi ảnh bìa</span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-3 py-2">
                        <div className="p-3 rounded-full bg-neutral-50 group-hover:bg-brand-orange/10 group-hover:text-brand-orange transition-all">
                          <Upload className="w-5 h-5 text-[#78716c] group-hover:text-brand-orange" />
                        </div>
                        <div>
                          <p className="text-[11px] text-[#44403c] font-bold ">Tải lên ảnh bìa</p>
                          <p className="text-[11px] text-[#78716c] font-sans mt-1">Kéo thả hoặc click để chọn ảnh từ máy</p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Manual URL entry input */}
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      required
                      value={coverImg}
                      onChange={(e) => setCoverImg(e.target.value)}
                      placeholder="Hoặc dán liên kết URL hình ảnh..."
                      className="w-full bg-[#f7f6f4] border border-[#eceae6] px-3 py-2.5 text-xs text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors font-mono rounded-lg"
                    />
                  </div>

                  {/* Toggle Image Optimization */}
                  <div className="flex items-center gap-2 bg-[#f7f6f4] border border-[#eceae6] p-3 rounded-xl">
                    <input
                      type="checkbox"
                      id="opt-img"
                      checked={autoOptimizeImages}
                      onChange={(e) => setAutoOptimizeImages(e.target.checked)}
                      className="accent-brand-orange w-4 h-4 cursor-pointer"
                    />
                    <label htmlFor="opt-img" className="text-[11px] font-bold text-[#44403c] cursor-pointer select-none">
                      Tối ưu ảnh (1920x1080px & Nén &lt; 180kb)
                    </label>
                  </div>

                  {/* Cover Image SEO fields */}
                  <div className="space-y-3 pt-2 border-t border-[#eceae6]">
                    <div className="space-y-1">
                      <span className="text-[11px] text-[#78716c] block font-bold">Thẻ Alt của ảnh bìa (SEO)</span>
                      <input
                        type="text"
                        value={coverImgAlt}
                        onChange={(e) => setCoverImgAlt(e.target.value)}
                        placeholder="Ví dụ: Phong tap functional training Active Fox Sala"
                        className="w-full bg-[#f7f6f4] border border-[#eceae6] px-3 py-2 text-xs text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] text-[#78716c] block font-bold">Chú thích ảnh bìa (Caption)</span>
                      <input
                        type="text"
                        value={coverImgCaption}
                        onChange={(e) => setCoverImgCaption(e.target.value)}
                        placeholder="Ví dụ: Trang thiet bi hien dai..."
                        className="w-full bg-[#f7f6f4] border border-[#eceae6] px-3 py-2 text-xs text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] text-[#78716c] block font-bold">Nguồn ảnh bìa (Source)</span>
                      <input
                        type="text"
                        value={coverImgSource}
                        onChange={(e) => setCoverImgSource(e.target.value)}
                        placeholder="Ví dụ: Active Fox Media / Unsplash..."
                        className="w-full bg-[#f7f6f4] border border-[#eceae6] px-3 py-2 text-xs text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#78716c] block">
                    Ngày Đăng
                  </label>
                  <input
                    type="text"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    placeholder="26/05/2026"
                    className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors rounded-xl"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#78716c] block">
                    Thời Gian Đọc (Ước tính)
                  </label>
                  <input
                    type="text"
                    required
                    value={readTime}
                    onChange={(e) => setReadTime(e.target.value)}
                    placeholder="5 phút đọc"
                    className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors rounded-xl"
                  />
                </div>
              </div>

              <div className="bg-white border border-[#eceae6] rounded-2xl p-6 space-y-6">
                <h3 className="font-bold text-sm border-b border-[#eceae6] pb-3">Tác Giả (E-E-A-T)</h3>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#78716c] block">
                    Tên Tác Giả
                  </label>
                  <input
                    type="text"
                    required
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="Đội ngũ chuyên môn Active Fox"
                    className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors rounded-xl"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#78716c] block">
                    Vai Trò / Chức Danh
                  </label>
                  <input
                    type="text"
                    required
                    value={authorRole}
                    onChange={(e) => setAuthorRole(e.target.value)}
                    placeholder="Tham vấn y sinh thể thao"
                    className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors rounded-xl"
                  />
                </div>
              </div>

              {/* Từ khoá chính & Số chữ */}
              <div className="bg-white border border-[#eceae6] rounded-2xl p-6 space-y-5">
                <h3 className="font-bold text-sm border-b border-[#eceae6] pb-3 flex items-center gap-2">
                  <Search className="w-4 h-4 text-brand-orange" /> Từ khoá & Số chữ
                </h3>
                {(() => {
                  // Gom toàn bộ chữ trong bài (kể cả bảng, card_grid, faq) rồi bỏ cú
                  // pháp markdown, chỉ giữ lại chữ hiển thị thật để đếm cho đúng.
                  const parts: string[] = [];
                  blocks.forEach((b) => {
                    if (b.type === 'card_grid') {
                      try {
                        const items: { title: string; description: string }[] = JSON.parse(b.value || '[]');
                        items.forEach((it) => {
                          if (it.title) parts.push(it.title);
                          if (it.description) parts.push(it.description);
                        });
                      } catch (_) { /* ignore malformed block */ }
                    } else if (b.type === 'table') {
                      try {
                        const t: { rows?: string[][] } = JSON.parse(b.value || '{}');
                        (t.rows || []).forEach((row) => row.forEach((cell) => { if (cell) parts.push(cell); }));
                      } catch (_) { /* ignore malformed block */ }
                    } else {
                      if (b.value) parts.push(b.value);
                      if (b.type === 'faq' && b.answer) parts.push(b.answer);
                    }
                  });
                  const plainText = parts
                    .join(' ')
                    .replace(/\[(.*?)\]\((.*?)\)/g, '$1')
                    .replace(/\*\*(.*?)\*\*/g, '$1')
                    .replace(/^#{2,3}\s+/gm, '')
                    .replace(/^[*-]\s+/gm, '')
                    .replace(/^>\s+/gm, '')
                    .replace(/\s+/g, ' ')
                    .trim();
                  const wordCount = plainText ? plainText.split(' ').filter(Boolean).length : 0;
                  const kw = focusKeyword.trim().toLowerCase();
                  const keywordCount = kw ? plainText.toLowerCase().split(kw).length - 1 : 0;
                  const density = kw && wordCount > 0 ? (keywordCount / wordCount) * 100 : 0;

                  return (
                    <>
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-[#78716c] block">Từ khoá chính (focus keyword)</label>
                        <input
                          type="text"
                          value={focusKeyword}
                          onChange={(e) => setFocusKeyword(e.target.value)}
                          placeholder="Ví dụ: massage thể thao"
                          className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors text-sm rounded-xl"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-[#f7f6f4] border border-[#eceae6] rounded-xl p-3 text-center">
                          <span className="text-2xl font-bold text-[#1c1917] block font-mono">{wordCount}</span>
                          <span className="text-[11px] text-[#78716c] ">Số chữ trong bài</span>
                        </div>
                        <div className="bg-[#f7f6f4] border border-[#eceae6] rounded-xl p-3 text-center">
                          <span className={`text-2xl font-bold block font-mono ${!kw ? 'text-[#a8a29e]' : keywordCount === 0 ? 'text-red-600' : density > 3 ? 'text-amber-700' : 'text-emerald-700'}`}>
                            {kw ? keywordCount : '—'}
                          </span>
                          <span className="text-[11px] text-[#78716c] ">
                            Lần xuất hiện{kw && wordCount > 0 ? ` (${density.toFixed(1)}%)` : ''}
                          </span>
                        </div>
                      </div>
                      {kw && keywordCount === 0 && (
                        <p className="text-[11px] text-red-600 font-sans">Từ khoá chưa xuất hiện lần nào trong bài.</p>
                      )}
                      {kw && density > 3 && (
                        <p className="text-[11px] text-amber-700 font-sans">Mật độ hơi dày ({density.toFixed(1)}%), cân nhắc bớt lặp để tránh nhồi nhét từ khoá.</p>
                      )}
                    </>
                  );
                })()}
              </div>

              {/* SEO Meta (Google) */}
              <div className="bg-white border border-[#eceae6] rounded-2xl p-6 space-y-6">
                <h3 className="font-bold text-sm border-b border-[#eceae6] pb-3 flex items-center gap-2">
                  <Search className="w-4 h-4 text-brand-orange" /> SEO Meta (Google)
                </h3>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#78716c] flex justify-between">
                    <span>Meta Title</span>
                    <span className={`font-mono ${metaTitle.length > 60 ? 'text-red-600' : 'text-[#78716c]'}`}>{metaTitle.length}/60</span>
                  </label>
                  <input
                    type="text"
                    maxLength={70}
                    value={metaTitle}
                    onChange={(e) => setMetaTitle(e.target.value)}
                    placeholder="Để trống = dùng tiêu đề bài viết"
                    className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors text-sm rounded-xl"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#78716c] flex justify-between">
                    <span>Meta Description</span>
                    <span className={`font-mono ${metaDesc.length > 160 ? 'text-red-600' : 'text-[#78716c]'}`}>{metaDesc.length}/160</span>
                  </label>
                  <textarea
                    rows={3}
                    maxLength={170}
                    value={metaDesc}
                    onChange={(e) => setMetaDesc(e.target.value)}
                    placeholder="Để trống = dùng tóm tắt bài viết"
                    className="w-full bg-white border border-[#eceae6] px-4 py-3 text-[#1c1917] focus:outline-none focus:border-brand-orange transition-colors text-sm resize-y rounded-xl"
                  />
                </div>

                {/* Google SERP preview */}
                <div className="bg-white rounded-xl p-4">
                  <p className="text-[#1a0dab] text-sm font-sans leading-snug line-clamp-1">{(metaTitle || title || 'Tiêu đề bài viết') + ' | Active Fox'}</p>
                  <p className="text-[#006621] text-[11px] font-sans mt-0.5">activefox.vn › blog › {slug || 'duong-dan-bai-viet'}</p>
                  <p className="text-[#545454] text-xs font-sans leading-snug mt-1 line-clamp-2">{metaDesc || excerpt || 'Mô tả bài viết sẽ hiện ở đây...'}</p>
                </div>
              </div>

              {/* GEO Score real-time */}
              <div className="bg-white border border-[#eceae6] rounded-2xl p-6 space-y-4">
                <h3 className="font-bold text-sm border-b border-[#eceae6] pb-3 flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-emerald-700" /> Điểm SEO / GEO
                </h3>
                {(() => {
                  const checks: { ok: boolean; label: string }[] = [
                    { ok: !!metaTitle.trim() && metaTitle.length <= 60, label: 'Meta title riêng (≤60 ký tự)' },
                    { ok: !!metaDesc.trim() && metaDesc.length <= 160, label: 'Meta description riêng (≤160 ký tự)' },
                    { ok: blocks.some(b => b.type === 'tldr' && b.value.trim()), label: 'Có khối TL;DR đầu bài' },
                    { ok: blocks.filter(b => b.type === 'faq' && b.value.trim() && (b.answer || '').trim()).length >= 2, label: 'Có ≥ 2 khối Hỏi–Đáp (FAQ schema)' },
                    { ok: blocks.some(b => b.type === 'heading' && b.headingType !== 'h3'), label: 'Có tiêu đề H2 phân đoạn' },
                    { ok: blocks.filter(b => b.type === 'image').every(b => (b.altText || '').trim() !== '') && blocks.some(b => b.type === 'image'), label: 'Mọi ảnh trong bài có alt text' },
                    { ok: !!coverImgAlt.trim(), label: 'Ảnh bìa có alt text' },
                    { ok: blocks.some(b => b.type === 'text' && /\]\(\//.test(b.value)), label: 'Có internal link trong bài' },
                  ];
                  const passed = checks.filter(c => c.ok).length;
                  const pct = Math.round((passed / checks.length) * 100);
                  return (
                    <>
                      <div className="flex items-center gap-3">
                        <div className="flex-grow h-2 bg-white rounded-full overflow-hidden">
                          <div className={`h-full rounded-full transition-all ${pct >= 75 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${pct}%` }} />
                        </div>
                        <span className={`text-sm font-bold ${pct >= 75 ? 'text-emerald-700' : pct >= 50 ? 'text-amber-700' : 'text-red-600'}`}>{pct}</span>
                      </div>
                      <ul className="space-y-2">
                        {checks.map((c, i) => (
                          <li key={i} className={`flex items-start gap-2 text-xs font-sans ${c.ok ? 'text-[#44403c]' : 'text-[#78716c]'}`}>
                            {c.ok
                              ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0 mt-0.5" />
                              : <AlertCircle className="w-3.5 h-3.5 text-[#a8a29e] flex-shrink-0 mt-0.5" />}
                            {c.label}
                          </li>
                        ))}
                      </ul>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
