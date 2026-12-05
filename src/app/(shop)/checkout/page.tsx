import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { addresses } from "@/db/schema";
import { CheckoutView } from "@/components/CheckoutClient";
import { requireUser } from "@/lib/auth";
import { getUserClub } from "@/lib/club";

export const metadata: Metadata = { title: "تکمیل سفارش", robots: { index: false } };

export default async function CheckoutPage() {
  const user = await requireUser("/checkout");
  const club = await getUserClub(user.id);
  const list = await db.select().from(addresses).where(eq(addresses.userId, user.id)).orderBy(desc(addresses.isDefault), desc(addresses.id));
  return (
    <div className="v-wrap vc-page">
      <CheckoutView user={{ name: user.name, phone: user.phone }} addresses={list} club={club.level ? { name: club.level.name, percent: club.percent } : undefined} />
    </div>
  );
}
