import { useEffect, useState } from 'react';
import { collection, doc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { db, storage } from '../firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Plus, Edit, Trash2, Save, ArrowLeft, Loader2, CheckCircle2, AlertCircle, FileText, Calendar, User, Clock, ChevronUp, ChevronDown, Type, Image as ImageIcon, Quote, Heading, Bold, Italic, Link as LinkIcon, Link2, AlignLeft, AlignCenter, AlignRight, Maximize2, Minimize2, List, Upload, Search, X, DownloadCloud, Grid, HelpCircle, Sparkles, Gauge } from 'lucide-react';
import { parseMarkdownToHTML } from '../lib/markdownParser';
import { HIDE_BLOG_IMAGES } from '../components/BlogImage';
import { mockPosts } from '../Blog';

// Các trang nội bộ chính để chèn internal link (hỗ trợ chiến lược liên kết nội bộ SEO:
// bài blog -> trang dịch vụ/bộ môn). Đường dẫn khớp với router trong App.tsx.
const INTERNAL_PAGES: { label: string; path: string }[] = [
  { label: 'Trang chủ', path: '/' },
  { label: 'Bộ môn: Fox Strength (Gym)', path: '/bo-mon/fox-strength' },
  { label: 'Bộ môn: Fox Run (Chạy bộ)', path: '/bo-mon/fox-run' },
  { label: 'Bộ môn: Độ Khớp', path: '/bo-mon/do-khop' },
  { label: 'Bộ môn: Hybrid Training', path: '/bo-mon/hybrid-training' },
  { label: 'Bộ môn: Hyrox', path: '/bo-mon/hyrox' },
  { label: 'Huấn luyện viên', path: '/huan-luyen-vien' },
  { label: 'Trị liệu & Phục hồi', path: '/tri-lieu' },
  { label: 'Dịch vụ: Massage Trị Liệu', path: '/dich-vu/massage-tri-lieu' },
  { label: 'Dịch vụ: Ice Bath', path: '/dich-vu/ice-bath' },
  { label: 'Lịch tập', path: '/lich-tap' },
];

export interface ArticleBlock {
  id: string;
  type: 'text' | 'image' | 'heading' | 'quote' | 'card_grid' | 'faq' | 'tldr';
  value: string;          // faq: câu hỏi | tldr: nội dung tóm tắt
  headingType?: 'h2' | 'h3';
  alignment?: 'left' | 'center' | 'right';
  width?: 'small' | 'medium' | 'full';
  caption?: string;
  altText?: string;
  imageSource?: string;
  answer?: string;        // faq: câu trả lời ngắn 2-3 câu (GEO — AI trích phần này)
}

interface BlogMetadata {
  category: 'TẬP LUYỆN' | 'MASSAGE' | 'PHỤC HỒI';
  author: string;
  authorRole: string;
  mt?: string;            // meta title tuỳ chỉnh (SEO, ≤60 ký tự)
  md?: string;            // meta description tuỳ chỉnh (SEO, ≤160 ký tự)
}

interface BlogTimeline {
  date: string;
  readTime: string;
  coverImgAlt?: string;
  coverImgCaption?: string;
  coverImgSource?: string;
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
}

export default function CMSBlogManager() {
  const [posts, setPosts] = useState<DynamicPost[]>([]);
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

        try {
          if (data.subtitle) {
            const meta: BlogMetadata = JSON.parse(data.subtitle);
            if (meta.category) category = meta.category;
            if (meta.author) author = meta.author;
            if (meta.authorRole) authorRole = meta.authorRole;
            if (meta.mt) metaTitle = meta.mt;
            if (meta.md) metaDesc = meta.md;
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
          metaDesc
        });
      });

      setPosts(fetched);
    } catch (e) {
      console.error("Error fetching posts:", e);
      setError('Không thể tải danh sách bài viết từ cơ sở dữ liệu. Chi tiết: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPosts();
  }, []);

  const handleCreateNew = () => {
    setIsEditing(true);
    setIsNew(true);
    setSlug('');
    setTitle('');
    setCategory('TẬP LUYỆN');
    setDate(new Date().toLocaleDateString('vi-VN'));
    setReadTime('5 phút đọc');
    setExcerpt('');
    setCoverImg('https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?ixlib=rb-4.0.3&auto=format&fit=crop&w=1200&q=80');
    setCoverImgAlt('');
    setCoverImgCaption('');
    setCoverImgSource('');
    setAuthor('Đội ngũ chuyên môn Active Fox');
    setAuthorRole('Tham vấn y sinh thể thao');
    setMetaTitle('');
    setMetaDesc('');

    // Default blocks for new post
    setBlocks([
      { id: 'block-0', type: 'text', value: '' }
    ]);
    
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

    // Attempt block array deserialization from content
    try {
      const parsed = JSON.parse(post.content);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].type) {
        setBlocks(parsed);
      } else {
        // Fallback for raw text legacy posts
        setBlocks([{ id: `block-${Date.now()}`, type: 'text', value: post.content }]);
      }
    } catch (_) {
      // Fallback if not valid JSON
      setBlocks([{ id: `block-${Date.now()}`, type: 'text', value: post.content }]);
    }
    
    setActiveTab('edit');
    setError(null);
  };

  const handleDelete = async (postSlug: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa bài viết "${postSlug}" không?`)) return;
    setLoading(true);
    try {
      await deleteDoc(doc(db, 'pages', 'blog', 'blocks', postSlug));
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
  const addBlock = (type: 'text' | 'image' | 'heading' | 'quote' | 'card_grid' | 'faq' | 'tldr', index: number) => {
    const newBlock: ArticleBlock = {
      id: `block-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      type,
      value: type === 'card_grid' ? JSON.stringify([{ title: '', description: '' }]) : '',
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
      // Package metadata into JSON strings.
      // Lưu ý: Firestore rules giới hạn subtitle ≤ 500 ký tự nên mt/md bị cắt cứng.
      const subtitleJSON = JSON.stringify({
        category,
        author,
        authorRole,
        ...(metaTitle.trim() ? { mt: metaTitle.trim().slice(0, 70) } : {}),
        ...(metaDesc.trim() ? { md: metaDesc.trim().slice(0, 170) } : {})
      });

      const mediaUrl2JSON = JSON.stringify({
        date,
        readTime,
        coverImgAlt: coverImgAlt.trim(),
        coverImgCaption: coverImgCaption.trim(),
        coverImgSource: coverImgSource.trim()
      });

      // Filter and clean block fields before saving
      const cleanedBlocks = blocks.map((b) => {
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

      const blockData = {
        name: cleanSlug,
        title: title.trim(),
        description: excerpt.trim(),
        content: JSON.stringify(cleanedBlocks), // Store entire blocks stack as JSON string
        mediaUrl: coverImg.trim(),
        subtitle: subtitleJSON,
        mediaUrl2: mediaUrl2JSON,
        updatedAt: Date.now()
      };

      // Set page metadata as well to ensure page exists
      await setDoc(doc(db, 'pages', 'blog'), {
        title: 'Active Fox Blog',
        path: '/blog',
        updatedAt: Date.now()
      }, { merge: true });

      // Save block under 'blog' page
      await setDoc(doc(db, 'pages', 'blog', 'blocks', cleanSlug), blockData, { merge: true });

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

  // Visual insertion dashed line between block cards
  const renderAddBlockLine = (index: number) => (
    <div className="group relative flex justify-center py-2 my-1">
      <div className="absolute inset-y-0 left-0 right-0 flex items-center" aria-hidden="true">
        <div className="w-full border-t border-dashed border-white/10 group-hover:border-brand-orange/45 transition-colors" />
      </div>
      <div className="relative flex justify-center opacity-0 group-hover:opacity-100 transition-all duration-350 transform scale-95 group-hover:scale-100 z-10">
        <div className="flex gap-2.5 bg-neutral-900 border border-brand-orange/40 px-4 py-2 rounded-full shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
          <button 
            type="button" 
            onClick={() => addBlock('text', index)} 
            className="flex items-center gap-1.5 text-[9px] font-monument uppercase tracking-widest text-neutral-300 hover:text-brand-orange transition-colors"
          >
            <Type className="w-3.5 h-3.5" /> + Chữ
          </button>
          <span className="text-white/10">|</span>
          <button 
            type="button" 
            onClick={() => addBlock('heading', index)} 
            className="flex items-center gap-1.5 text-[9px] font-monument uppercase tracking-widest text-neutral-300 hover:text-brand-orange transition-colors"
          >
            <Heading className="w-3.5 h-3.5" /> + Tiêu đề
          </button>
          <span className="text-white/10">|</span>
          <button 
            type="button" 
            onClick={() => addBlock('image', index)} 
            className="flex items-center gap-1.5 text-[9px] font-monument uppercase tracking-widest text-neutral-300 hover:text-brand-orange transition-colors"
          >
            <ImageIcon className="w-3.5 h-3.5" /> + Ảnh
          </button>
          <span className="text-white/10">|</span>
          <button 
            type="button" 
            onClick={() => addBlock('quote', index)} 
            className="flex items-center gap-1.5 text-[9px] font-monument uppercase tracking-widest text-neutral-300 hover:text-brand-orange transition-colors"
          >
            <Quote className="w-3.5 h-3.5" /> + Trích dẫn
          </button>
          <span className="text-white/10">|</span>
          <button
            type="button"
            onClick={() => addBlock('card_grid', index)}
            className="flex items-center gap-1.5 text-[9px] font-monument uppercase tracking-widest text-neutral-300 hover:text-brand-orange transition-colors"
          >
            <Grid className="w-3.5 h-3.5" /> + Khối Hộp (Grid)
          </button>
          <span className="text-white/10">|</span>
          <button
            type="button"
            onClick={() => addBlock('faq', index)}
            className="flex items-center gap-1.5 text-[9px] font-monument uppercase tracking-widest text-emerald-400 hover:text-emerald-300 transition-colors"
            title="Khối Hỏi–Đáp: tự sinh FAQPage schema để AI (ChatGPT, Google AI) trích dẫn"
          >
            <HelpCircle className="w-3.5 h-3.5" /> + Hỏi–Đáp
          </button>
          <span className="text-white/10">|</span>
          <button
            type="button"
            onClick={() => addBlock('tldr', index)}
            className="flex items-center gap-1.5 text-[9px] font-monument uppercase tracking-widest text-emerald-400 hover:text-emerald-300 transition-colors"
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
      <div className="font-sans font-light leading-relaxed text-neutral-500 space-y-6">
        {blocks.map((block) => {
          switch (block.type) {
            case 'heading':
              if (block.headingType === 'h3') {
                return (
                  <h3 key={block.id} className="text-xl md:text-2xl font-monument text-[#2c1d11] mt-8 mb-4 uppercase tracking-tight">
                    {block.value || 'Tiêu đề nhỏ H3'}
                  </h3>
                );
              }
              return (
                <h2 key={block.id} className="text-2xl md:text-3xl font-monument text-[#2c1d11] mt-12 mb-6 uppercase tracking-tight">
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
                  <span className="text-[10px] font-monument uppercase tracking-widest text-emerald-700 block mb-2">Tóm tắt nhanh</span>
                  <p className="text-neutral-600 font-sans text-sm md:text-base leading-relaxed m-0">{block.value || 'Nội dung tóm tắt TL;DR...'}</p>
                </div>
              );
            case 'faq':
              return (
                <div key={block.id} className="my-6 border border-neutral-200/70 rounded-2xl p-6 bg-white">
                  <h3 className="text-base md:text-lg font-bold text-[#2c1d11] font-sans m-0 mb-2 flex items-start gap-2">
                    <span className="text-[#bd7a58]">Q.</span> {block.value || 'Câu hỏi...'}
                  </h3>
                  <p className="text-neutral-500 font-sans font-light text-sm md:text-base leading-relaxed m-0 pl-6">{block.answer || 'Câu trả lời...'}</p>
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
                      <img src={block.value} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="text-neutral-400 text-xs font-sans p-6 text-center">Chưa chèn URL hình ảnh bìa</div>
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
                  <div key={block.id} className="my-8 p-6 border border-dashed border-neutral-300 rounded-2xl text-center text-xs text-neutral-400 font-sans">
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
                        <p className="text-xs text-neutral-500 font-sans leading-relaxed">{item.description || 'Mô tả nội dung thẻ...'}</p>
                      </div>
                    );
                  })}
                </div>
              );
            default: // text block
              return (
                <div 
                  key={block.id} 
                  className="prose prose-neutral max-w-none text-neutral-500 font-sans font-light text-sm md:text-base leading-relaxed" 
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

  return (
    <div className="p-6 md:p-12 max-w-5xl mx-auto pb-32">
      {success && (
        <div className="fixed top-24 right-6 bg-green-500 text-white px-6 py-4 rounded-xl shadow-lg flex items-center gap-3 z-[999] font-sans">
          <CheckCircle2 className="w-5 h-5" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl flex items-center gap-3 font-sans text-sm">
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
            className="w-full max-w-lg bg-neutral-900 border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-black/40">
              <h3 className="font-monument uppercase tracking-widest text-sm flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-amber-400" /> Đổi ảnh bìa
              </h3>
              <button
                type="button"
                onClick={() => setImageEditPost(null)}
                disabled={imageEditSaving || imageEditUploading}
                className="text-neutral-500 hover:text-white transition-colors disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <p className="text-xs text-neutral-400">
                Bài viết: <span className="text-white font-bold">{imageEditPost.title}</span>
              </p>

              {/* Dropzone tải ảnh */}
              <div className="relative group border border-dashed border-white/10 hover:border-amber-400/40 rounded-xl overflow-hidden bg-black/40 transition-colors p-4 flex flex-col items-center justify-center text-center cursor-pointer min-h-[150px]">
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
                  <div className="flex flex-col items-center gap-2 text-amber-400">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span className="text-[10px] uppercase tracking-wider font-bold">Đang tải ảnh...</span>
                  </div>
                ) : imageEditUrl ? (
                  <div className="relative w-full aspect-[16/9] bg-neutral-950 overflow-hidden rounded-lg">
                    <img src={imageEditUrl} alt="Ảnh bìa mới" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 text-white">
                      <Upload className="w-5 h-5 text-amber-400 animate-bounce" />
                      <span className="text-[10px] uppercase tracking-wider font-bold">Đổi ảnh khác</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <div className="p-3 rounded-full bg-white/5 group-hover:bg-amber-400/10 transition-all">
                      <Upload className="w-5 h-5 text-neutral-400 group-hover:text-amber-400" />
                    </div>
                    <p className="text-[11px] text-neutral-300 font-bold uppercase tracking-wider">Tải ảnh bìa mới</p>
                    <p className="text-[9px] text-neutral-500">Kéo thả hoặc click để chọn ảnh</p>
                  </div>
                )}
              </div>

              {/* URL nhập tay */}
              <div className="space-y-1">
                <span className="text-[9px] text-neutral-500 uppercase tracking-widest block font-bold">Hoặc dán liên kết URL ảnh</span>
                <input
                  type="text"
                  value={imageEditUrl}
                  onChange={(e) => setImageEditUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/photo-..."
                  className="w-full bg-black border border-white/10 px-4 py-2.5 text-white focus:outline-none focus:border-amber-400 transition-colors text-xs font-mono rounded-lg"
                />
              </div>

              {HIDE_BLOG_IMAGES && (
                <div className="flex gap-2.5 items-start p-3 bg-amber-500/10 border border-amber-500/30 text-amber-300/90 text-[11px] rounded-xl leading-relaxed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Ảnh blog đang được <b>tạm ẩn toàn site</b>. Ảnh mới sẽ lưu nhưng chưa hiện ra cho khách
                    cho tới khi bật lại hiển thị ảnh (đổi <code className="bg-black/40 px-1 rounded">HIDE_BLOG_IMAGES</code> = false).
                  </span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 px-6 py-4 border-t border-white/10 bg-black/40">
              <button
                type="button"
                onClick={() => setImageEditPost(null)}
                disabled={imageEditSaving || imageEditUploading}
                className="px-5 py-2.5 text-xs font-monument tracking-widest uppercase text-neutral-400 hover:text-white transition-colors disabled:opacity-40"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleQuickCoverSave}
                disabled={imageEditSaving || imageEditUploading}
                className="flex items-center gap-2 bg-amber-500 hover:bg-white hover:text-black text-white px-6 py-2.5 text-xs font-monument tracking-widest uppercase transition-all rounded-full disabled:opacity-50"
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
          <div className="mb-12 border-b border-white/10 pb-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h2 className="text-3xl font-monument uppercase tracking-wider mb-2">Quản Lý Bài Viết</h2>
              <p className="text-neutral-400 text-sm font-sans">Đăng tải và chỉnh sửa các bài viết chuẩn SEO cho Active Fox Blog.</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleImportLegacy}
                disabled={importing}
                className="flex items-center gap-2 bg-neutral-800 hover:bg-white hover:text-black text-neutral-200 px-5 py-3.5 text-xs font-monument tracking-widest uppercase transition-all rounded-full border border-white/10 disabled:opacity-50"
                title="Nhập các bài viết có sẵn (đang hiển thị trên web) vào CMS để quản lý"
              >
                {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <DownloadCloud className="w-4 h-4" />}
                {importing ? 'Đang nhập...' : 'Nhập bài có sẵn'}
              </button>
              <button
                onClick={handleCreateNew}
                className="flex items-center gap-2 bg-brand-orange hover:bg-white hover:text-black text-white px-6 py-3.5 text-xs font-monument tracking-widest uppercase transition-all rounded-full"
              >
                <Plus className="w-4 h-4" /> Viết Bài Mới
              </button>
            </div>
          </div>

          <div className="bg-neutral-900 border border-white/10 rounded-2xl overflow-hidden">
            {posts.length === 0 ? (
              <div className="p-12 text-center text-neutral-400 font-sans">
                Chưa có bài viết động nào được tạo. Nhấn "Viết Bài Mới" để bắt đầu!
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse font-sans">
                  <thead>
                    <tr className="border-b border-white/10 bg-black/40 text-neutral-400 text-xs font-bold uppercase tracking-widest">
                      <th className="p-4 pl-6">Ảnh / Tiêu đề</th>
                      <th className="p-4">Chuyên mục</th>
                      <th className="p-4">Tác giả</th>
                      <th className="p-4">Ngày đăng</th>
                      <th className="p-4 pr-6 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {posts.map((post) => (
                      <tr key={post.slug} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                        <td className="p-4 pl-6 max-w-md">
                          <div className="flex items-center gap-4">
                            <img src={post.coverImg} alt="" className="w-16 h-10 object-cover rounded-md bg-neutral-800 flex-shrink-0" />
                            <div>
                              <p className="font-bold text-white line-clamp-1">{post.title}</p>
                              <p className="text-xs text-neutral-500 font-mono mt-1">slug: {post.slug}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                            post.category === 'TẬP LUYỆN' ? 'bg-orange-500/20 text-orange-400' :
                            post.category === 'MASSAGE' ? 'bg-amber-500/20 text-amber-400' :
                            'bg-blue-500/20 text-blue-400'
                          }`}>
                            {post.category}
                          </span>
                        </td>
                        <td className="p-4 text-sm text-neutral-300">
                          <p className="font-bold">{post.author}</p>
                          <p className="text-xs text-neutral-500 line-clamp-1">{post.authorRole}</p>
                        </td>
                        <td className="p-4 text-xs text-neutral-400">{post.date}</td>
                        <td className="p-4 pr-6 text-right">
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => openImageEditor(post)}
                              className="p-2.5 bg-neutral-800 hover:bg-amber-500 text-neutral-300 hover:text-white rounded-lg transition-colors"
                              title="Đổi ảnh bìa nhanh"
                            >
                              <ImageIcon className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleEdit(post)}
                              className="p-2.5 bg-neutral-800 hover:bg-brand-orange text-neutral-300 hover:text-white rounded-lg transition-colors"
                              title="Sửa toàn bộ bài viết"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(post.slug)}
                              className="p-2.5 bg-red-950/40 hover:bg-red-600 text-red-400 hover:text-white rounded-lg transition-colors"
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
            )}
          </div>
        </>
      ) : (
        <form onSubmit={handleSave} className="space-y-8 font-sans">
          <div className="border-b border-white/10 pb-6 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="flex items-center gap-2 text-neutral-400 hover:text-white transition-colors text-xs font-monument uppercase tracking-widest"
            >
              <ArrowLeft className="w-4 h-4" /> Quay Lại
            </button>
            <h2 className="text-xl font-monument uppercase tracking-wider text-center">
              {isNew ? 'Viết Bài Mới' : 'Chỉnh Sửa Bài Viết'}
            </h2>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 bg-brand-orange hover:bg-white hover:text-black text-white px-6 py-3 text-xs font-monument tracking-widest uppercase transition-all rounded-full disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Đang lưu...' : 'Lưu bài viết'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Main Form Fields */}
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-neutral-900 border border-white/10 rounded-2xl p-6 md:p-8 space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest block">
                    Đường dẫn bài viết (Slug)
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!isNew}
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, '-'))}
                    placeholder="chan-thuong-pickleball-va-bai-tap-bo-tro"
                    className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-brand-orange transition-colors disabled:opacity-50 font-mono"
                  />
                  {isNew && (
                    <p className="text-[10px] text-neutral-500">
                      * Dùng làm ID tài liệu và URL bài viết. Chỉ cho phép chữ thường, số, dấu gạch ngang (ví dụ: `bai-viet-seo-moi`). Không thể chỉnh sửa sau khi tạo.
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest block">
                    Tiêu Đề Bài Viết
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Nhập tiêu đề chính bài viết..."
                    className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-brand-orange transition-colors"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest block">
                    Tóm Tắt Bài Viết (Excerpt)
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={excerpt}
                    onChange={(e) => setExcerpt(e.target.value)}
                    placeholder="Mô tả ngắn gọn, hấp dẫn về nội dung bài viết để kích thích người đọc và tối ưu hóa SEO Google..."
                    className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-brand-orange transition-colors resize-y min-h-[80px]"
                  />
                </div>

                <div className="space-y-4">
                  {/* Tab switches */}
                  <div className="flex border-b border-white/10 mb-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('edit')}
                      className={`px-5 py-2.5 text-xs font-monument uppercase tracking-widest border-b-2 transition-all ${
                        activeTab === 'edit'
                          ? 'border-brand-orange text-brand-orange font-bold font-monument'
                          : 'border-transparent text-neutral-400 hover:text-white'
                      }`}
                    >
                      ✍️ Soạn Thảo Khối (Notion)
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('preview')}
                      className={`px-5 py-2.5 text-xs font-monument uppercase tracking-widest border-b-2 transition-all ${
                        activeTab === 'preview'
                          ? 'border-brand-orange text-brand-orange font-bold font-monument'
                          : 'border-transparent text-neutral-400 hover:text-white'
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
                          <div className="bg-black/60 border border-white/10 rounded-2xl overflow-hidden shadow-md">
                            {/* Block header */}
                            <div className="bg-neutral-900 px-4 py-2 flex justify-between items-center border-b border-white/5 text-[10px] font-bold tracking-wider text-neutral-400 uppercase">
                              <div className="flex items-center gap-2">
                                <span className="text-neutral-600">#{index + 1}</span>
                                <span className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[8px] ${
                                  block.type === 'heading' ? 'bg-blue-500/20 text-blue-400' :
                                  block.type === 'image' ? 'bg-amber-500/20 text-amber-400' :
                                  block.type === 'quote' ? 'bg-purple-500/20 text-purple-400' :
                                  block.type === 'card_grid' ? 'bg-emerald-500/20 text-emerald-400' :
                                  block.type === 'faq' ? 'bg-teal-500/20 text-teal-300' :
                                  block.type === 'tldr' ? 'bg-cyan-500/20 text-cyan-300' :
                                  'bg-neutral-800 text-neutral-300'
                                }`}>
                                  {block.type === 'heading' && <Heading className="w-3 h-3" />}
                                  {block.type === 'image' && <ImageIcon className="w-3 h-3" />}
                                  {block.type === 'quote' && <Quote className="w-3 h-3" />}
                                  {block.type === 'text' && <Type className="w-3 h-3" />}
                                  {block.type === 'card_grid' && <Grid className="w-3 h-3" />}
                                  {block.type === 'faq' && <HelpCircle className="w-3 h-3" />}
                                  {block.type === 'tldr' && <Sparkles className="w-3 h-3" />}
                                  {block.type === 'heading' ? `Tiêu đề ${block.headingType || 'h2'}` : block.type === 'image' ? 'Hình ảnh' : block.type === 'quote' ? 'Trích dẫn' : block.type === 'card_grid' ? 'Khối Hộp (Grid)' : block.type === 'faq' ? 'Hỏi–Đáp (GEO)' : block.type === 'tldr' ? 'TL;DR (GEO)' : 'Văn bản'}
                                </span>
                              </div>
                              
                              <div className="flex items-center gap-3">
                                {/* Up/Down block switches */}
                                <div className="flex items-center bg-black/40 border border-white/5 rounded-md overflow-hidden">
                                  <button
                                    type="button"
                                    disabled={index === 0}
                                    onClick={() => moveBlock(block.id, 'up')}
                                    className="p-1.5 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors disabled:opacity-20"
                                  >
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={index === blocks.length - 1}
                                    onClick={() => moveBlock(block.id, 'down')}
                                    className="p-1.5 border-l border-white/5 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors disabled:opacity-20"
                                  >
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeBlock(block.id)}
                                  className="p-1.5 hover:bg-red-500/20 text-red-500 hover:text-red-400 rounded transition-colors"
                                  title="Xóa khối này"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Block Editors */}
                            <div className="p-4 bg-neutral-900/20">
                              {block.type === 'text' && (
                                <div className="space-y-2">
                                  {/* Text Editor Toolbar */}
                                  <div className="relative flex items-center gap-1.5 bg-neutral-950 px-3 py-1.5 border border-white/5 rounded-lg text-neutral-400">
                                    <button
                                      type="button"
                                      onClick={() => handleShortcutInsert(block.id, '**Chữ đậm**')}
                                      className="p-1 hover:bg-neutral-800 hover:text-white rounded transition-colors"
                                      title="Chữ in đậm"
                                    >
                                      <Bold className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleShortcutInsert(block.id, '*Chữ nghiêng*')}
                                      className="p-1 hover:bg-neutral-800 hover:text-white rounded transition-colors"
                                      title="Chữ in nghiêng"
                                    >
                                      <Italic className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleShortcutInsert(block.id, '[Mô tả link](https://...)')}
                                      className="p-1 hover:bg-neutral-800 hover:text-white rounded transition-colors"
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
                                      className={`flex items-center gap-1 px-1.5 py-1 rounded transition-colors text-[9px] font-bold uppercase tracking-wider ${
                                        linkPickerBlock === block.id
                                          ? 'bg-brand-orange/20 text-brand-orange'
                                          : 'hover:bg-neutral-800 hover:text-white'
                                      }`}
                                      title="Chèn link nội bộ (bài viết / trang dịch vụ)"
                                    >
                                      <Link2 className="w-3.5 h-3.5" /> Nội bộ
                                    </button>
                                    <span className="text-white/10 font-light">|</span>
                                    <button
                                      type="button"
                                      onClick={() => handleShortcutInsert(block.id, '* Dòng liệt kê mới')}
                                      className="p-1 hover:bg-neutral-800 hover:text-white rounded transition-colors"
                                      title="Dòng danh sách dấu chấm"
                                    >
                                      <List className="w-3.5 h-3.5" />
                                    </button>

                                    {/* Internal link picker dropdown */}
                                    {linkPickerBlock === block.id && (
                                      <div className="absolute top-full left-0 mt-2 w-[340px] max-w-[90vw] bg-neutral-900 border border-brand-orange/30 rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.6)] z-30 overflow-hidden">
                                        <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 bg-black/40">
                                          <span className="text-[10px] font-monument uppercase tracking-widest text-brand-orange">Chèn link nội bộ</span>
                                          <button
                                            type="button"
                                            onClick={() => setLinkPickerBlock(null)}
                                            className="text-neutral-500 hover:text-white transition-colors"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                        <div className="p-2 border-b border-white/5">
                                          <div className="flex items-center gap-2 bg-black border border-white/10 rounded-lg px-2.5 py-1.5">
                                            <Search className="w-3.5 h-3.5 text-neutral-500 flex-shrink-0" />
                                            <input
                                              type="text"
                                              autoFocus
                                              value={linkSearch}
                                              onChange={(e) => setLinkSearch(e.target.value)}
                                              placeholder="Tìm bài viết hoặc trang..."
                                              className="w-full bg-transparent text-xs text-white focus:outline-none font-sans"
                                            />
                                          </div>
                                          <p className="text-[9px] text-neutral-500 mt-1.5 px-0.5 font-sans">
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
                                              return <p className="px-3 py-4 text-center text-xs text-neutral-500 font-sans">Không tìm thấy kết quả.</p>;
                                            }
                                            return items.map(item => (
                                              <button
                                                key={item.key}
                                                type="button"
                                                onClick={() => insertInternalLink(block.id, item.label, item.path)}
                                                className="w-full text-left px-3 py-2 hover:bg-brand-orange/10 transition-colors group flex items-start gap-2"
                                              >
                                                <span className={`mt-0.5 text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded flex-shrink-0 ${
                                                  item.kind === 'Bài viết' ? 'bg-orange-500/20 text-orange-400' : 'bg-blue-500/20 text-blue-400'
                                                }`}>
                                                  {item.kind}
                                                </span>
                                                <span className="min-w-0">
                                                  <span className="block text-xs text-neutral-200 group-hover:text-white line-clamp-1 font-sans">{item.label}</span>
                                                  <span className="block text-[9px] text-neutral-500 font-mono truncate">{item.path}</span>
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
                                    className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-brand-orange transition-colors font-sans resize-y text-sm leading-relaxed"
                                  />
                                </div>
                              )}

                              {block.type === 'heading' && (
                                <div className="space-y-4">
                                  <div className="flex items-center gap-3">
                                    <span className="text-xs text-neutral-400 font-bold uppercase tracking-wider block">Cấp bậc tiêu đề:</span>
                                    <div className="flex bg-black border border-white/10 rounded-lg overflow-hidden">
                                      <button
                                        type="button"
                                        onClick={() => updateBlockValue(block.id, block.value, { headingType: 'h2' })}
                                        className={`px-3 py-1 text-[10px] font-bold ${
                                          block.headingType !== 'h3'
                                            ? 'bg-brand-orange text-white'
                                            : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                                        }`}
                                      >
                                        H2 (Mục lớn)
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => updateBlockValue(block.id, block.value, { headingType: 'h3' })}
                                        className={`px-3 py-1 text-[10px] font-bold border-l border-white/5 ${
                                          block.headingType === 'h3'
                                            ? 'bg-brand-orange text-white'
                                            : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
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
                                    className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-brand-orange transition-colors font-sans text-sm font-bold"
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
                                  className="w-full bg-black border border-l-4 border-l-brand-orange border-white/10 px-4 py-3 text-white focus:outline-none focus:border-brand-orange transition-colors font-sans italic text-sm"
                                />
                              )}

                              {block.type === 'faq' && (
                                <div className="space-y-3">
                                  <p className="text-[10px] text-teal-300/80 font-sans leading-relaxed">
                                    Khối Hỏi–Đáp tự sinh <b>FAQPage schema</b> — giúp AI (ChatGPT, Google AI Overviews, Perplexity) trích dẫn bài viết. Trả lời trực tiếp, gọn 2-3 câu.
                                  </p>
                                  <div className="space-y-1">
                                    <span className="text-[10px] text-neutral-400 uppercase tracking-widest block font-bold">Câu hỏi</span>
                                    <input
                                      type="text"
                                      required
                                      value={block.value}
                                      onChange={(e) => updateBlockValue(block.id, e.target.value)}
                                      placeholder="Ví dụ: Đau cổ vai gáy bao lâu thì nên đi trị liệu?"
                                      className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-teal-400 transition-colors font-sans text-sm font-bold"
                                    />
                                  </div>
                                  <div className="space-y-1">
                                    <span className="text-[10px] text-neutral-400 uppercase tracking-widest block font-bold">Câu trả lời (2-3 câu, đi thẳng vào đáp án)</span>
                                    <textarea
                                      rows={3}
                                      required
                                      value={block.answer || ''}
                                      onChange={(e) => updateBlockValue(block.id, block.value, { answer: e.target.value })}
                                      placeholder="Trả lời trực tiếp ngay câu đầu tiên. Sau đó bổ sung 1-2 câu ngữ cảnh nếu cần."
                                      className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-teal-400 transition-colors font-sans text-sm resize-y"
                                    />
                                  </div>
                                </div>
                              )}

                              {block.type === 'tldr' && (
                                <div className="space-y-2">
                                  <p className="text-[10px] text-cyan-300/80 font-sans leading-relaxed">
                                    <b>TL;DR</b> — tóm tắt 2-4 câu đặt đầu bài. AI và người đọc lướt đều ưu tiên phần này. Nên đặt khối này ở vị trí #1.
                                  </p>
                                  <textarea
                                    rows={4}
                                    required
                                    value={block.value}
                                    onChange={(e) => updateBlockValue(block.id, e.target.value)}
                                    placeholder="Tóm tắt: bài này trả lời câu hỏi gì, kết luận chính là gì, con số quan trọng nhất..."
                                    className="w-full bg-black border border-l-4 border-l-cyan-400 border-white/10 px-4 py-3 text-white focus:outline-none focus:border-cyan-400 transition-colors font-sans text-sm resize-y"
                                  />
                                </div>
                              )}

                              {block.type === 'image' && (
                                <div className="space-y-4">
                                  {/* Image File Uploader Dropzone */}
                                  <div className="space-y-1">
                                    <span className="text-[10px] text-neutral-400 uppercase tracking-widest block font-bold flex justify-between items-center">
                                      <span>Tải Ảnh Lên</span>
                                      {uploadingBlocks[block.id] && (
                                        <span className="text-[9px] text-brand-orange lowercase flex items-center gap-1 font-sans font-normal">
                                          <Loader2 className="w-2.5 h-2.5 animate-spin" /> đang tải...
                                        </span>
                                      )}
                                    </span>
                                    
                                    <div className="relative group border border-dashed border-white/10 hover:border-brand-orange/40 rounded-xl overflow-hidden bg-black/40 transition-colors p-4 flex flex-col items-center justify-center text-center cursor-pointer min-h-[100px]">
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
                                        <div className="relative w-full aspect-[16/10] bg-neutral-950 overflow-hidden rounded-lg">
                                          <img src={block.value} alt="Block content" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                                          <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 text-white">
                                            <Upload className="w-5 h-5 text-brand-orange animate-bounce" />
                                            <span className="text-[9px] uppercase tracking-wider font-bold">Đổi hình ảnh</span>
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="flex flex-col items-center gap-2 py-1">
                                          <div className="p-2.5 rounded-full bg-white/5 group-hover:bg-brand-orange/10 group-hover:text-brand-orange transition-all">
                                            <Upload className="w-4 h-4 text-neutral-400 group-hover:text-brand-orange" />
                                          </div>
                                          <div>
                                            <p className="text-[10px] text-neutral-300 font-bold uppercase tracking-wider">Chọn ảnh từ máy tính</p>
                                            <p className="text-[8px] text-neutral-500 font-sans mt-0.5">Kéo thả hoặc click vào đây</p>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* URL input fallback */}
                                  <div className="space-y-1">
                                    <span className="text-[9px] text-neutral-500 uppercase tracking-widest block font-bold">Hoặc dùng Liên kết hình ảnh (URL)</span>
                                    <input
                                      type="text"
                                      required
                                      value={block.value}
                                      onChange={(e) => updateBlockValue(block.id, e.target.value)}
                                      placeholder="https://images.unsplash.com/photo-..."
                                      className="w-full bg-black border border-white/10 px-4 py-2 text-white focus:outline-none focus:border-brand-orange transition-colors text-xs font-mono rounded-lg"
                                    />
                                  </div>

                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {/* Alignment controls */}
                                    <div className="space-y-2">
                                      <span className="text-[10px] text-neutral-400 uppercase tracking-widest block font-bold">Căn lề ảnh</span>
                                      <div className="flex bg-black border border-white/10 rounded-lg overflow-hidden w-fit">
                                        <button
                                          type="button"
                                          onClick={() => updateBlockValue(block.id, block.value, { alignment: 'left' })}
                                          className={`p-2 ${block.alignment === 'left' ? 'bg-brand-orange text-white' : 'text-neutral-400 hover:text-white hover:bg-neutral-800'}`}
                                          title="Căn trái (Chữ bao quanh)"
                                        >
                                          <AlignLeft className="w-4 h-4" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => updateBlockValue(block.id, block.value, { alignment: 'center' })}
                                          className={`p-2 border-l border-white/5 ${block.alignment === 'center' || !block.alignment ? 'bg-brand-orange text-white' : 'text-neutral-400 hover:text-white hover:bg-neutral-800'}`}
                                          title="Căn giữa dòng"
                                        >
                                          <AlignCenter className="w-4 h-4" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => updateBlockValue(block.id, block.value, { alignment: 'right' })}
                                          className={`p-2 border-l border-white/5 ${block.alignment === 'right' ? 'bg-brand-orange text-white' : 'text-neutral-400 hover:text-white hover:bg-neutral-800'}`}
                                          title="Căn phải (Chữ bao quanh)"
                                        >
                                          <AlignRight className="w-4 h-4" />
                                        </button>
                                      </div>
                                    </div>

                                    {/* Width controls */}
                                    <div className="space-y-2">
                                      <span className="text-[10px] text-neutral-400 uppercase tracking-widest block font-bold">Kích thước</span>
                                      <div className="flex bg-black border border-white/10 rounded-lg overflow-hidden w-fit">
                                        <button
                                          type="button"
                                          onClick={() => updateBlockValue(block.id, block.value, { width: 'small' })}
                                          className={`px-3 py-1.5 text-[9px] font-bold ${block.width === 'small' ? 'bg-brand-orange text-white' : 'text-neutral-400 hover:text-white hover:bg-neutral-800'}`}
                                        >
                                          Nhỏ (33%)
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => updateBlockValue(block.id, block.value, { width: 'medium' })}
                                          className={`px-3 py-1.5 text-[9px] font-bold border-l border-white/5 ${block.width === 'medium' ? 'bg-brand-orange text-white' : 'text-neutral-400 hover:text-white hover:bg-neutral-800'}`}
                                        >
                                          Vừa (50%)
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => updateBlockValue(block.id, block.value, { width: 'full' })}
                                          className={`px-3 py-1.5 text-[9px] font-bold border-l border-white/5 ${block.width === 'full' || !block.width ? 'bg-brand-orange text-white' : 'text-neutral-400 hover:text-white hover:bg-neutral-800'}`}
                                        >
                                          Lớn (100%)
                                        </button>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Caption */}
                                  <div className="space-y-1">
                                    <span className="text-[10px] text-neutral-400 uppercase tracking-widest block font-bold">Chú thích dưới ảnh</span>
                                    <input
                                      type="text"
                                      value={block.caption || ''}
                                      onChange={(e) => updateBlockValue(block.id, block.value, { caption: e.target.value })}
                                      placeholder="Hình 1: Chuyên gia bóc tách màng cơ IASTM tại Sala..."
                                      className="w-full bg-black border border-white/10 px-4 py-2 text-white focus:outline-none focus:border-brand-orange transition-colors text-xs font-sans rounded-lg"
                                    />
                                  </div>

                                  {/* Alt text & Source */}
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                      <span className="text-[10px] text-neutral-400 uppercase tracking-widest block font-bold">Thẻ Alt của ảnh (SEO)</span>
                                      <input
                                        type="text"
                                        value={block.altText || ''}
                                        onChange={(e) => updateBlockValue(block.id, block.value, { altText: e.target.value })}
                                        placeholder="Ví dụ: Giãn cơ vai gáy đúng tư thế"
                                        className="w-full bg-black border border-white/10 px-4 py-2 text-white focus:outline-none focus:border-brand-orange transition-colors text-xs font-sans rounded-lg"
                                      />
                                    </div>
                                    <div className="space-y-1">
                                      <span className="text-[10px] text-neutral-400 uppercase tracking-widest block font-bold">Nguồn ảnh (Source)</span>
                                      <input
                                        type="text"
                                        value={block.imageSource || ''}
                                        onChange={(e) => updateBlockValue(block.id, block.value, { imageSource: e.target.value })}
                                        placeholder="Ví dụ: Active Fox / Unsplash"
                                        className="w-full bg-black border border-white/10 px-4 py-2 text-white focus:outline-none focus:border-brand-orange transition-colors text-xs font-sans rounded-lg"
                                      />
                                    </div>
                                  </div>

                                  {/* Visual preview */}
                                  {block.value && (
                                    <div className="mt-2 relative w-32 aspect-[16/10] bg-black border border-white/10 rounded-lg overflow-hidden">
                                      <img src={block.value} alt="" className="w-full h-full object-cover" />
                                    </div>
                                  )}
                                </div>
                              )}

                              {block.type === 'card_grid' && (
                                <div className="space-y-4 text-left">
                                  <span className="text-[10px] text-neutral-400 uppercase tracking-widest block font-bold">Danh sách thẻ thông tin (Grid 2 cột)</span>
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
                                          <div key={idx} className="bg-black/40 border border-white/10 p-4 rounded-xl space-y-3 relative">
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
                                                className="text-[10px] text-red-500 hover:text-red-400 font-bold uppercase tracking-wider transition-colors"
                                              >
                                                Xóa thẻ
                                              </button>
                                            </div>
                                            <div className="space-y-1">
                                              <label className="text-[9px] text-neutral-400 font-bold uppercase tracking-widest block">Tiêu đề thẻ</label>
                                              <input
                                                type="text"
                                                value={item.title || ''}
                                                onChange={(e) => {
                                                  const copy = [...items];
                                                  copy[idx] = { ...copy[idx], title: e.target.value };
                                                  updateItems(copy);
                                                }}
                                                placeholder="Ví dụ: Giao bóng dưới thắt lưng..."
                                                className="w-full bg-black border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-orange rounded-lg"
                                              />
                                            </div>
                                            <div className="space-y-1">
                                              <label className="text-[9px] text-neutral-400 font-bold uppercase tracking-widest block">Mô tả thẻ</label>
                                              <textarea
                                                rows={2}
                                                value={item.description || ''}
                                                onChange={(e) => {
                                                  const copy = [...items];
                                                  copy[idx] = { ...copy[idx], description: e.target.value };
                                                  updateItems(copy);
                                                }}
                                                placeholder="Ví dụ: Phát bóng phải đánh thấp hơn thắt lưng, chéo sân..."
                                                className="w-full bg-black border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-orange rounded-lg resize-y"
                                              />
                                            </div>
                                          </div>
                                        ))}
                                        <button
                                          type="button"
                                          onClick={() => {
                                            updateItems([...items, { title: '', description: '' }]);
                                          }}
                                          className="w-full py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white border border-white/10 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors"
                                        >
                                          + Thêm thẻ mới
                                        </button>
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
                        <span className="bg-[#bd7a58] text-white text-[9px] font-monument tracking-wider uppercase px-4 py-1.5 rounded-full shadow-sm mb-6 inline-block">
                          {category}
                        </span>
                        <h1 className="text-3xl md:text-5xl font-monument uppercase tracking-tight text-[#2c1d11] mb-8 leading-tight">
                          {title || 'Tiêu Đề Trực Quan Bài Viết'}
                        </h1>
                        <div className="flex items-center gap-3 py-4 border-y border-neutral-200/50 mb-10 text-[10px] text-neutral-400 font-sans">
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
              <div className="bg-neutral-900 border border-white/10 rounded-2xl p-6 space-y-6">
                <h3 className="font-bold text-sm uppercase tracking-widest border-b border-white/5 pb-3">Phân loại & Cài đặt</h3>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest block">
                    Chuyên Mục
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as 'TẬP LUYỆN' | 'MASSAGE' | 'PHỤC HỒI')}
                    className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-brand-orange transition-colors"
                  >
                    <option value="TẬP LUYỆN">🏋️ TẬP LUYỆN</option>
                    <option value="MASSAGE">💆 MASSAGE</option>
                    <option value="PHỤC HỒI">❤️ PHỤC HỒI</option>
                  </select>
                </div>

                <div className="space-y-3">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest block flex justify-between items-center">
                    <span>Ảnh Bìa Bài Viết</span>
                    {coverUploading && (
                      <span className="text-[10px] text-brand-orange lowercase flex items-center gap-1 font-sans">
                        <Loader2 className="w-3 h-3 animate-spin" /> đang tải...
                      </span>
                    )}
                  </label>
                  
                  {/* File Upload Dropzone / Trigger */}
                  <div className="relative group border border-dashed border-white/10 hover:border-brand-orange/40 rounded-xl overflow-hidden bg-black/40 transition-colors p-4 flex flex-col items-center justify-center text-center cursor-pointer min-h-[120px]">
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
                      <div className="relative w-full aspect-[16/10] bg-neutral-950 overflow-hidden rounded-lg">
                        <img src={coverImg} alt="Preview" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 text-white">
                          <Upload className="w-6 h-6 text-brand-orange animate-bounce" />
                          <span className="text-[10px] uppercase tracking-wider font-bold">Thay đổi ảnh bìa</span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-3 py-2">
                        <div className="p-3 rounded-full bg-white/5 group-hover:bg-brand-orange/10 group-hover:text-brand-orange transition-all">
                          <Upload className="w-5 h-5 text-neutral-400 group-hover:text-brand-orange" />
                        </div>
                        <div>
                          <p className="text-[11px] text-neutral-300 font-bold uppercase tracking-wider">Tải lên ảnh bìa</p>
                          <p className="text-[9px] text-neutral-500 font-sans mt-1">Kéo thả hoặc click để chọn ảnh từ máy</p>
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
                      className="w-full bg-black/40 border border-white/10 px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brand-orange transition-colors font-mono rounded-lg"
                    />
                  </div>

                  {/* Toggle Image Optimization */}
                  <div className="flex items-center gap-2 bg-black/40 border border-white/10 p-3 rounded-xl">
                    <input
                      type="checkbox"
                      id="opt-img"
                      checked={autoOptimizeImages}
                      onChange={(e) => setAutoOptimizeImages(e.target.checked)}
                      className="accent-brand-orange w-4 h-4 cursor-pointer"
                    />
                    <label htmlFor="opt-img" className="text-[10px] font-bold text-neutral-300 uppercase tracking-wider cursor-pointer select-none">
                      Tối ưu ảnh (1920x1080px & Nén &lt; 180kb)
                    </label>
                  </div>

                  {/* Cover Image SEO fields */}
                  <div className="space-y-3 pt-2 border-t border-white/5">
                    <div className="space-y-1">
                      <span className="text-[9px] text-neutral-400 uppercase tracking-widest block font-bold">Thẻ Alt của ảnh bìa (SEO)</span>
                      <input
                        type="text"
                        value={coverImgAlt}
                        onChange={(e) => setCoverImgAlt(e.target.value)}
                        placeholder="Ví dụ: Phong tap functional training Active Fox Sala"
                        className="w-full bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-orange transition-colors rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[9px] text-neutral-400 uppercase tracking-widest block font-bold">Chú thích ảnh bìa (Caption)</span>
                      <input
                        type="text"
                        value={coverImgCaption}
                        onChange={(e) => setCoverImgCaption(e.target.value)}
                        placeholder="Ví dụ: Trang thiet bi hien dai..."
                        className="w-full bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-orange transition-colors rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[9px] text-neutral-400 uppercase tracking-widest block font-bold">Nguồn ảnh bìa (Source)</span>
                      <input
                        type="text"
                        value={coverImgSource}
                        onChange={(e) => setCoverImgSource(e.target.value)}
                        placeholder="Ví dụ: Active Fox Media / Unsplash..."
                        className="w-full bg-black/40 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-orange transition-colors rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest block">
                    Ngày Đăng
                  </label>
                  <input
                    type="text"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    placeholder="26/05/2026"
                    className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-brand-orange transition-colors"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest block">
                    Thời Gian Đọc (Ước tính)
                  </label>
                  <input
                    type="text"
                    required
                    value={readTime}
                    onChange={(e) => setReadTime(e.target.value)}
                    placeholder="5 phút đọc"
                    className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-brand-orange transition-colors"
                  />
                </div>
              </div>

              <div className="bg-neutral-900 border border-white/10 rounded-2xl p-6 space-y-6">
                <h3 className="font-bold text-sm uppercase tracking-widest border-b border-white/5 pb-3">Tác Giả (E-E-A-T)</h3>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest block">
                    Tên Tác Giả
                  </label>
                  <input
                    type="text"
                    required
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="Đội ngũ chuyên môn Active Fox"
                    className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-brand-orange transition-colors"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest block">
                    Vai Trò / Chức Danh
                  </label>
                  <input
                    type="text"
                    required
                    value={authorRole}
                    onChange={(e) => setAuthorRole(e.target.value)}
                    placeholder="Tham vấn y sinh thể thao"
                    className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-brand-orange transition-colors"
                  />
                </div>
              </div>

              {/* SEO Meta (Google) */}
              <div className="bg-neutral-900 border border-white/10 rounded-2xl p-6 space-y-6">
                <h3 className="font-bold text-sm uppercase tracking-widest border-b border-white/5 pb-3 flex items-center gap-2">
                  <Search className="w-4 h-4 text-brand-orange" /> SEO Meta (Google)
                </h3>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest flex justify-between">
                    <span>Meta Title</span>
                    <span className={`font-mono ${metaTitle.length > 60 ? 'text-red-400' : 'text-neutral-500'}`}>{metaTitle.length}/60</span>
                  </label>
                  <input
                    type="text"
                    maxLength={70}
                    value={metaTitle}
                    onChange={(e) => setMetaTitle(e.target.value)}
                    placeholder="Để trống = dùng tiêu đề bài viết"
                    className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-brand-orange transition-colors text-sm"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest flex justify-between">
                    <span>Meta Description</span>
                    <span className={`font-mono ${metaDesc.length > 160 ? 'text-red-400' : 'text-neutral-500'}`}>{metaDesc.length}/160</span>
                  </label>
                  <textarea
                    rows={3}
                    maxLength={170}
                    value={metaDesc}
                    onChange={(e) => setMetaDesc(e.target.value)}
                    placeholder="Để trống = dùng tóm tắt bài viết"
                    className="w-full bg-black border border-white/10 px-4 py-3 text-white focus:outline-none focus:border-brand-orange transition-colors text-sm resize-y"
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
              <div className="bg-neutral-900 border border-white/10 rounded-2xl p-6 space-y-4">
                <h3 className="font-bold text-sm uppercase tracking-widest border-b border-white/5 pb-3 flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-emerald-400" /> Điểm SEO / GEO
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
                        <div className="flex-grow h-2 bg-black rounded-full overflow-hidden">
                          <div className={`h-full rounded-full transition-all ${pct >= 75 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${pct}%` }} />
                        </div>
                        <span className={`text-sm font-bold ${pct >= 75 ? 'text-emerald-400' : pct >= 50 ? 'text-amber-400' : 'text-red-400'}`}>{pct}</span>
                      </div>
                      <ul className="space-y-2">
                        {checks.map((c, i) => (
                          <li key={i} className={`flex items-start gap-2 text-xs font-sans ${c.ok ? 'text-neutral-300' : 'text-neutral-500'}`}>
                            {c.ok
                              ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                              : <AlertCircle className="w-3.5 h-3.5 text-neutral-600 flex-shrink-0 mt-0.5" />}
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
