import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getClubLevels, getClubShowTop, getTopCustomers, getUserSpending, levelFor, nextLevel, shortName } from "@/lib/club";
import { formatNumber, toFa } from "@/lib/format";

export const metadata: Metadata = { title: "کلاب مشتریان" };

const Medal = ({ color, size = 28, star = true }: { color: string; size?: number; star?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="9" r="5.5" />
    <path d="m8.6 13.6-1.4 7.2 4.8-2.6 4.8 2.6-1.4-7.2" />
    {star && <path d="m12 6.6.8 1.7 1.8.2-1.3 1.2.4 1.8-1.7-.9-1.7.9.4-1.8-1.3-1.2 1.8-.2.8-1.7Z" fill={color} strokeWidth="0.6" />}
  </svg>
);
const money = (n: number) => `${toFa(formatNumber(n))} تومان`;

export default async function ClubPage() {
  const user = await requireUser("/panel/club");
  const [levels, sp, showTop] = await Promise.all([getClubLevels(), getUserSpending(user.id), getClubShowTop()]);
  const top = showTop ? await getTopCustomers(30) : [];
  const cur = levelFor(levels, sp.spent);
  const next = nextLevel(levels, sp.spent);
  const prevMin = cur?.minSpent ?? 0;
  const pct = next ? Math.max(0, Math.min(100, ((sp.spent - prevMin) / (next.minSpent - prevMin)) * 100)) : 100;
  const desc = [...levels].reverse();

  return (
    <>
      <section className="v-box v-pbox v-club">
        <div className="top">
          <span className="mi"><Medal color={cur?.color ?? "#b9b9b9"} size={46} star={!!cur} /></span>
          <div>
            <small>کلاب مشتریان</small>
            <h1>{cur ? `لیگ ${cur.name}` : "هنوز وارد لیگی نشده‌اید"}</h1>
            <p>
              {cur
                ? `شما در لیگ ${cur.name} هستید و روی همهٔ سفارش‌هایتان ${toFa(cur.percent)}٪ تخفیف خودکار می‌گیرید.`
                : "با خرید از ما وارد لیگ می‌شوید و از آن به بعد روی همهٔ سفارش‌هایتان تخفیف خودکار می‌گیرید."}
            </p>
          </div>
        </div>
        <div className="tiles">
          <div><small>مجموع خرید</small><b>{money(sp.spent)}</b></div>
          <div><small>تعداد خرید</small><b>{toFa(sp.count)}</b></div>
          <div><small>تخفیف گرفته‌شده</small><b>{money(sp.saved)}</b></div>
        </div>
        {next ? (
          <>
            <div className="prog-t"><span>تا لیگ {next.name} ({toFa(next.percent)}٪ تخفیف)</span><b>{money(next.minSpent - sp.spent)} مانده</b></div>
            <div className="prog" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>
          </>
        ) : levels.length > 0 ? (
          <p className="max">شما به بالاترین لیگ رسیده‌اید. 🎉</p>
        ) : null}
      </section>

      {levels.length > 0 && (
        <section className="v-box v-pbox">
          <h2 className="v-ptitle" style={{ fontSize: 17 }}>لیگ‌ها</h2>
          <div className="v-lvls">
            {desc.map((l) => (
              <div key={l.id} className={`lv ${cur?.id === l.id ? "me" : ""}`}>
                <Medal color={l.color} />
                <b>{l.name}</b>
                <span className="pc" style={{ color: l.color }}>{toFa(l.percent)}٪ تخفیف</span>
                <small>از {toFa(formatNumber(l.minSpent))} تومان خرید</small>
              </div>
            ))}
          </div>
        </section>
      )}

      {showTop && (
        <section className="v-box v-pbox">
          <h2 className="v-ptitle" style={{ fontSize: 17, marginBottom: 4 }}>۳۰ مشتری برتر</h2>
          <p className="hint" style={{ margin: "0 0 12px" }}>برای حفظ حریم خصوصی، نام مشتری‌ها به‌صورت کوتاه‌شده نمایش داده می‌شود.</p>
          {top.length === 0 ? (
            <p className="v-empty" style={{ padding: 20 }}>هنوز خریدی ثبت نشده است.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="v-tbl v-toptbl">
                <thead><tr><th>رتبه</th><th>مشتری</th><th>لیگ</th><th>تعداد خرید</th></tr></thead>
                <tbody>
                  {top.map((t, i) => {
                    const lv = levelFor(levels, t.spent);
                    return (
                      <tr key={t.userId ?? i} className={t.userId === user.id ? "me" : ""}>
                        <td><span className={`rk r${i + 1 <= 3 ? i + 1 : 0}`}>{toFa(i + 1)}</span></td>
                        <td><span className="nm"><Medal color={lv?.color ?? "#b9b9b9"} size={18} star={false} />{shortName(t.name)}</span></td>
                        <td>{lv ? <span className="lb" style={{ color: lv.color, borderColor: `${lv.color}55`, background: `${lv.color}14` }}>{lv.name}</span> : "—"}</td>
                        <td>{toFa(t.n)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}
