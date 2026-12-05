import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { ColorOpt, DesignPrices, FaqItem, SoldOut } from "@/lib/variants";

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email"),
    username: text("username"),
    passwordHash: text("password_hash"), // ورود با کد یکبارمصرف: رمز اختیاری است
    role: text("role").notNull().default("customer"), // customer | admin | super_admin
    isBlocked: boolean("is_blocked").notNull().default(false),
    // با افزایش این عدد، همه‌ی نشست‌های قبلی کاربر نامعتبر می‌شود (لغو دسترسی/مسدودسازی/تغییر نقش)
    sessionVersion: integer("session_version").notNull().default(0),
    nationalCode: text("national_code"),
    birthDate: text("birth_date"), // تاریخ تولد شمسی به شکل YYYY/MM/DD
    avatar: text("avatar").notNull().default(""),
    // اگر true باشد، پیامک تبلیغاتی/اطلاع‌رسانی جشنواره‌ها برای کاربر ارسال نمی‌شود (پیامک‌های ضروری همچنان ارسال می‌شود)
    smsOptOut: boolean("sms_opt_out").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_phone_idx").on(t.phone),
    uniqueIndex("users_username_idx").on(t.username),
    check("users_role_check", sql`${t.role} in ('customer', 'admin', 'super_admin')`),
    // در کل سیستم حداکثر یک مالک (Super Admin) وجود دارد
    uniqueIndex("users_single_super_admin_idx").on(t.role).where(sql`${t.role} = 'super_admin'`),
  ],
);

// نشست‌های ورود (سمت سرور): برای اعمال عمر مطلق و محدودیت عدم فعالیت بر اساس نقش
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    lastActivityAt: timestamp("last_activity_at").notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_created_idx").on(t.createdAt)],
);

export const categories = pgTable(
  "categories",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    description: text("description").notNull().default(""),
    image: text("image").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    showOnHome: boolean("show_on_home").notNull().default(false),
    homeTitle: text("home_title").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("categories_slug_idx").on(t.slug)],
);

// گزینه‌های فیلتر «جنس» در فروشگاه؛ توسط مدیر مدیریت می‌شود
export const materials = pgTable(
  "materials",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("materials_name_idx").on(t.name)],
);

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    sku: text("sku").notNull().default(""),
    description: text("description").notNull().default(""),
    shortDescription: text("short_description").notNull().default(""),
    designs: text("designs")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`), // گزینه‌های «طرح»؛ اگر پر باشد انتخاب الزامی است
    // قیمت اختصاصی هر طرح (نام طرح ← قیمت)؛ طرح بدون ورودی از قیمت محصول استفاده می‌کند
    designPrices: jsonb("design_prices").$type<DesignPrices>().notNull().default(sql`'{}'::jsonb`),
    colors: jsonb("colors").$type<ColorOpt[]>().notNull().default(sql`'[]'::jsonb`), // گزینه‌های رنگ
    sizes: text("sizes")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`), // گزینه‌های سایز
    // گزینه‌های ناموجود (نام رنگ/طرح/سایز)؛ گزینه‌ی ناموجود در صفحه محصول غیرفعال می‌شود
    soldOutOptions: jsonb("sold_out_options")
      .$type<SoldOut>()
      .notNull()
      .default(sql`'{"colors":[],"designs":[],"sizes":[]}'::jsonb`),
    faq: jsonb("faq").$type<FaqItem[]>().notNull().default(sql`'[]'::jsonb`), // پرسش‌های متداول (اختیاری)
    price: integer("price").notNull(), // toman
    salePrice: integer("sale_price"),
    costPrice: integer("cost_price").notNull().default(0), // قیمت تمام‌شده / خرید (تومان)؛ برای گزارش سود
    stock: integer("stock").notNull().default(0),
    categoryId: integer("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    images: text("images")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    material: text("material").notNull().default(""),
    color: text("color").notNull().default(""),
    isActive: boolean("is_active").notNull().default(true),
    soldCount: integer("sold_count").notNull().default(0),
    viewCount: integer("view_count").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("products_slug_idx").on(t.slug),
    index("products_category_idx").on(t.categoryId),
    index("products_created_idx").on(t.createdAt),
    index("products_sold_idx").on(t.soldCount),
  ],
);

