import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { PanelNav } from "@/components/PanelParts";
import { requireUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";

export const metadata = { robots: { index: false } };

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const user = await requireUser("/panel");
  // مدیر به‌جای پنل کاربری مستقیم به پنل مدیریت می‌رود
  if (isStaff(user.role)) redirect("/admin");
  return (
    <div className="v-wrap v-panel">
      <PanelNav name={user.name === "کاربر" ? "کاربر عزیز" : user.name} phone={user.phone} avatar={user.avatar} />
      <div style={{ minWidth: 0, display: "grid", gap: 16 }}>{children}</div>
    </div>
  );
}
