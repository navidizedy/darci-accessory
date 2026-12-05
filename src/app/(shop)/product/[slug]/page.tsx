import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { products, stockNotifications, wishlists } from "@/db/schema";
import { getProductBySlug, getRelated, getReviews } from "@/lib/queries";
import { getSessionUser } from "@/lib/auth";
import { ProductTop } from "@/components/ProductTop";
import { ProductTabs } from "@/components/ProductTabs";
import { ReviewForm } from "@/components/ReviewForm";
import { ProductCard } from "@/components/ProductCard";
import { Carousel } from "@/components/Carousel";
import { Prose } from "@/components/Prose";
import { IconHome } from "@/components/Icons";
import { decodeParam, formatDate, isAvailable, toFa } from "@/lib/format";
import { lowestPricing, priceRange } from "@/lib/variants";
import { hasOrderedProduct } from "@/lib/orders";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProductBySlug(decodeParam(slug));
  if (!p) return { title: "محصول پیدا نشد" };
  return { title: `خرید و قیمت ${p.name}`, description: (p.shortDescription || p.description).replace(/\s+/g, " ").slice(0, 150), openGraph: { images: p.images.slice(0, 1) } };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = await getProductBySlug(decodeParam(slug));
  if (!product) notFound();
  await db.update(products).set({ viewCount: sql`${products.viewCount} + 1` }).where(eq(products.id, product.id));
  const [related, reviews, user] = await Promise.all([getRelated(product, 10), getReviews(product.id), getSessionUser()]);

  const wished = user
    ? (await db.select({ id: wishlists.id }).from(wishlists).where(and(eq(wishlists.userId, user.id), eq(wishlists.productId, product.id))).limit(1)).length > 0
    : false;

  // آیا کاربر واردشده برای این (ناموجود) محصول قبلاً «خبرم کن» ثبت کرده؟
  const notifyRequested =
    user && !isAvailable(product)
      ? (await db.select({ id: stockNotifications.id }).from(stockNotifications).where(and(eq(stockNotifications.productId, product.id), eq(stockNotifications.phone, user.phone), isNull(stockNotifications.notifiedAt))).limit(1)).length > 0
      : false;
  // فقط کسی که این محصول را سفارش داده می‌تواند دیدگاه بگذارد
  const reviewState: "guest" | "not_ordered" | "ok" = !user ? "guest" : (await hasOrderedProduct(db, user.id, product.id)) ? "ok" : "not_ordered";

  const desc = <Prose text={product.description || "توضیحاتی برای این محصول ثبت نشده است."} />;
  // پرسش‌های متداول فقط وقتی مدیر برای محصول ثبت کرده باشد
  const faq =
    product.faq.length > 0 ? (
      <div className="v-faq">
        {product.faq.map((f, i) => (
          <details key={i} open={i === 0}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </div>
    ) : null;
  const rev = (
    <div style={{ display: "grid", gap: 18, gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", alignItems: "start" }}>
      <div>
        {reviews.rows.length === 0 && <p className="v-empty" style={{ padding: 20 }}>هنوز دیدگاهی ثبت نشده است. اولین نفر باشید.</p>}
        {reviews.rows.map((r) => (
          <div key={r.id} className="v-rev">
            <div style={{ display: "flex", justifyContent: "space-between" }}><b>{r.name}</b><span className="v-stars">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span></div>
            <p style={{ margin: "6px 0" }}>{r.comment}</p>
            <small style={{ color: "var(--c-muted)" }}>{formatDate(r.createdAt)}</small>
          </div>
        ))}
      </div>
      <ReviewForm productId={product.id} access={reviewState} loginHref={`/login?next=${encodeURIComponent(`/product/${product.slug}`)}`} defaultName={user?.name && user.name !== "کاربر" ? user.name : ""} />
    </div>
  );

  const low = lowestPricing(product);
  const range = priceRange(product);
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Product", name: product.name, image: product.images, sku: product.sku || undefined,
    offers: { "@type": "Offer", priceCurrency: "IRR", price: low.eff * 10, availability: isAvailable(product) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" },
  };
  const faqLd = product.faq.length > 0
    ? { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: product.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }
    : null;
  return (
    <div className="v-wrap">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      {faqLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd).replace(/</g, "\\u003c") }} />}
      <nav className="v-bc" aria-label="مسیر صفحه">
        <ol>
          <li><Link href="/"><IconHome width={15} height={15} />خانه</Link></li>
          <li><Link href="/shop">فروشگاه</Link></li>
          {product.categoryName && <li><Link href={`/shop/${encodeURIComponent(product.categorySlug ?? "")}`}>{product.categoryName}</Link></li>}
          <li aria-current="page"><span title={product.name}>{product.name}</span></li>
        </ol>
      </nav>
      <ProductTop
        p={{
          id: product.id, slug: product.slug, name: product.name, images: product.images,
          shortLines: product.shortDescription.split("\n").map((x) => x.trim()).filter(Boolean),
          designs: product.designs, colors: product.colors, sizes: product.sizes,
          price: product.price, salePrice: product.salePrice, designPrices: product.designPrices, soldOut: product.soldOutOptions, range,
          stock: product.stock, available: isAvailable(product),
          wished, loggedIn: !!user, defaultPhone: user?.phone ?? "", notifyRequested,
        }}
      />
      <div style={{ height: 16 }} />
      <ProductTabs desc={desc} faq={faq} reviews={rev} count={toFa(reviews.total)} />
      {related.length > 0 && (
        <section className="v-section" style={{ marginTop: 20 }}>
          <div className="v-head"><div><span className="v-eyebrow">شاید بپسندید</span><h2>محصولات مشابه</h2></div></div>
          <Carousel>{related.map((p) => <div key={p.id}><ProductCard p={p} /></div>)}</Carousel>
        </section>
      )}
    </div>
  );
}