// دسته‌بندی‌های هر محصول (یک محصول می‌تواند در چند دسته باشد)؛
// products.category_id «دسته‌ی اصلی» است و در این جدول هم تکرار می‌شود
export const productCategories = pgTable(
  "product_categories",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [
    uniqueIndex("product_categories_pair_idx").on(t.productId, t.categoryId),
    index("product_categories_category_idx").on(t.categoryId),
  ],
);

export const coupons = pgTable(
  "coupons",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull(),
    description: text("description").notNull().default(""), // توضیح داخلی برای مدیر
    type: text("type").notNull().default("percent"), // percent | fixed
    value: integer("value").notNull(),
    maxDiscount: integer("max_discount"), // سقف مبلغ تخفیف برای کدهای درصدی (تومان)
    minOrder: integer("min_order").notNull().default(0), // حداقل مبلغ کالاهای مشمول تخفیف
    maxUses: integer("max_uses"), // سقف کل دفعات استفاده
    perUserLimit: integer("per_user_limit").notNull().default(1), // سقف استفاده‌ی هر کاربر
    usedCount: integer("used_count").notNull().default(0),
    excludeDiscounted: boolean("exclude_discounted").notNull().default(true), // کالاهای دارای تخفیف مشمول نیستند
    firstOrderOnly: boolean("first_order_only").notNull().default(false), // فقط برای اولین خرید کاربر
    startsAt: timestamp("starts_at"),
    expiresAt: timestamp("expires_at"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("coupons_code_idx").on(t.code)],
);

// تاریخچه‌ی استفاده از کد تخفیف (هر سفارش حداکثر یک ردیف)؛ برای اعمال سقف استفاده‌ی هر کاربر
export const couponUsages = pgTable(
  "coupon_usages",
  {
    id: serial("id").primaryKey(),
    couponId: integer("coupon_id")
      .notNull()
      .references(() => coupons.id, { onDelete: "cascade" }),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("coupon_usages_order_idx").on(t.orderId),
    index("coupon_usages_coupon_user_idx").on(t.couponId, t.userId),
  ],
);

export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull(),
    userId: integer("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    customerName: text("customer_name").notNull(),
    phone: text("phone").notNull(),
    province: text("province").notNull().default(""),
    city: text("city").notNull().default(""),
    address: text("address").notNull(),
    postalCode: text("postal_code").notNull().default(""),
    note: text("note").notNull().default(""),
    adminNote: text("admin_note").notNull().default(""),
    status: text("status").notNull().default("pending"),
    paymentMethod: text("payment_method").notNull().default("gateway"), // gateway (درگاه بانکی) | card | cod (دو مورد آخر فقط برای سفارش‌های قدیمی)
    paymentStatus: text("payment_status").notNull().default("unpaid"), // unpaid | paid | failed | user_cancelled | expired | refunded (وضعیت‌های درگاه زرین‌پال)
    paymentRef: text("payment_ref").notNull().default(""), // شناسه تراکنش درگاه؛ فقط توسط سیستم (پس از اتصال درگاه) پر می‌شود
    paidAt: timestamp("paid_at"),
    trackingCode: text("tracking_code").notNull().default(""),
    subtotal: integer("subtotal").notNull(),
    shippingMethod: text("shipping_method").notNull().default(""), // post | tipax | courier (خالی = سفارش‌های قدیمی پس‌کرایه)
    shippingCost: integer("shipping_cost").notNull().default(0), // فقط هزینه‌ی پست پیشتاز؛ تیپاکس و پیک پس‌کرایه‌اند و در سفارش لحاظ نمی‌شوند
    discount: integer("discount").notNull().default(0), // شامل تخفیف کد و تخفیف کلاب مشتریان
    clubDiscount: integer("club_discount").notNull().default(0), // سهم تخفیف کلاب مشتریان از discount
    couponCode: text("coupon_code").notNull().default(""),
    total: integer("total").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("orders_code_idx").on(t.code),
    index("orders_user_idx").on(t.userId),
    index("orders_status_idx").on(t.status),
    index("orders_created_idx").on(t.createdAt),
    index("orders_payment_status_idx").on(t.paymentStatus),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: integer("product_id").references(() => products.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    design: text("design").notNull().default(""),
    color: text("color").notNull().default(""),
    size: text("size").notNull().default(""),
    image: text("image").notNull().default(""),
    price: integer("price").notNull(),
    costPrice: integer("cost_price").notNull().default(0), // قیمت خرید هنگام ثبت سفارش (برای گزارش سود)
    quantity: integer("quantity").notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId), index("order_items_product_idx").on(t.productId)],
);

