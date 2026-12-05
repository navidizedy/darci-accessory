import { NextResponse } from "next/server";
import { listProducts } from "@/lib/queries";
import { effectivePrice } from "@/lib/format";
import { cleanLine } from "@/lib/validation";
import { clientIp, rateLimit } from "@/lib/auth";

export async function GET(req: Request) {
  const q = cleanLine(new URL(req.url).searchParams.get("q"), 60);
  if (q.length < 2) return NextResponse.json([]);
  if (!(await rateLimit(`search:${await clientIp()}`, 60, 60 * 1000))) return NextResponse.json([], { status: 429 });
  const { items } = await listProducts({ q, pageSize: 6, sort: "popular" });
  return NextResponse.json(
    items.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      image: p.images[0] ?? "",
      price: effectivePrice(p),
      category: p.categoryName,
    })),
  );
}
