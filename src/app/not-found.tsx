import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-ink px-6 text-center text-paper">
      <p className="font-display text-[10rem] font-light leading-none tracking-widest opacity-90">404</p>
      <h1 className="mt-4 text-2xl font-extralight">صفحه‌ای که دنبالش بودید پیدا نشد</h1>
      <Link href="/" className="btn btn-light mt-10">بازگشت به خانه</Link>
    </div>
  );
}
