/**
 * Bắt và lưu tạm tham số UTM (nguồn quảng cáo) lúc khách vừa vào web từ link ads.
 *
 * Vì sao cần: React Router điều hướng kiểu SPA không giữ query string khi khách
 * bấm sang trang khác trong web, nên nếu chỉ đọc window.location.search lúc submit
 * form thì phần lớn trường hợp utm_source/medium/campaign đã rớt mất — sheet lead
 * luôn trống các cột này dù link ads có gắn đủ tham số. Giải pháp: bắt 1 lần duy
 * nhất ngay lúc trang tải (main.tsx), lưu vào sessionStorage — sống suốt phiên
 * duyệt web hiện tại, tự xoá khi đóng tab (đúng ý nghĩa "khách đến từ đâu trong
 * lần ghé thăm này", không lưu vĩnh viễn gây sai lệch quy về sau).
 */

const STORAGE_KEY = 'af_utm_v1';

export interface StoredUtm {
  source: string;
  medium: string;
  campaign: string;
  term: string;
  content: string;
  landingUrl: string;
}

const EMPTY: StoredUtm = { source: '', medium: '', campaign: '', term: '', content: '', landingUrl: '' };

/**
 * Gọi 1 lần lúc app khởi động (main.tsx). Chỉ ghi đè dữ liệu cũ khi URL hiện tại
 * thực sự có utm_source — nếu khách điều hướng tiếp trong web (không có utm mới),
 * giữ nguyên lần gắn UTM gần nhất trong phiên để không mất công quy nguồn.
 */
export function captureUtmOnLoad(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    const source = params.get('utm_source');
    if (!source) return; // không phải lượt vào từ link ads có gắn utm -> giữ nguyên dữ liệu cũ (nếu có)

    const data: StoredUtm = {
      source,
      medium: params.get('utm_medium') || '',
      campaign: params.get('utm_campaign') || '',
      term: params.get('utm_term') || '',
      content: params.get('utm_content') || '',
      landingUrl: window.location.href
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('captureUtmOnLoad error:', e);
  }
}

/** Đọc lại UTM đã lưu trong phiên hiện tại để đính kèm vào payload gửi lead. */
export function getStoredUtm(): StoredUtm {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    return { ...EMPTY, ...JSON.parse(raw) };
  } catch (_) {
    return EMPTY;
  }
}
