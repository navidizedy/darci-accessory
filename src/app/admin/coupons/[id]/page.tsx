import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { coupons } from "@/db/schema";
import { Card } from "@/components/admin/AdminUI";
import { CouponForm } from "@/components/admin/Forms";
import { parseId, toFa } from "@/lib/format";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "ویرایش کد تخفیف" };
export const dynamic = "force-dynamic";

export default async function EditCoupon({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const cid = parseId(id);
  if (!cid) notFound();
  const [coupon] = await db.select().from(coupons).where(eq(coupons.id, cid)).limit(1);
  if (!coupon) notFound();
  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/coupons" className="link-u text-xs text-ash">← بازگشت به کدهای تخفیف</Link>
        <h1 className="mt-2 text-2xl font-light">ویرایش کد <span dir="ltr" className="tracking-widest">{coupon.code}</span></h1>
        <p className="mt-1 text-sm text-ash">تاکنون {toFa(coupon.usedCount)} بار استفاده شده است.</p>
      </div>
      <Card><CouponForm key={coupon.id} coupon={coupon} /></Card>
    </div>
  );
}
