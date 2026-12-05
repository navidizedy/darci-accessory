import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

const globalForDb = globalThis as typeof globalThis & {
  __shopPgPool?: Pool;
};

function createPool() {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: Number(process.env.DB_POOL_MAX) || 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    // جلوگیری از گیر کردن کوئری‌های سنگین یا قفل‌شده
    statement_timeout: 20_000,
  });
  // بدون این هندلر، قطع شدن اتصال بیکار (ری‌استارت دیتابیس) کل پروسه را از کار می‌اندازد
  // ستون‌های timestamp بدون منطقه‌ی زمانی‌اند و به‌صورت UTC ذخیره/خوانده می‌شوند؛ نمایش به وقت تهران در لایه‌ی برنامه انجام می‌شود
  pool.on("connect", (client) => {
    client.query("SET TIME ZONE 'UTC'").catch(() => {});
  });
  pool.on("error", (err) => console.error("[db] idle client error:", err.message));
  return pool;
}

// در تمام محیط‌ها یک Pool مشترک در پروسه نگه داشته می‌شود
export const pool = globalForDb.__shopPgPool ?? (globalForDb.__shopPgPool = createPool());

export const db = drizzle(pool);
