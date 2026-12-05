import type { ShopSettings } from "@/lib/queries";

export type SettingKind = "text" | "phone" | "email" | "handle" | "color" | "url" | "int" | "image";

export type SettingField = {
  key: keyof ShopSettings;
  label: string;
  kind: SettingKind;
  max: number;
  min?: number;
  wide?: boolean;
  ltr?: boolean;
  area?: boolean;
  required?: boolean;
  fallback?: string; // مقدار پیش‌فرض فیلدهای رنگ
};

/** فیلدهای فرم «تنظیمات فروشگاه» */
export const SETTINGS_FIELDS: SettingField[] = [
  { key: "shopName", label: "نام فروشگاه (فارسی)", kind: "text", max: 60, min: 2, required: true },
  { key: "shopNameEn", label: "نام فروشگاه (انگلیسی)", kind: "text", max: 60, min: 2, ltr: true, required: true },
  { key: "tagline", label: "شعار فروشگاه", kind: "text", max: 120, wide: true },
  { key: "logoUrl", label: "لوگوی فروشگاه (خالی = نمایش نام فروشگاه)", kind: "image", max: 500, wide: true },
  { key: "announcement", label: "متن نوار اعلان بالای سایت (خالی = مخفی)", kind: "text", max: 160, wide: true },
  { key: "announcementLink", label: "لینک نوار اعلان", kind: "url", max: 300, ltr: true, wide: true },
  { key: "announcementBg", label: "رنگ پس‌زمینه‌ی نوار اعلان", kind: "color", max: 7, ltr: true, fallback: "#111111" },
  { key: "announcementColor", label: "رنگ متن نوار اعلان", kind: "color", max: 7, ltr: true, fallback: "#ffffff" },
  { key: "footerText", label: "متن معرفی در فوتر", kind: "text", max: 300, wide: true, area: true },
  { key: "phone", label: "تلفن تماس", kind: "phone", max: 30 },
  { key: "email", label: "ایمیل", kind: "email", max: 120, ltr: true },
  { key: "address", label: "نشانی", kind: "text", max: 200, wide: true },
  { key: "workHours", label: "ساعت پاسخگویی", kind: "text", max: 120, wide: true },
  { key: "instagram", label: "آیدی اینستاگرام", kind: "handle", max: 40, ltr: true },
  { key: "telegram", label: "آیدی تلگرام", kind: "handle", max: 40, ltr: true },
  { key: "aboutText", label: "متن صفحه درباره ما", kind: "text", max: 5000, wide: true, area: true },
  { key: "termsText", label: "متن قوانین و مقررات", kind: "text", max: 8000, wide: true, area: true },
  { key: "privacyText", label: "متن حریم خصوصی", kind: "text", max: 8000, wide: true, area: true },
];
