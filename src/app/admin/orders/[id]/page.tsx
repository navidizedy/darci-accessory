import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders } from "@/db/schema";
import { Card } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { OrderDetail } from "@/components/OrderDetail";
import { PrintButton } from "@/components/admin/PrintButton";
import { OrderManageForm } from "@/components/admin/Forms";
import { deleteOrder } from "@/app/actions/admin";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "جزئیات سفارش" };

export default async function AdminOrder({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const oid = Number(id);
  if (!Number.isInteger(oid)) notFound();
  const [order] = await db.select().from(orders).where(eq(orders.id, oid)).limit(1);
  if (!order) notFound();
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, oid));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <Link href="/admin/orders" className="link-u text-xs text-ash">← بازگشت به سفارش‌ها</Link>
          <h1 className="mt-2 text-2xl font-light">سفارش {order.code}</h1>
        </div>
        <PrintButton />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card className="p-6 md:p-8"><OrderDetail order={order} items={items} /></Card>
        <div className="space-y-6 print:hidden">
          <Card title="مدیریت سفارش">
            <OrderManageForm key={order.id} order={order} />
          </Card>
          {order.note && <Card title="توضیحات مشتری"><p className="p-5 text-sm leading-7 text-ash">{order.note}</p></Card>}
          {order.paymentStatus !== "paid" && (
            <form action={deleteOrder}>
              <input type="hidden" name="id" value={order.id} />
              <ConfirmButton tone="danger" confirmLabel="بله، حذف شود" message="این سفارش برای همیشه حذف شود؟" className="text-sm text-red-600 hover:underline">حذف سفارش</ConfirmButton>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
