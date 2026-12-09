export type ServiceCategory = 'massage' | 'gym' | 'group';

export interface ClubLocation {
  id: string;
  name: string;
  shortName: string;
  district: string;
  address: string;
  hours: string;
  hotline: string;
  image: string;
}

export interface AddonItem {
  id: string;
  name: string;
  shortDesc: string;
  price: number;
  originalPrice?: number;
  duration?: string;
}

export interface PackageItem {
  id: string;
  category: ServiceCategory;
  categoryLabel: string;
  name: string;
  perks?: string[];
  unitPrice: number;
  price: number;
  /** Giá thường áp dụng khi khách KHÔNG đủ điều kiện ưu đãi Trial từ CRM */
  regularPrice: number;
  regularLabel?: string;
  isTrial: boolean;
  isPostTrial: boolean;
  status?: 'Đang chạy' | 'New';
  suggestedAddonIds: string[];
}

export const CLUB_LOCATIONS: ClubLocation[] = [
  {
    id: 'sala',
    name: 'Active Fox Sala',
    shortName: 'CLB Sala',
    district: 'P. An Khánh, TP. Thủ Đức',
    address: '62 Hoàng Thế Thiện, Phường An Khánh, TP. HCM',
    hours: '06:00 – 21:30',
    hotline: '0377 823 856',
    image: 'https://i.postimg.cc/y8ht0130/DSC00783-(1).jpg',
  },
  {
    id: 'caothang',
    name: 'Active Fox Cao Thắng',
    shortName: 'CLB Cao Thắng',
    district: 'Quận 10, TP. HCM',
    address: '175B Cao Thắng, Phường Hòa Hưng, TP. HCM',
    hours: '06:00 – 21:30',
    hotline: '0377 823 856',
    image: 'https://i.postimg.cc/0yHmWmwT/DSC06367.jpg',
  },
];

export const SERVICE_CATEGORIES: { id: ServiceCategory; label: string }[] = [
  { id: 'massage', label: 'Sports Massage' },
  { id: 'gym', label: 'Gym' },
  { id: 'group', label: 'Group Training' },
];

export const ADDONS_CATALOG: Record<string, AddonItem> = {
  'ice-bath': {
    id: 'ice-bath',
    name: 'Ngâm đá 1 lượt (Ice Bath)',
    shortDesc: 'Phục hồi cơ sâu, giảm viêm tức thì sau buổi tập',
    price: 150000,
    duration: '15–20 phút',
  },
  'group-1': {
    id: 'group-1',
    name: 'Vé Group Training 1 buổi',
    shortDesc: 'Tham gia 1 buổi lớp tập nhóm cùng HLV',
    price: 250000,
    duration: '60 phút',
  },
  'massage-neck-30': {
    id: 'massage-neck-30',
    name: 'Massage cổ vai gáy 30 phút',
    shortDesc: 'Giải tỏa căng cứng vùng cổ - vai - gáy chuyên sâu',
    price: 350000,
    duration: '30 phút',
  },
  'sports-massage-60': {
    id: 'sports-massage-60',
    name: 'Sports Massage 60 phút (buổi thêm)',
    shortDesc: 'Trị liệu cơ thể thao chuẩn Active Fox',
    price: 700000,
    duration: '60 phút',
  },
  'sports-massage-90': {
    id: 'sports-massage-90',
    name: 'Sports Massage 90 phút',
    shortDesc: 'Trị liệu toàn thân chuyên sâu kéo dài 90 phút',
    price: 910000,
    duration: '90 phút',
  },
  'gym-1m': {
    id: 'gym-1m',
    name: 'Thẻ tập Gym – 1 tháng',
    shortDesc: 'Tập luyện toàn thời gian tại khu Functional & Gym',
    price: 1500000,
    duration: '1 tháng',
  },
};