export const reviews = pgTable(
  "reviews",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    userId: integer("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    rating: integer("rating").notNull(),
    comment: text("comment").notNull(),
    approved: boolean("approved").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("reviews_product_idx").on(t.productId), index("reviews_approved_idx").on(t.approved)],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
});

// کد یکبارمصرف ورود: هر شماره موبایل «حداکثر یک» ردیف دارد (Unique در PostgreSQL)؛
// صدور کد جدید همان ردیف را به‌صورت اتمیک جایگزین می‌کند و مصرف کد با DELETE ... RETURNING انجام می‌شود
export const otpCodes = pgTable(
  "otp_codes",
  {
    id: serial("id").primaryKey(),
    phone: text("phone").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0), // تعداد دفعات بررسی کد (رزرو اتمیک پیش از مقایسه)
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("otp_phone_idx").on(t.phone),
    index("otp_expires_idx").on(t.expiresAt),
    check("otp_attempts_check", sql`${t.attempts} >= 0`),
  ],
);

// محدودکننده‌ی نرخ درخواست (Fixed Window) در PostgreSQL؛ با ری‌استارت یا اجرای چند نمونه‌ی سرور از بین نمی‌رود
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").primaryKey(), // مثلاً otp:0:09123456789 یا otp-ip:1:1.2.3.4
    count: integer("count").notNull().default(0),
    resetAt: timestamp("reset_at").notNull(), // پایان پنجره‌ی فعلی
  },
  (t) => [index("rate_limits_reset_idx").on(t.resetAt), check("rate_limits_count_check", sql`${t.count} >= 0`)],
);

export const addresses = pgTable(
  "addresses",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull().default(""),
    receiver: text("receiver").notNull(),
    phone: text("phone").notNull(),
    province: text("province").notNull(),
    city: text("city").notNull(),
    address: text("address").notNull(),
    postalCode: text("postal_code").notNull().default(""),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("addresses_user_idx").on(t.userId)],
);

