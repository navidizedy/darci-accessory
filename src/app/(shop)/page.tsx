import Link from "next/link";
import type { Metadata } from "next";
import { AnimBlock } from "@/components/AnimBlock";
import { CarouselSection } from "@/components/Carousel";
import { HeroSlider } from "@/components/HeroSlider";
import { ProductCard } from "@/components/ProductCard";
import { Stories } from "@/components/Stories";
import { ArticleCard } from "@/components/ArticleCard";
import { IconBag, IconChevron } from "@/components/Icons";
import { getBanners, getCategories, getHomeData, getSettings, getStories } from "@/lib/queries";

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  return { title: `${s.shopName} | ${s.tagline}`, description: s.footerText };
}

function Head({ eyebrow, title, href, more = "دیدن همه" }: { eyebrow?: string; title: string; href?: string; more?: string }) {
  return (
    <div className="v-head">
      <div>{eyebrow && <span className="v-eyebrow">{eyebrow}</span>}<h2>{title}</h2></div>
      {href && <Link href={href} className="v-more">{more}</Link>}
    </div>
  );
}

export default async function HomePage() {
  const [settings, cats, stories, hero, world, promo, home] = await Promise.all([
    getSettings(), getCategories(), getStories(), getBanners("hero"), getBanners("world"), getBanners("promo"), getHomeData(),
  ]);
  const { discounted, newest, bestsellers, sections } = home;
  const arts = home.articles;
  const hasProducts = newest.length > 0;
  const empty = !hasProducts && !cats.length && !hero.length && !stories.length && !arts.length;
  return (
    <>
      {empty && (
        <section className="v-wrap v-section v-homeempty-sec">
          <div className="v-homeempty">
            <span className="ic"><IconBag width={30} height={30} /></span>
            <h2>فروشگاه در حال آماده‌سازی است</h2>
            <p>هنوز محصولی ثبت نشده است. به‌زودی با مجموعه‌ای از محصولات برمی‌گردیم.</p>
            <div className="act"><Link href="/contact" className="v-btn">تماس با ما</Link></div>
          </div>
        </section>
      )}
      {stories.length > 0 ? <Stories groups={stories} /> : <div className="v-home-gap" />}
      {hero.length > 0 && (
        <section className="v-wrap v-section" style={{ paddingTop: 6 }}>
          <HeroSlider slides={hero.map((b) => ({ id: b.id, image: b.image, mobileImage: b.mobileImage, alt: b.alt, link: b.link }))} />
        </section>
      )}

      {cats.length > 0 && (
        <section className="v-wrap v-section">
          <Head eyebrow="خرید بر اساس" title="خرید بر اساس دسته‌بندی" />
          <div className="v-cats">
            {cats.slice(0, 8).map((c) => (
              <Link key={c.id} href={`/shop/${encodeURIComponent(c.slug)}`} className="v-cat">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.image} alt={c.name} loading="lazy" />
                <span className="ov" />
                <span className="tx"><b>{c.name}</b><small>مشاهده دسته‌بندی</small></span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {discounted.length > 0 ? (
        <CarouselSection id="deals" title="تخفیف خورده ها" href="/shop/تخفیف-خورده-ها" more="مشاهده همه" className="v-deals">
          {discounted.map((p) => <div key={p.id}><ProductCard p={p} variant="deal" /></div>)}
          <div>
            <Link href="/shop/تخفیف-خورده-ها" className="v-pc v-seeall">
              <span className="v-ibtn"><IconChevron width={18} height={18} style={{ transform: "rotate(90deg)" }} /></span>
              <b>مشاهده همه</b>
            </Link>
          </div>
        </CarouselSection>
      ) : hasProducts && (
        <section className="v-wrap v-section" id="deals" aria-label="تخفیف خورده ها">
          <Head title="تخفیف خورده ها" />
          <div className="v-rowempty">
            <p>هنوز محصولی تخفیف نخورده است. به‌محض شروع تخفیف‌ها، اینجا نمایش داده می‌شوند.</p>
            <Link href="/shop" className="v-btn ghost sm">مشاهده فروشگاه</Link>
          </div>
        </section>
      )}

      {world.length > 0 && (
        <section className="v-wrap v-section">
          <AnimBlock title={`دنیای ${settings.shopName}`} images={world.map((b) => ({ src: b.image, alt: b.alt || settings.shopName }))} />
        </section>
      )}

      {newest.length > 0 && (
        <CarouselSection eyebrow="فروشگاه" title="جدیدترین محصولات" href="/shop">
          {newest.map((p) => <div key={p.id}><ProductCard p={p} /></div>)}
        </CarouselSection>
      )}

      {bestsellers.length > 0 && (
        <CarouselSection eyebrow="فروشگاه" title="پرفروش‌ترین محصولات" href="/shop?sort=bestselling">
          {bestsellers.map((p) => <div key={p.id}><ProductCard p={p} /></div>)}
        </CarouselSection>
      )}

      {promo.length > 0 && (
        <section className="v-wrap v-section">
          <AnimBlock images={promo.map((b) => ({ src: b.image, alt: b.alt }))} />
        </section>
      )}

      {sections.map((sec) => (
        <CarouselSection key={sec.id} eyebrow="فروشگاه" title={sec.title} href={`/shop/${encodeURIComponent(sec.slug)}`}>
          {sec.items.map((p) => <div key={p.id}><ProductCard p={p} /></div>)}
        </CarouselSection>
      ))}

      {arts.length > 0 && (
        <CarouselSection eyebrow="خواندنی" title={`از مجله ${settings.shopName}`} href="/articles" more="همه مقاله‌ها" className="v-tracks">
          {arts.map((a) => <div key={a.id}><ArticleCard a={a} /></div>)}
        </CarouselSection>
      )}
    </>
  );
}