export const ONLINE_PACKAGES: PackageItem[] = [
  // ================= MASSAGE (CHUẨN, <12 BUỔI) =================
  // Trial (3 gói)
  {
    id: 'msg-trial-60-hlv',
    category: 'massage',
    categoryLabel: 'Sports Massage',
    name: 'Gói trải nghiệm Sports Massage 60 phút + 15p tập luyện bổ trợ cùng HLV',
    perks: [
      '60 phút Sports Massage giải cơ chuyên sâu',
      '15 phút tập luyện bổ trợ cùng HLV',
    ],
    unitPrice: 420000,
    price: 420000,
    regularPrice: 700000,
    regularLabel: 'Sports Massage 60 phút (chuẩn) – 1 buổi',
    isTrial: true,
    isPostTrial: false,
    status: 'Đang chạy',
    suggestedAddonIds: ['ice-bath'],
  },
  {
    id: 'msg-trial-60-upgrade-90',
    category: 'massage',
    categoryLabel: 'Sports Massage',
    name: 'Gói trải nghiệm Sports Massage 60 phút + free upgrade 90 phút',
    perks: [
      'Miễn phí nâng cấp từ 60 phút lên 90 phút trị liệu toàn thân',
      'Sử dụng phòng tắm & tiện ích CLB',
    ],
    unitPrice: 420000,
    price: 420000,
    regularPrice: 910000,
    regularLabel: 'Sports Massage 90 phút (chuẩn) – 1 buổi',
    isTrial: true,
    isPostTrial: false,
    status: 'Đang chạy',
    suggestedAddonIds: ['ice-bath'],
  },
  {
    id: 'msg-trial-neck-30',
    category: 'massage',
    categoryLabel: 'Sports Massage',
    name: 'Gói trải nghiệm Massage cổ - vai - gáy 30 phút',
    perks: [
      '30 phút tập trung giải phóng căng cứng vùng cổ - vai - gáy',
    ],
    unitPrice: 210000,
    price: 210000,
    regularPrice: 350000,
    regularLabel: 'Massage cổ vai gáy 30 phút – 1 buổi',
    isTrial: true,
    isPostTrial: false,
    status: 'Đang chạy',
    suggestedAddonIds: ['ice-bath'],
  },

  // Gói bán sau trial (7 gói)
  {
    id: 'msg-neck-30-1',
    category: 'massage',
    categoryLabel: 'Sports Massage',
    name: 'Massage cổ vai gáy 30 phút – 1 buổi',
    unitPrice: 350000,
    price: 350000,
    regularPrice: 350000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['ice-bath'],
  },
  {
    id: 'msg-neck-30-5',
    category: 'massage',
    categoryLabel: 'Sports Massage',
    name: 'Massage cổ vai gáy 30 phút – 5 buổi',
    unitPrice: 400000,
    price: 1560000,
    regularPrice: 1560000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['ice-bath'],
  },
  {
    id: 'msg-neck-30-10',
    category: 'massage',
    categoryLabel: 'Sports Massage',
    name: 'Massage cổ vai gáy 30 phút – 10 buổi',
    unitPrice: 340000,
    price: 2650000,
    regularPrice: 2650000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['ice-bath'],
  },
  {
    id: 'msg-60-std-1',
    category: 'massage',
    categoryLabel: 'Sports Massage',
    name: 'Sports Massage 60 phút (chuẩn) – 1 buổi',
    unitPrice: 700000,
    price: 700000,
    regularPrice: 700000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['ice-bath'],
  },
  {
    id: 'msg-60-std-12',
    category: 'massage',
    categoryLabel: 'Sports Massage',
    name: 'Sports Massage 60 phút (chuẩn) – 12 buổi',
    unitPrice: 600000,
    price: 7200000,
    regularPrice: 7200000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['ice-bath'],
  },
  {
    id: 'msg-90-std-1',
    category: 'massage',
    categoryLabel: 'Sports Massage',
    name: 'Sports Massage 90 phút (chuẩn) – 1 buổi',
    unitPrice: 910000,
    price: 910000,
    regularPrice: 910000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['ice-bath'],
  },
  {
    id: 'msg-90-std-12',
    category: 'massage',
    categoryLabel: 'Sports Massage',
    name: 'Sports Massage 90 phút (chuẩn) – 12 buổi',
    unitPrice: 780000,
    price: 9360000,
    regularPrice: 9360000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['ice-bath'],
  },

  // ================= GYM =================
  // Trial (2 gói)
  {
    id: 'gym-trial-activate',
    category: 'gym',
    categoryLabel: 'Gym',
    name: 'Gói trải nghiệm tập luyện 1 tháng - Fox Activate',
    perks: [
      '1 tháng tập gym toàn thời gian',
      'Tặng 1 buổi Sports Massage 60p',
      'Tặng 1 buổi Coaching 1:1',
      'Sử dụng tủ đồ, phòng tắm',
    ],
    unitPrice: 599000,
    price: 599000,
    regularPrice: 1500000,
    regularLabel: 'Thẻ tập Gym – 1 tháng',
    isTrial: true,
    isPostTrial: false,
    status: 'Đang chạy',
    suggestedAddonIds: ['group-1', 'massage-neck-30', 'sports-massage-60', 'sports-massage-90', 'ice-bath'],
  },
  {
    id: 'gym-trial-start',
    category: 'gym',
    categoryLabel: 'Gym',
    name: 'Gói trải nghiệm tập luyện 1 tuần - Fox Start',
    perks: [
      '1 tuần tập gym toàn thời gian',
      'Tặng 1 buổi Coaching 1:1 hoặc 1 buổi tập lớp',
      'Sử dụng tủ đồ, phòng tắm',
    ],
    unitPrice: 200000,
    price: 200000,
    regularPrice: 1500000,
    regularLabel: 'Thẻ tập Gym – 1 tháng',
    isTrial: true,
    isPostTrial: false,
    status: 'New',
    suggestedAddonIds: ['group-1', 'massage-neck-30', 'sports-massage-60', 'sports-massage-90', 'ice-bath'],
  },

  // Gói bán sau trial (4 gói)
  {
    id: 'gym-1m',
    category: 'gym',
    categoryLabel: 'Gym',
    name: 'Thẻ tập Gym – 1 tháng',
    unitPrice: 1500000,
    price: 1500000,
    regularPrice: 1500000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['group-1', 'massage-neck-30', 'sports-massage-60', 'sports-massage-90', 'ice-bath'],
  },
  {
    id: 'gym-3m',
    category: 'gym',
    categoryLabel: 'Gym',
    name: 'Thẻ tập Gym – 3 tháng',
    unitPrice: 750000,
    price: 2250000,
    regularPrice: 2250000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['group-1', 'massage-neck-30', 'sports-massage-60', 'sports-massage-90', 'ice-bath'],
  },
  {
    id: 'gym-6m',
    category: 'gym',
    categoryLabel: 'Gym',
    name: 'Thẻ tập Gym – 6 tháng',
    unitPrice: 650000,
    price: 3900000,
    regularPrice: 3900000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['group-1', 'massage-neck-30', 'sports-massage-60', 'sports-massage-90', 'ice-bath'],
  },
  {
    id: 'gym-12m',
    category: 'gym',
    categoryLabel: 'Gym',
    name: 'Thẻ tập Gym – 12 tháng',
    unitPrice: 500000,
    price: 6000000,
    regularPrice: 6000000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['group-1', 'massage-neck-30', 'sports-massage-60', 'sports-massage-90', 'ice-bath'],
  },

  // ================= GROUP TRAINING (< 30 VÉ) =================
  // Trial (2 gói)
  {
    id: 'group-trial-1',
    category: 'group',
    categoryLabel: 'Group Training',
    name: 'Gói trải nghiệm Group Training 1 buổi',
    perks: [
      'Tham gia 1 buổi lớp tập nhóm cùng HLV',
      'Sử dụng đầy đủ trang thiết bị & phòng tắm',
    ],
    unitPrice: 59000,
    price: 59000,
    regularPrice: 250000,
    regularLabel: 'Vé tập nhóm – 1 vé',
    isTrial: true,
    isPostTrial: false,
    status: 'Đang chạy',
    suggestedAddonIds: ['massage-neck-30', 'sports-massage-60', 'sports-massage-90', 'ice-bath', 'gym-1m'],
  },
  {
    id: 'group-trial-3',
    category: 'group',
    categoryLabel: 'Group Training',
    name: 'Gói trải nghiệm Group Training 3 buổi',
    perks: [
      'Tham gia 3 buổi lớp tập nhóm linh hoạt lịch trình',
      'Sử dụng đầy đủ trang thiết bị & phòng tắm',
    ],
    unitPrice: 159000,
    price: 159000,
    regularPrice: 750000,
    regularLabel: '3 x Vé tập nhóm – 1 vé',
    isTrial: true,
    isPostTrial: false,
    status: 'New',
    suggestedAddonIds: ['massage-neck-30', 'sports-massage-60', 'sports-massage-90', 'ice-bath', 'gym-1m'],
  },

  // Gói bán sau trial (6 gói)
  {
    id: 'group-1-ve',
    category: 'group',
    categoryLabel: 'Group Training',
    name: 'Vé tập nhóm – 1 vé',
    unitPrice: 250000,
    price: 250000,
    regularPrice: 250000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['massage-neck-30', 'sports-massage-60', 'sports-massage-90', 'ice-bath', 'gym-1m'],
  },
  {
    id: 'group-10-ve',
    category: 'group',
    categoryLabel: 'Group Training',
    name: 'Vé tập nhóm – 10 vé',
    unitPrice: 239000,
    price: 2390000,
    regularPrice: 2390000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['massage-neck-30', 'sports-massage-60', 'sports-massage-90', 'ice-bath', 'gym-1m'],
  },
  {
    id: 'group-30-ve',
    category: 'group',
    categoryLabel: 'Group Training',
    name: 'Vé tập nhóm – 30 vé',
    unitPrice: 229000,
    price: 6870000,
    regularPrice: 6870000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['massage-neck-30', 'sports-massage-60', 'sports-massage-90', 'ice-bath', 'gym-1m'],
  },
  {
    id: 'group-1m',
    category: 'group',
    categoryLabel: 'Group Training',
    name: 'Gói tập nhóm – 1 tháng',
    unitPrice: 3300000,
    price: 3300000,
    regularPrice: 3300000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['ice-bath', 'sports-massage-60'],
  },
  {
    id: 'group-3m',
    category: 'group',
    categoryLabel: 'Group Training',
    name: 'Gói tập nhóm – 3 tháng',
    unitPrice: 2250000,
    price: 6750000,
    regularPrice: 6750000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['ice-bath', 'sports-massage-60'],
  },
  {
    id: 'group-6m',
    category: 'group',
    categoryLabel: 'Group Training',
    name: 'Gói tập nhóm – 6 tháng',
    unitPrice: 1950000,
    price: 11700000,
    regularPrice: 11700000,
    isTrial: false,
    isPostTrial: true,
    suggestedAddonIds: ['ice-bath', 'sports-massage-60'],
  },
];

export function formatVND(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(amount) + 'đ';
}
