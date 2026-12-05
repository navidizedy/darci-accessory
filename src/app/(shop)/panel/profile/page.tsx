import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ProfileForm } from "@/components/PanelParts";

export const metadata: Metadata = { title: "پروفایل من" };

export default async function ProfilePage() {
  const user = await requireUser("/panel/profile");
  const [u] = await db.select({ h: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
  return (
    <ProfileForm
      user={{
        name: user.name, email: user.email, username: user.username, phone: user.phone, hasPassword: !!u?.h,
        nationalCode: user.nationalCode, birthDate: user.birthDate, avatar: user.avatar, smsOptOut: user.smsOptOut,
      }}
    />
  );
}
