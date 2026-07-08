// TẠM THỜI ẨN ẢNH BLOG.
// Khi đã có ảnh đúng của Active Fox, đổi HIDE_BLOG_IMAGES = false để hiện lại.
export const HIDE_BLOG_IMAGES = false;

interface BlogImageProps {
  src: string;
  alt: string;
  className?: string;
}

/**
 * Render ảnh blog, hoặc một placeholder gradient theo tông thương hiệu khi
 * HIDE_BLOG_IMAGES = true. Placeholder giữ nguyên className (kích thước/vị trí)
 * nên layout card/hero không bị vỡ khi ẩn ảnh.
 */
export function BlogImage({ src, alt, className }: BlogImageProps) {
  if (HIDE_BLOG_IMAGES) {
    return (
      <div
        aria-hidden="true"
        className={className}
        style={{
          background:
            'linear-gradient(135deg, #ece8e1 0%, #ddd2c6 55%, #cdbfb0 100%)',
        }}
      />
    );
  }
  return <img src={src} alt={alt} className={className} />;
}
