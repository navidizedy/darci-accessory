import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { ticketMessages, tickets } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { ATTACHMENT_TYPES, TICKET_DIR } from "@/lib/tickets";
import { isStaff } from "@/lib/roles";

/** دانلود پیوست تیکت؛ فقط صاحب تیکت یا مدیر */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  const mid = Number(id);
  if (!Number.isInteger(mid) || mid <= 0) return new NextResponse("Not found", { status: 404 });
  const [row] = await db
    .select({ file: ticketMessages.attachment, name: ticketMessages.attachmentName, userId: tickets.userId })
    .from(ticketMessages)
    .innerJoin(tickets, eq(tickets.id, ticketMessages.ticketId))
    .where(eq(ticketMessages.id, mid))
    .limit(1);
  if (!row || !row.file) return new NextResponse("Not found", { status: 404 });
  if (!isStaff(user.role) && row.userId !== user.id) return new NextResponse("Forbidden", { status: 403 });
  const safe = path.basename(row.file);
  const type = ATTACHMENT_TYPES[path.extname(safe).toLowerCase()];
  if (!type) return new NextResponse("Not found", { status: 404 });
  try {
    const buf = await readFile(path.join(TICKET_DIR, safe));
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": type,
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(row.name || safe)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
