// ساخت/به‌روزرسانی ساختار دیتابیس از روی پوشه‌ی drizzle/ (امن برای اجرای مکرر).
//
//   npm run db:setup     →  node scripts/migrate.mjs --create-db   (اگر دیتابیس وجود ندارد می‌سازد، سپس همه‌ی migrationها را اجرا می‌کند)
//   npm run db:migrate   →  node scripts/migrate.mjs                (فقط اجرای migrationهای جدید)
//
// روی دیتابیس کاملاً خالی، 0000_init کل ساختار (جدول‌ها، کلیدهای خارجی، ایندکس‌ها، Constraintها و تریگرها) را می‌سازد.
import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

/** اگر دیتابیس هدف وجود ندارد، آن را (از طریق دیتابیس نگهداری «postgres») می‌سازد */
export async function ensureDatabase(connectionString) {
  const target = new URL(connectionString);
  const dbName = decodeURIComponent(target.pathname.replace(/^\//, ""));
  if (!dbName) return;
  const admin = new URL(connectionString);
  admin.pathname = "/postgres";
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    if (!rowCount) {
      await client.query(`CREATE DATABASE "${dbName.replace(/"/g, '""')}"`);
      console.log(`✓ دیتابیس «${dbName}» ساخته شد.`);
    }
  } finally {
    await client.end();
  }
}

export async function runMigrations(connectionString) {
  const pool = new pg.Pool({ connectionString, max: 1 });
  try {
    const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "drizzle");
    await migrate(drizzle(pool), { migrationsFolder: dir });
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL تنظیم نشده است.");
    process.exit(1);
  }
  try {
    if (process.argv.includes("--create-db")) await ensureDatabase(url);
    await runMigrations(url);
    console.log("✓ دیتابیس به‌روز است.");
  } catch (e) {
    console.error("✗ خطا در migration:", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  }
}
