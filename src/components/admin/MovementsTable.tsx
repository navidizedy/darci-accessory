import Link from "next/link";
import { formatDateTime, toFa } from "@/lib/format";
import { MOVEMENT_TYPES } from "@/lib/stock";
import type { StockMovement } from "@/db/schema";

type Row = StockMovement & { userName: string | null; productName: string };

export function MovementsTable({ rows, hideProduct = false }: { rows: Row[]; hideProduct?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="admin-table w-full">
        <thead>
          <tr><th>تاریخ</th>{!hideProduct && <th>محصول</th>}<th>نوع</th><th>تغییر</th><th>موجودی پس از تغییر</th><th>مرجع / توضیح</th><th>ثبت‌کننده</th></tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.id}>
              <td className="whitespace-nowrap text-xs text-ash">{formatDateTime(m.createdAt)}</td>
              {!hideProduct && <td><Link href={`/admin/inventory/${m.productId}`} className="hover:underline">{m.productName}</Link></td>}
              <td className="text-sm">{MOVEMENT_TYPES[m.type]?.label ?? m.type}</td>
              <td dir="ltr" className={`text-right font-medium tabular-nums ${m.delta > 0 ? "text-emerald-700" : "text-red-600"}`}>{m.delta > 0 ? "+" : "−"}{toFa(Math.abs(m.delta))}</td>
              <td>{toFa(m.balance)}</td>
              <td className="text-xs text-ash">{[m.ref, m.note].filter(Boolean).join(" · ") || "—"}</td>
              <td className="text-xs text-ash">{m.userName ?? (m.type === "sale" ? "سیستم" : "—")}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={hideProduct ? 6 : 7} className="py-14 text-center text-ash">تغییری ثبت نشده است.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
