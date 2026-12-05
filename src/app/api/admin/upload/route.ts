import { NextResponse } from "next/server";
import { getSessionUser, rateLimit } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { matchesImageSignature, saveImage } from "@/lib/storage";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]);

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user || !isStaff(user.role)) return NextResponse.json({ error: "دسترسی غیرمجاز" }, { status: 403 });
  if (!(await rateLimit(`upload:${user.id}`, 120, 60 * 60 * 1000)))
    return NextResponse.json({ error: "تعداد آپلود بیش از حد مجاز است. کمی بعد دوباره تلاش کنید." }, { status: 429 });
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "درخواست آپلود نامعتبر است" }, { status: 400 });
  }
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length) return NextResponse.json({ error: "فایلی ارسال نشد" }, { status: 400 });

  const urls: string[] = [];
  for (const f of files.slice(0, 8)) {
    if (!ALLOWED.has(f.type)) return NextResponse.json({ error: "فقط تصاویر JPG, PNG, WEBP, AVIF, GIF مجاز است" }, { status: 400 });
    if (f.size > 6 * 1024 * 1024) return NextResponse.json({ error: "حجم هر تصویر حداکثر ۶ مگابایت" }, { status: 400 });
    const buf = Buffer.from(await f.arrayBuffer());
    if (!matchesImageSignature(buf, f.type)) return NextResponse.json({ error: "محتوای فایل با فرمت تصویر مطابقت ندارد" }, { status: 400 });
    try {
      urls.push(await saveImage(buf, f.type));
    } catch {
      return NextResponse.json({ error: "پردازش تصویر ناموفق بود؛ فایل دیگری امتحان کنید" }, { status: 400 });
    }
  }
  return NextResponse.json({ urls });
}
