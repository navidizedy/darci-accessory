import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/queries";
import { IconTelegram } from "@/components/Icons";

export const metadata: Metadata = { title: "پیگیری سفارش" };

export default async function TrackPage() {
  await requireUser("/panel/track");
  const s = await getSettings();
  const handle = s.telegram.replace(/^@/, "");
  const steps = [
    "وارد کانال تلگرام ما شوید و آن را دنبال کنید.",
    "وضعیت آماده‌سازی و ارسال سفارش‌ها در کانال اعلام می‌شود.",
    "اگر سؤالی داشتید، شمارهٔ سفارش را همراه پیامتان بفرستید.",
  ];
  return (
    <>
      <div className="v-tgcard">
        <div className="hd">
          <span className="ic"><IconTelegram width={26} height={26} /></span>
          <div>
            <h1>پیگیری سفارش از کانال تلگرام</h1>
            <p>وضعیت آماده‌سازی و ارسال سفارش‌ها را در کانال تلگرام ما اعلام می‌کنیم. برای دانستن اینکه سفارشتان کجاست، کانال را دنبال کنید.</p>
          </div>
        </div>
        <ol>
          {steps.map((t, i) => <li key={i}><i>{(i + 1).toLocaleString("fa-IR")}</i><span>{t}</span></li>)}
        </ol>
        <div className="act">
          {handle ? (
            <>
              <a className="v-btn tg" href={`https://t.me/${handle}`} target="_blank" rel="noopener noreferrer"><IconTelegram width={18} height={18} />ورود به کانال تلگرام</a>
              <span dir="ltr" className="h">@{handle}</span>
            </>
          ) : (
            <span className="h">آدرس کانال هنوز ثبت نشده است؛ برای پیگیری سفارش تیکت ثبت کنید.</span>
          )}
        </div>
      </div>
      <div className="v-box v-pbox v-prow">
        <p>فهرست سفارش‌ها، فاکتورها و جزئیات هر سفارش در «سفارش‌های من» است.</p>
        <Link href="/panel/orders" className="v-btn ghost sm">سفارش‌های من</Link>
      </div>
    </>
  );
}
