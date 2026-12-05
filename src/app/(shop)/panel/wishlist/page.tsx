import Link from "next/link";
import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { products, wishlists } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ProductCard } from "@/components/ProductCard";
import { ConfirmButton } from "@/components/ConfirmButton";
import { removeWishlist } from "@/app/actions/panel";

export const metadata: Metadata = { title: "علاقه‌مندی‌ها" };

export default async function WishlistPage() {
  const user = await requireUser("/panel/wishlist");
  const rows = await db
    .select({ p: products })
    .from(wishlists)
    .innerJoin(products, eq(products.id, wishlists.productId))
    .where(eq(wishlists.userId, user.id))
    .orderBy(desc(wishlists.createdAt));
  return (
    <div className="v-box v-pbox">
      <h1 className="v-ptitle">علاقه‌مندی‌ها</h1>
      {rows.length === 0 ? (
        <div className="v-pempty">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" /></svg>
          <h3>لیست علاقه‌مندی‌ها خالی است</h3>
          <p>محصولاتی که دوست دارید را با دکمهٔ قلب ذخیره کنید تا بعداً راحت پیدایشان کنید.</p>
          <Link href="/shop" className="v-btn">گشت‌وگذار در فروشگاه</Link>
        </div>
      ) : (
        <div className="v-wgrid">
          {rows.map(({ p }) => (
            <div key={p.id} className="v-witem">
              <ProductCard p={p} />
              <form action={removeWishlist}>
                <input type="hidden" name="productId" value={p.id} />
                <ConfirmButton tone="danger" confirmLabel="بله، حذف شود" message={`«${p.name}» از علاقه‌مندی‌های شما حذف می‌شود.`} className="v-wrm">حذف از علاقه‌مندی‌ها</ConfirmButton>
              </form>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
