import Link from "next/link";
import type { Metadata } from "next";
import { and, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { products, reviews } from "@/db/schema";
import { Card, ParamSelect, SearchInput } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Pagination } from "@/components/Pagination";
import { Stars } from "@/components/Stars";
import { deleteReview, setReviewApproval } from "@/app/actions/admin";
import { escapeLike } from "@/lib/queries";
import { formatDate, normalizeFa, toFa } from "@/lib/format";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "دیدگاه‌ها" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function AdminReviews({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;
  const conds: (SQL | undefined)[] = [];
  const q = one(sp.q);
  if (q) {
    const t = `%${escapeLike(normalizeFa(q))}%`;
    conds.push(or(ilike(reviews.name, t), ilike(reviews.comment, t), ilike(products.name, t)));
  }
  const st = one(sp.status);
  if (st === "approved") conds.push(eq(reviews.approved, true));
  if (st === "pending") conds.push(eq(reviews.approved, false));
  const where = and(...conds);
  const pageSize = 10;
  const [{ total }] = await db.select({ total: count() }).from(reviews).innerJoin(products, eq(products.id, reviews.productId)).where(where);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(one(sp.page)) || 1), pageCount);
  const rows = await db
    .select({ r: reviews, pname: products.name, pslug: products.slug })
    .from(reviews)
    .innerJoin(products, eq(products.id, reviews.productId))
    .where(where)
    .orderBy(desc(reviews.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">دیدگاه‌ها</h1>
        <p className="mt-1 text-sm text-ash">{toFa(total)} دیدگاه</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput placeholder="نام، متن یا محصول…" />
        <ParamSelect param="status" label="همه" options={[{ value: "pending", label: "در انتظار تأیید" }, { value: "approved", label: "تأیید شده" }]} />
      </div>
      <div className="space-y-3">
        {rows.map(({ r, pname, pslug }) => (
          <Card key={r.id}>
            <div className="flex flex-wrap items-start justify-between gap-4 p-5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-medium">{r.name}</span>
                  <Stars value={r.rating} size={13} />
                  <span className="text-xs text-mist">{formatDate(r.createdAt)}</span>
                  <span className={`px-2 py-0.5 text-xs ${r.approved ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>{r.approved ? "تأیید شده" : "در انتظار"}</span>
                </div>
                <p className="mt-3 text-sm leading-7 text-ash">{r.comment}</p>
                <Link href={`/product/${pslug}`} target="_blank" className="link-u mt-3 text-xs">{pname}</Link>
              </div>
              <div className="flex gap-2">
                <form action={setReviewApproval}>
                  <input type="hidden" name="id" value={r.id} /><input type="hidden" name="approve" value={r.approved ? "0" : "1"} />
                  <button className="btn btn-outline btn-sm !h-9">{r.approved ? "لغو تأیید" : "تأیید"}</button>
                </form>
                <form action={deleteReview}>
                  <input type="hidden" name="id" value={r.id} />
                  <ConfirmButton tone="danger" confirmLabel="بله، حذف شود" message="این دیدگاه حذف شود؟" className="btn btn-outline btn-sm !h-9 !text-red-600">حذف</ConfirmButton>
                </form>
              </div>
            </div>
          </Card>
        ))}
        {rows.length === 0 && <p className="py-14 text-center text-ash">دیدگاهی پیدا نشد.</p>}
      </div>
      <Pagination basePath="/admin/reviews" params={sp} page={page} pageCount={pageCount} variant="admin" />
    </div>
  );
}
