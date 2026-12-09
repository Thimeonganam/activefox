import { useState } from "react";

// TẠM THỜI ẨN ẢNH BLOG.
// Khi đã có ảnh đúng của Active Fox, đổi HIDE_BLOG_IMAGES = false để hiện lại.
export const HIDE_BLOG_IMAGES = false;

interface BlogImageProps {
  src: string;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
  /** Ảnh đầu trang (LCP): tải ngay, ưu tiên cao, không lazy. */
  priority?: boolean;
}

/**
 * Render ảnh blog với referrerPolicy="no-referrer" và fallback khi ảnh lỗi hoặc HIDE_BLOG_IMAGES = true.
 */
export function BlogImage({ src, alt, className, loading = "lazy", priority = false }: BlogImageProps) {
  const [hasError, setHasError] = useState(false);

  if (HIDE_BLOG_IMAGES || hasError || !src) {
    return (
      <div
        aria-hidden="true"
        className={className}
        style={{
          background:
            'linear-gradient(135deg, #1e1510 0%, #2c1d11 55%, #140d08 100%)',
        }}
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      width={1200}
      height={750}
      decoding="async"
      loading={priority ? "eager" : loading}
      fetchPriority={priority ? "high" : undefined}
    />
  );
}
