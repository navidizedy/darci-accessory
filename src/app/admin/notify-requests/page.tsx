import { redirect } from "next/navigation";

// درخواست‌های «خبرم کن» اکنون بخشی از «مدیریت پیامک‌ها» است
export default function NotifyRequestsRedirect() {
  redirect("/admin/sms?tab=stock");
}
