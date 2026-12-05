import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { IMAGE_TYPES, UPLOAD_DIR } from "@/lib/storage";

/** تصاویر آپلودشده (محصولات، بنرها، آواتار) از دیسک؛ نام فایل یکتاست پس کش یک‌ساله امن است */
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const safe = path.basename(name);
  const type = IMAGE_TYPES[path.extname(safe).toLowerCase()];
  if (!type) return new NextResponse("Not found", { status: 404 });
  const file = path.join(UPLOAD_DIR, safe);
  try {
    const st = await stat(file);
    if (!st.isFile()) return new NextResponse("Not found", { status: 404 });
    const stream = Readable.toWeb(createReadStream(file)) as ReadableStream;
    return new NextResponse(stream, {
      headers: {
        "Content-Type": type,
        "Content-Length": String(st.size),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
