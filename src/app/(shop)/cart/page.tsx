import type { Metadata } from "next";
import { CartView } from "@/components/CheckoutClient";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = { title: "سبد خرید" };

export default async function CartPage() {
  const user = await getSessionUser();
  return (
    <div className="v-wrap vc-page">
      <CartView loggedIn={!!user} />
    </div>
  );
}
