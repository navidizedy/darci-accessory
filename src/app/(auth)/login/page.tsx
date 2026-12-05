import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginClient } from "@/components/LoginClient";
import { getSessionUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";

export const metadata: Metadata = { title: "ورود به حساب کاربری", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; mode?: string }> }) {
  const { next = "", mode } = await searchParams;
  const user = await getSessionUser();
  const safe = next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "";
  if (user) {
    if (safe.startsWith("/admin") && !isStaff(user.role)) redirect("/panel");
    redirect(isStaff(user.role) ? "/admin" : safe || "/panel");
  }
  return (
    <div className="v-auth">
      <LoginClient next={safe} initialMode={mode === "password" ? "password" : "otp"} />
    </div>
  );
}