// بنرهای صفحه اصلی: hero (اسلایدر) | world (بلوک دست‌ها ۱) | promo (بلوک دست‌ها ۲)
export const banners = pgTable("banners", {
  id: serial("id").primaryKey(),
  placement: text("placement").notNull().default("hero"),
  image: text("image").notNull(),
  mobileImage: text("mobile_image").notNull().default(""),
  alt: text("alt").notNull().default(""),
  link: text("link").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const storyGroups = pgTable("story_groups", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  cover: text("cover").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const storySlides = pgTable(
  "story_slides",
  {
    id: serial("id").primaryKey(),
    groupId: integer("group_id")
      .notNull()
      .references(() => storyGroups.id, { onDelete: "cascade" }),
    image: text("image").notNull(),
    caption: text("caption").notNull().default(""),
    link: text("link").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    likes: integer("likes").notNull().default(0),
  },
  (t) => [index("story_slides_group_idx").on(t.groupId)],
);

export const articles = pgTable(
  "articles",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    excerpt: text("excerpt").notNull().default(""),
    content: text("content").notNull().default(""),
    image: text("image").notNull().default(""),
    category: text("category").notNull().default(""),
    views: integer("views").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("articles_slug_idx").on(t.slug), index("articles_created_idx").on(t.createdAt)],
);

export const tickets = pgTable(
  "tickets",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    subject: text("subject").notNull(),
    department: text("department").notNull().default("support"), // support | order | sales
    priority: text("priority").notNull().default("normal"), // normal | high | urgent
    status: text("status").notNull().default("open"), // open | answered | closed
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("tickets_user_idx").on(t.userId), index("tickets_status_idx").on(t.status)],
);

export const ticketMessages = pgTable(
  "ticket_messages",
  {
    id: serial("id").primaryKey(),
    ticketId: integer("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    isAdmin: boolean("is_admin").notNull().default(false),
    body: text("body").notNull(),
    attachment: text("attachment").notNull().default(""), // نام فایل ذخیره‌شده در uploads/tickets
    attachmentName: text("attachment_name").notNull().default(""), // نام اصلی فایل
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("ticket_messages_ticket_idx").on(t.ticketId)],
);

// علاقه‌مندی‌های کاربر
export const wishlists = pgTable(
  "wishlists",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("wishlists_user_product_idx").on(t.userId, t.productId), index("wishlists_product_idx").on(t.productId)],
);

// لیگ‌های کلاب مشتریان؛ توسط مدیر مدیریت می‌شود
export const clubLevels = pgTable("club_levels", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  percent: integer("percent").notNull().default(0), // درصد تخفیف خودکار
  minSpent: integer("min_spent").notNull().default(0), // حداقل مجموع خرید (تومان)
  color: text("color").notNull().default("#9aa0a6"),
  isActive: boolean("is_active").notNull().default(true),
});

// دفتر گردش انبار: هر تغییر موجودی یک ردیف دارد (delta مثبت = ورود، منفی = خروج)
export const stockMovements = pgTable(
  "stock_movements",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // receive | adjust | sale | release | damaged | return | initial | edit
    delta: integer("delta").notNull(),
    balance: integer("balance").notNull(), // موجودی پس از این تغییر
    note: text("note").notNull().default(""),
    ref: text("ref").notNull().default(""), // مثلاً کد سفارش یا شماره فاکتور خرید
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("stock_movements_product_idx").on(t.productId),
    index("stock_movements_created_idx").on(t.createdAt),
  ],
);

// درخواست «موجود شد خبرم کن» برای محصولات ناموجود؛ مدیر پس از موجود شدن محصول به مشتری اطلاع می‌دهد و درخواست را «اطلاع داده شد» علامت می‌زند
export const stockNotifications = pgTable(
  "stock_notifications",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    phone: text("phone").notNull(),
    notifiedAt: timestamp("notified_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("stock_notifications_product_phone_idx").on(t.productId, t.phone),
    index("stock_notifications_product_idx").on(t.productId),
  ],
);

export type StockNotification = typeof stockNotifications.$inferSelect;
export type StockMovement = typeof stockMovements.$inferSelect;
export type CouponUsage = typeof couponUsages.$inferSelect;
export type ClubLevel = typeof clubLevels.$inferSelect;
export type User = typeof users.$inferSelect;
export type Banner = typeof banners.$inferSelect;
export type StoryGroup = typeof storyGroups.$inferSelect;
export type StorySlide = typeof storySlides.$inferSelect;
export type Article = typeof articles.$inferSelect;
export type Ticket = typeof tickets.$inferSelect;
export type TicketMessage = typeof ticketMessages.$inferSelect;
export type Address = typeof addresses.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Material = typeof materials.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type Review = typeof reviews.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;

