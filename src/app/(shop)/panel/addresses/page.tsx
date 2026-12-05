import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { addresses } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { AddressForm } from "@/components/PanelParts";
import { ConfirmButton } from "@/components/ConfirmButton";
import { deleteAddress } from "@/app/actions/panel";

export const metadata: Metadata = { title: "آدرس‌های من" };

export default async function AddressesPage() {
  const user = await requireUser("/panel/addresses");
  const list = await db.select().from(addresses).where(eq(addresses.userId, user.id)).orderBy(desc(addresses.isDefault), desc(addresses.id));
  return (
    <>
      <div className="v-box v-pbox">
        <h1 className="v-ptitle">آدرس‌های من</h1>
        {list.length === 0 ? (
          <p className="hint" style={{ margin: 0, fontSize: 14 }}>هنوز آدرسی ثبت نکرده‌اید.</p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {list.map((a) => (
              <details key={a.id} className="v-addr">
                <summary>
                  <span><b>{a.title || a.receiver}</b> {a.isDefault && <span className="v-pill green">پیش‌فرض</span>}<br /><small>{a.province}، {a.city}، {a.address}</small></span>
                  <em>ویرایش</em>
                </summary>
                <div style={{ marginTop: 14 }}>
                  <AddressForm address={a} />
                  <form action={deleteAddress}><input type="hidden" name="id" value={a.id} /><ConfirmButton tone="danger" confirmLabel="بله، حذف شود" message="این آدرس برای همیشه حذف می‌شود." className="v-rm">حذف این آدرس</ConfirmButton></form>
                </div>
              </details>
            ))}
          </div>
        )}
      </div>
      <div className="v-box v-pbox">
        <h2 className="v-ptitle" style={{ fontSize: 17 }}>افزودن آدرس جدید</h2>
        <AddressForm />
      </div>
    </>
  );
}
