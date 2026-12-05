import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { storySlides } from "@/db/schema";
import { clientIp, rateLimit } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** لایک / برداشتن لایک یک اسلاید استوری */
export async function POST(req: Request) {
  const ip = await clientIp();
  if (!(await rateLimit(`story-like:${ip}`, 60, 10 * 60 * 1000))) return NextResponse.json({ error: "تعداد درخواست زیاد است" }, { status: 429 });
  let body: { slideId?: unknown; liked?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر" }, { status: 400 });
  }
  const id = Number(body.slideId);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "شناسه نامعتبر" }, { status: 400 });
  const delta = body.liked ? 1 : -1;
  const [row] = await db
    .update(storySlides)
    .set({ likes: sql`greatest(${storySlides.likes} + ${delta}, 0)` })
    .where(eq(storySlides.id, id))
    .returning({ likes: storySlides.likes });
  if (!row) return NextResponse.json({ error: "یافت نشد" }, { status: 404 });
  return NextResponse.json({ likes: row.likes });
}