// وضعیت‌های یک‌باره‌ی سیستم (مثلاً «مالک سیستم ساخته شده است»)؛ تا با ری‌استارت دوباره مالک ساخته نشود
export const systemState = pgTable("system_state", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// گزارش حسابرسی (Audit Log): فقط‌افزودنی؛ تریگر دیتابیس ویرایش و حذف رکوردها را رد می‌کند
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    actorId: integer("actor_id"), // بدون کلید خارجی تا رکورد با حذف کاربر دست‌نخورده بماند
    actorName: text("actor_name").notNull().default(""),
    actorRole: text("actor_role").notNull().default(""),
    action: text("action").notNull(),
    targetType: text("target_type").notNull().default(""),
    targetId: integer("target_id"),
    targetLabel: text("target_label").notNull().default(""),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    ip: text("ip").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("audit_logs_actor_idx").on(t.actorId, t.createdAt),
    index("audit_logs_created_idx").on(t.createdAt),
    index("audit_logs_action_idx").on(t.action),
  ],
);

export type AuditLog = typeof auditLogs.$inferSelect;

// ---------------- پیامک (sms.ir) ----------------
// وضعیت‌های یک پیامک:
//   pending    در صف ارسال (هنوز به sms.ir داده نشده)
//   processing یک پردازش‌گر آن را قفل کرده و در حال ارسال است (قفل مهلت‌دار: locked_until)
//   accepted   sms.ir درخواست را «پذیرفته» است؛ این وضعیت به معنی رسیدن پیامک به گوشی نیست
//   delivered  گزارش تحویل sms.ir رسیدن به گوشی را تأیید کرده است
//   failed     ارسال قطعاً انجام نشده (رد شدن توسط sms.ir، یا گزارش عدم تحویل)
//   unknown    نتیجه‌ی ارسال نامشخص است (Timeout/قطع شدن اتصال/ری‌استارت حین ارسال)؛ هرگز خودکار دوباره ارسال نمی‌شود
export const SMS_STATUSES = ["pending", "processing", "accepted", "delivered", "failed", "unknown"] as const;
export type SmsStatus = (typeof SMS_STATUSES)[number];
export const SMS_CAMPAIGN_STATUSES = ["queued", "running", "scheduled", "done", "stopped", "interrupted"] as const;

// صف و تاریخچه‌ی همه‌ی پیامک‌های سایت (کد ورود، سفارش، موجود شد، ارسال گروهی)؛ هر ردیف = یک پیامک به یک شماره.
// متن کد ورود هرگز ذخیره نمی‌شود.
export const smsLogs = pgTable(
  "sms_logs",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").notNull(), // otp | order | stock | broadcast | buyers | test
    phone: text("phone").notNull(),
    templateId: integer("template_id"),
    messageId: text("message_id").notNull().default(""), // شناسه‌ی پیام در sms.ir (برای پیگیری وضعیت)
    packId: text("pack_id").notNull().default(""), // شناسه‌ی بسته‌ی ارسال گروهی در sms.ir
    status: text("status").notNull().default("pending"),
    statusCode: integer("status_code"), // کد وضعیت پاسخ sms.ir
    deliveryState: integer("delivery_state"), // آخرین وضعیت تحویل گزارش‌شده‌ی sms.ir (۱ تا ۸)
    error: text("error").notNull().default(""),
    campaignId: integer("campaign_id").references(() => smsCampaigns.id, { onDelete: "cascade" }),
    cost: doublePrecision("cost"), // اعتبار مصرف‌شده طبق پاسخ sms.ir (برای ارسال تکی؛ در ارسال گروهی هزینه روی کمپین ثبت می‌شود)
    attempts: integer("attempts").notNull().default(0), // تعداد دفعاتی که ارسال این پیامک به sms.ir تلاش شده است
    lockedUntil: timestamp("locked_until"), // پایان قفل پردازش (فقط در وضعیت processing)
    dedupeKey: text("dedupe_key"), // کلید یکتا برای جلوگیری از ارسال تکراری (مثلاً order:ORD-1:paid)
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("sms_logs_created_idx").on(t.createdAt),
    index("sms_logs_campaign_idx").on(t.campaignId),
    index("sms_logs_kind_idx").on(t.kind, t.createdAt),
    index("sms_logs_status_idx").on(t.status, t.updatedAt),
    // صف ارسال: فقط ردیف‌های pending ایندکس می‌شوند
    index("sms_logs_queue_idx").on(t.id).where(sql`${t.status} = 'pending'`),
    // هر شماره در هر کمپین حداکثر یک پیامک دارد (ارسال تکراری به یک شماره در PostgreSQL ممکن نیست)
    uniqueIndex("sms_logs_campaign_phone_idx").on(t.campaignId, t.phone).where(sql`${t.campaignId} is not null`),
    uniqueIndex("sms_logs_dedupe_idx").on(t.dedupeKey).where(sql`${t.dedupeKey} is not null`),
    check("sms_logs_status_check", sql`${t.status} in ('pending', 'processing', 'accepted', 'delivered', 'failed', 'unknown')`),
  ],
);

