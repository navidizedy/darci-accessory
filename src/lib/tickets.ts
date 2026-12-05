import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

import { TICKET_DIR } from "@/lib/storage";

export { TICKET_DIR };
export const MAX_ATTACHMENT = 5 * 1024 * 1024;

export const ATTACHMENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".pdf": "application/pdf",
  ".zip": "application/zip",
};

function matchesSignature(b: Buffer, ext: string): boolean {
  switch (ext) {
    case ".jpg":
    case ".jpeg":
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case ".png":
      return b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    case ".pdf":
      return b.subarray(0, 4).toString("ascii") === "%PDF";
    case ".zip":
      return b[0] === 0x50 && b[1] === 0x4b;
    default:
      return false;
  }
}

export type SavedFile = { ok: true; file: string; name: string } | { ok: false; message: string };

/** ذخیرهٔ پیوست تیکت (jpg, png, pdf, zip تا ۵ مگابایت). اگر فایلی انتخاب نشده باشد، نام خالی برمی‌گردد. */
export async function saveTicketFile(f: FormDataEntryValue | null): Promise<SavedFile> {
  if (!(f instanceof File) || f.size === 0) return { ok: true, file: "", name: "" };
  const ext = path.extname(f.name).toLowerCase();
  if (!ATTACHMENT_TYPES[ext]) return { ok: false, message: "فقط فایل‌های jpg، png، pdf یا zip مجاز است." };
  if (f.size > MAX_ATTACHMENT) return { ok: false, message: "حجم پیوست حداکثر ۵ مگابایت باشد." };
  const buf = Buffer.from(await f.arrayBuffer());
  if (!matchesSignature(buf, ext)) return { ok: false, message: "محتوای فایل با فرمت آن مطابقت ندارد." };
  await mkdir(TICKET_DIR, { recursive: true });
  const file = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  await writeFile(path.join(TICKET_DIR, file), buf);
  const name = f.name.replace(/[\\/<>"\r\n]/g, "").slice(0, 80) || `attachment${ext}`;
  return { ok: true, file, name };
}
