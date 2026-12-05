import { NextResponse } from "next/server";
import { getProductsByIds } from "@/lib/queries";
import { toCard } from "@/lib/card";
import { clientIp, rateLimit } from "@/lib/auth";

export async function GET(req: Request) {
  if (!(await rateLimit(`products:${await clientIp()}`, 120, 60 * 1000))) return NextResponse.json([], { status: 429 });
  const ids = (new URL(req.url).searchParams.get("ids") ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 60);
  const rows = await getProductsByIds(ids);
  return NextResponse.json(rows.map(toCard));
}