// ارسال‌های گروهی (همه‌ی کاربران / خریداران / «موجود شد»)؛ گیرندگان در sms_logs صف می‌شوند و بدون Worker مستقل
// (با تایمر داخل خودِ سرور وب و قفل‌های PostgreSQL) ارسال می‌شوند
export const smsCampaigns = pgTable(
  "sms_campaigns",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").notNull(), // broadcast | buyers | stock
    title: text("title").notNull().default(""),
    templateId: integer("template_id"), // ارسال گروهی بدون قالب است؛ فقط برای سوابق قدیمی مقدار دارد
    templateTitle: text("template_title").notNull().default(""),
    messageText: text("message_text").notNull().default(""), // متن پیام ارسال‌شده
    scheduledAt: timestamp("scheduled_at"), // زمان‌بندی ارسال (در صورت وجود)
    cost: doublePrecision("cost").notNull().default(0), // مجموع اعتبار مصرفی طبق پاسخ sms.ir
    productId: integer("product_id").references(() => products.id, { onDelete: "set null" }), // فقط برای «موجود شد»
    total: integer("total").notNull().default(0),
    sent: integer("sent").notNull().default(0), // پذیرفته‌شده توسط sms.ir (accepted + delivered)
    delivered: integer("delivered").notNull().default(0), // تحویل‌شده به گوشی
    failed: integer("failed").notNull().default(0),
    unknown: integer("unknown").notNull().default(0), // نتیجه‌ی نامشخص (بدون ارسال مجدد خودکار)
    skipped: integer("skipped").notNull().default(0), // انصراف‌دهندگان از پیامک تبلیغاتی و …
    // queued (در صف) | running | done | scheduled (در صف sms.ir) | stopped (خطای پنل) | interrupted (فقط سوابق قدیمی)
    status: text("status").notNull().default("queued"),
    createdBy: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    createdByName: text("created_by_name").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    finishedAt: timestamp("finished_at"),
  },
  (t) => [
    index("sms_campaigns_created_idx").on(t.createdAt),
    // در هر لحظه حداکثر یک ارسال گروهی فعال (queued/running) وجود دارد؛ تضمین سطح دیتابیس در برابر کلیک/درخواست هم‌زمان
    uniqueIndex("sms_campaigns_single_active_idx")
      .on(sql`(true)`)
      .where(sql`${t.status} in ('queued', 'running')`),
    check("sms_campaigns_status_check", sql`${t.status} in ('queued', 'running', 'scheduled', 'done', 'stopped', 'interrupted')`),
  ],
);

export type SmsLog = typeof smsLogs.$inferSelect;
export type SmsCampaign = typeof smsCampaigns.$inferSelect;
