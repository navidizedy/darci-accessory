// فقط برای توسعه: همه‌ی جدول‌ها را پاک می‌کند و دیتابیس را دوباره از صفر می‌سازد.
//   npm run db:reset
// در production اجرا نمی‌شود مگر با --force.
import "dotenv/config";
import pg from "pg";
import { runMigrations } from "./migrate.mjs";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL تنظیم نشده است.");
  process.exit(1);
}
if (process.env.NODE_ENV === "production" && !process.argv.includes("--force")) {
  console.error("✗ db:reset در production همه‌ی داده‌ها را پاک می‌کند؛ برای اجرا --force بدهید.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("DROP SCHEMA IF EXISTS public CASCADE");
  await client.query("DROP SCHEMA IF EXISTS drizzle CASCADE");
  await client.query("CREATE SCHEMA public");
} finally {
  await client.end();
}
await runMigrations(url);
console.log("✓ دیتابیس از صفر ساخته شد.");
