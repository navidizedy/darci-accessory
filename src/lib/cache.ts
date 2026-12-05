import { revalidatePath, updateTag } from "next/cache";

/** برچسب کش داده‌های عمومی فروشگاه (تنظیمات، دسته‌ها، بنرها، صفحه‌ی اصلی …) */
export const SHOP_TAG = "shop";
/** حداکثر عمر کش به ثانیه؛ تغییرات مدیر و ثبت سفارش کش را فوراً باطل می‌کنند */
export const SHOP_TTL = 60;

/** فقط داخل Server Action صدا زده شود: کش عمومی را فوراً باطل می‌کند */
export function refreshShop() {
  updateTag(SHOP_TAG);
  revalidatePath("/", "layout");
}
