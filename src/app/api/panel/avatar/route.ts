import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getSessionUser, rateLimit } from "@/lib/auth";
import { removeUpload, saveImage } from "@/lib/storage";

const EXT: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };

function matchesSignature(b: Buffer, type: string): boolean {
  switch (type) {
    case "image/jpeg":
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case "image/png":
      return b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    case "image/webp":
      return b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP";
    default:
      return false;
  }
}

/** آپلود عکس پروفایل توسط خود کاربر (jpg, png, webp تا ۲ مگابایت) */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "ابتدا وارد شوید." }, { status: 401 });
  if (!(await rateLimit(`avatar:${user.id}`, 10, 60 * 60 * 1000)))
    return NextResponse.json({ error: "تعداد دفعات آپلود بیش از حد مجاز است. بعداً تلاش کنید." }, { status: 429 });
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 400 });
  }
  const f = form.get("file");
  if (!(f instanceof File)) return NextResponse.json({ error: "فایلی ارسال نشد." }, { status: 400 });
  const ext = EXT[f.type];
  if (!ext) return NextResponse.json({ error: "فقط تصاویر jpg، png یا webp مجاز است." }, { status: 400 });
  if (f.size > 2 * 1024 * 1024) return NextResponse.json({ error: "حجم عکس حداکثر ۲ مگابایت باشد." }, { status: 400 });
  const buf = Buffer.from(await f.arrayBuffer());
  if (!matchesSignature(buf, f.type)) return NextResponse.json({ error: "محتوای فایل با فرمت تصویر مطابقت ندارد." }, { status: 400 });

  let url: string;
  try {
    url = await saveImage(buf, f.type, { maxSide: 512, prefix: `avatar-${user.id}-` });
  } catch {
    return NextResponse.json({ error: "پردازش تصویر ناموفق بود." }, { status: 400 });
  }
  // عکس قبلی از دیسک پاک می‌شود
  if (user.avatar.startsWith("/uploads/avatar-")) await removeUpload(user.avatar);
  await db.update(users).set({ avatar: url }).where(eq(users.id, user.id));
  revalidatePath("/panel", "layout");
  return NextResponse.json({ url });
}

/** حذف عکس پروفایل */
export async function DELETE() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "ابتدا وارد شوید." }, { status: 401 });
  if (user.avatar.startsWith("/uploads/avatar-")) await removeUpload(user.avatar);
  await db.update(users).set({ avatar: "" }).where(eq(users.id, user.id));
  revalidatePath("/panel", "layout");
  return NextResponse.json({ ok: true });
}
