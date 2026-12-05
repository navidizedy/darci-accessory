export async function register() {
  // فقط در پروسه‌ی Node (نه Edge) و فقط در اجرای واقعی سرور (نه هنگام build)
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // در production بدون SESSION_SECRET معتبر برنامه بالا نمی‌آید (خطای واضح؛ هیچ کلید موقتی ساخته نمی‌شود)
  const { assertSessionSecret } = await import("./lib/auth");
  assertSessionSecret();
  const { bootstrap } = await import("./lib/bootstrap");
  await bootstrap();
}
