/** عنوان فارسی رویدادهای Audit Log */
const FN: Record<string, string> = {
  saveProduct: "ذخیره‌ی محصول",
  deleteProduct: "حذف محصول",
  toggleProduct: "فعال/غیرفعال‌کردن محصول",
  quickStock: "ویرایش سریع موجودی",
  saveCategory: "ذخیره‌ی دسته‌بندی",
  deleteCategory: "حذف دسته‌بندی",
  saveMaterial: "ذخیره‌ی جنس",
  deleteMaterial: "حذف جنس",
  updateOrder: "به‌روزرسانی سفارش",
  recordRefund: "ثبت بازپرداخت",
  deleteOrder: "حذف سفارش",
  setReviewApproval: "تأیید/رد دیدگاه",
  deleteReview: "حذف دیدگاه",
  saveCoupon: "ذخیره‌ی کد تخفیف",
  toggleCoupon: "فعال/غیرفعال‌کردن کد تخفیف",
  deleteCoupon: "حذف کد تخفیف",
  saveSettings: "ذخیره‌ی تنظیمات",
  saveBanner: "ذخیره‌ی بنر",
  deleteBanner: "حذف بنر",
  saveStory: "ذخیره‌ی استوری",
  deleteStory: "حذف استوری",
  saveArticle: "ذخیره‌ی مقاله",
  deleteArticle: "حذف مقاله",
  saveClubLevel: "ذخیره‌ی لیگ کلاب",
  deleteClubLevel: "حذف لیگ کلاب",
  saveClubTop: "تنظیمات برترین‌های کلاب",
  adjustStock: "اصلاح موجودی انبار",
  adminReplyTicket: "پاسخ به تیکت",
  adminSetTicketStatus: "تغییر وضعیت تیکت",
  adminDeleteTicket: "حذف تیکت",
  toggleNotifyRequest: "وضعیت درخواست «خبرم کن»",
  notifyAllForProduct: "اطلاع‌رسانی «خبرم کن» محصول",
  deleteNotifyRequest: "حذف درخواست «خبرم کن»",
  exportReport: "دریافت خروجی گزارش",
};

const FIXED: Record<string, string> = {
  "staff.create": "ساخت مدیر جدید",
  "staff.promote": "ارتقای کاربر به مدیر",
  "staff.revoke": "لغو دسترسی مدیر",
  "staff.block": "مسدودکردن مدیر",
  "staff.unblock": "فعال‌کردن مدیر",
  "user.block": "مسدودکردن مشتری",
  "user.unblock": "رفع مسدودی مشتری",
  "auth.login": "ورود به حساب",
  "security.denied": "تلاش ردشده‌ی دسترسی غیرمجاز",
  "owner.bootstrap": "ساخت اولیه‌ی مالک سیستم",
};

export function auditLabel(action: string): string {
  if (FIXED[action]) return FIXED[action];
  if (action.startsWith("admin.")) return FN[action.slice(6)] ?? action.slice(6);
  return action;
}

/** رویدادهای مدیریتیِ حساس (برای نمایش پررنگ و فیلتر) */
export const isSensitiveAction = (a: string) =>
  a.startsWith("staff.") || a.startsWith("user.") || a.startsWith("security.") || a.startsWith("owner.");
