import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";

/**
 * مسیر ذخیره‌ی فایل‌های آپلودی. روی هاست، دیسک اضافه را mount کنید و مسیر آن را در UPLOAD_DIR بگذارید
 * (مثلاً /mnt/data/uploads). پیش‌فرض: پوشه‌ی uploads کنار پروژه.
 */
export const UPLOAD_DIR = path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), "uploads"));
/** پیوست تیکت‌ها خصوصی است و فقط از مسیر احراز هویت‌شده دانلود می‌شود */
export const TICKET_DIR = path.join(UPLOAD_DIR, "tickets");

export const IMAGE_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
};

/** بررسی امضای (magic number) فایل تا فقط تصویر واقعی ذخیره شود */
export function matchesImageSignature(b: Buffer, type: string): boolean {
  switch (type) {
    case "image/jpeg":
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case "image/png":
      return b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    case "image/gif":
      return b.subarray(0, 4).toString("ascii") === "GIF8";
    case "image/webp":
      return b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP";
    case "image/avif":
      return b.subarray(4, 8).toString("ascii") === "ftyp";
    default:
      return false;
  }
}

/**
 * ذخیره‌ی تصویر: تصویر کوچک‌تر از maxSide پیکسل و به WebP تبدیل می‌شود (سرعت بارگذاری سایت بسیار بهتر می‌شود).
 * GIF متحرک بدون تغییر ذخیره می‌شود. آدرس عمومی فایل (/uploads/…) برگردانده می‌شود.
 */
export async function saveImage(buf: Buffer, type: string, opts: { maxSide?: number; prefix?: string } = {}): Promise<string> {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const base = `${opts.prefix ?? ""}${Date.now()}-${crypto.randomBytes(5).toString("hex")}`;
  let name: string;
  let out: Buffer;
  if (type === "image/gif") {
    name = `${base}.gif`;
    out = buf;
  } else {
    name = `${base}.webp`;
    out = await sharp(buf, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: opts.maxSide ?? 2000, height: opts.maxSide ?? 2000, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  }
  await writeFile(path.join(/* turbopackIgnore: true */ UPLOAD_DIR, name), out);
  return `/uploads/${name}`;
}

/** حذف فایل آپلودشده با آدرس عمومی آن؛ خطا نادیده گرفته می‌شود */
export async function removeUpload(url: string) {
  if (!url.startsWith("/uploads/")) return;
  try {
    await unlink(path.join(/* turbopackIgnore: true */ UPLOAD_DIR, path.basename(url)));
  } catch {}
}
