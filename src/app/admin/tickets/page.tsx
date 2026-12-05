import Link from "next/link";
import type { Metadata } from "next";
import { and, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { tickets, users } from "@/db/schema";
import { Card, ParamSelect, SearchInput } from "@/components/admin/AdminUI";
import { Pagination } from "@/components/Pagination";
import { DEPARTMENT_LABELS, DEPARTMENTS, PRIORITY_LABELS, TICKET_PRIORITY, TICKET_STATUS, formatDateTime, normalizeFa, toFa } from "@/lib/format";
import { escapeLike } from "@/lib/queries";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "تیکت‌ها" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const TONES: Record<string, string> = {
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  blue: "bg-sky-50 text-sky-800 ring-sky-200",
  "": "bg-neutral-100 text-neutral-600 ring-neutral-200",
};
const Pill = ({ tone, children }: { tone: string; children: React.ReactNode }) => (
  <span className={`inline-flex whitespace-nowrap px-2.5 py-1 text-xs ring-1 ring-inset ${TONES[tone] ?? TONES[""]}`}>{children}</span>
);

export default async function AdminTickets({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;
  const conds: (SQL | undefined)[] = [];
  const q = one(sp.q);
  if (q) {
    const t = `%${escapeLike(normalizeFa(q))}%`;
    conds.push(or(ilike(tickets.subject, t), ilike(users.name, t), ilike(users.phone, t)));
  }
  const st = one(sp.status);
  if (st && st in TICKET_STATUS) conds.push(eq(tickets.status, st));
  const dep = one(sp.dep);
  if (dep && dep in DEPARTMENTS) conds.push(eq(tickets.department, dep));
  const pr = one(sp.priority);
  if (pr && pr in PRIORITY_LABELS) conds.push(eq(tickets.priority, pr));
  const where = and(...conds);
  const pageSize = 12;
  const base = db.select({ total: count() }).from(tickets).innerJoin(users, eq(users.id, tickets.userId));
  const [{ total }] = await base.where(where);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Number(one(sp.page)) || 1), pageCount);
  const rows = await db
    .select({ t: tickets, name: users.name, phone: users.phone })
    .from(tickets)
    .innerJoin(users, eq(users.id, tickets.userId))
    .where(where)
    .orderBy(desc(tickets.updatedAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">تیکت‌ها</h1>
        <p className="mt-1 text-sm text-ash">{toFa(total)} تیکت</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput placeholder="موضوع، نام یا موبایل…" />
        <ParamSelect param="status" label="همه وضعیت‌ها" options={Object.entries(TICKET_STATUS).map(([value, [label]]) => ({ value, label }))} />
        <ParamSelect param="dep" label="همه بخش‌ها" options={Object.entries(DEPARTMENTS).map(([value, label]) => ({ value, label }))} />
        <ParamSelect param="priority" label="همه اولویت‌ها" options={Object.entries(TICKET_PRIORITY).map(([value, [label]]) => ({ value, label }))} />
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-bone text-xs text-ash">
              <tr>
                <th className="px-5 py-3 text-start font-normal">موضوع</th>
                <th className="px-5 py-3 text-start font-normal">کاربر</th>
                <th className="px-5 py-3 text-start font-normal">بخش</th>
                <th className="px-5 py-3 text-start font-normal">اولویت</th>
                <th className="px-5 py-3 text-start font-normal">وضعیت</th>
                <th className="px-5 py-3 text-start font-normal">آخرین بروزرسانی</th>
                <th className="px-5 py-3 text-start font-normal" />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ t, name, phone }) => {
                const [sl, stn] = TICKET_STATUS[t.status] ?? [t.status, ""];
                const [pl, ptn] = PRIORITY_LABELS[t.priority] ?? [t.priority, ""];
                return (
                  <tr key={t.id} className="border-b border-bone last:border-0 hover:bg-[#faf9f7]">
                    <td className="px-5 py-3"><Link href={`/admin/tickets/${t.id}`} className="font-medium hover:underline">{t.subject}</Link><span className="ms-2 text-xs text-mist">#{toFa(t.id)}</span></td>
                    <td className="px-5 py-3">{name}<span dir="ltr" className="block text-xs text-ash">{toFa(phone)}</span></td>
                    <td className="px-5 py-3 text-ash">{DEPARTMENT_LABELS[t.department] ?? t.department}</td>
                    <td className="px-5 py-3"><Pill tone={ptn}>{pl}</Pill></td>
                    <td className="px-5 py-3"><Pill tone={stn}>{sl}</Pill></td>
                    <td className="px-5 py-3 text-xs text-ash">{formatDateTime(t.updatedAt)}</td>
                    <td className="px-5 py-3"><Link href={`/admin/tickets/${t.id}`} className="btn btn-outline btn-sm !h-9 whitespace-nowrap">{t.status === "closed" ? "مشاهده" : "مشاهده و پاسخ"}</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="py-14 text-center text-ash">تیکتی وجود ندارد.</p>}
      </Card>
      <Pagination basePath="/admin/tickets" params={sp} page={page} pageCount={pageCount} variant="admin" />
    </div>
  );
}
