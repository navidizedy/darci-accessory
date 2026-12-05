"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireAdmin, requireSuperAdminAction, hashPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { canToggleBlock } from "@/lib/roles";
import {
  Denied,
  grantRoleAuthority,
  isUniqueViolation,
  lockActor,
  lockTarget,
  reportDenied,
} from "@/lib/staff";
import { Check, cleanLine, cleanPhone, field, parseInteger, type ActionState } from "@/lib/validation";

const id = (fd: FormData, k = "id") => {
  const v = parseInteger(field(fd, k));
  return Number.isInteger(v) && v > 0 ? v : 0;
};

const bumpSession = sql`${users.sessionVersion} + 1`;

const refresh = () => {
  revalidatePath("/admin/admins");
  revalidatePath("/admin/users");
};

/* ------------------------------------------------------------------ */
/* مسدود/رفع مسدودی (مشتری: مدیر و مالک — مدیر: فقط مالک — مالک: هرگز) */
/* ------------------------------------------------------------------ */
export async function toggleBlock(fd: FormData) {
  const me = await requireAdmin();
  const uid = id(fd);
  if (!uid) return;
  try {
    await db.transaction(async (tx) => {
      const actor = await lockActor(tx, me.id, "staff");
      const t = await lockTarget(tx, uid);
      if (!t) return;
      if (!canToggleBlock(actor, t)) throw new Denied("block not allowed");
      if (t.role === "admin") await grantRoleAuthority(tx, "super_admin");
      const blocked = !t.isBlocked;
      // نسخه‌ی نشست بالا می‌رود تا نشست‌های قبلی هیچ‌گاه (حتی بعد از رفع مسدودی) دوباره معتبر نشوند
      await tx.update(users).set({ isBlocked: blocked, sessionVersion: bumpSession }).where(eq(users.id, t.id));
      const staff = t.role === "admin";
      await logAudit(tx, actor, {
        action: staff ? (blocked ? "staff.block" : "staff.unblock") : blocked ? "user.block" : "user.unblock",
        targetType: "user",
        targetId: t.id,
        targetLabel: t.name,
      });
    });
  } catch (e) {
    if (!(await reportDenied(me, "toggleBlock", uid, e))) throw e;
  }
  refresh();
}

/* ------------------------------------------------------------------ */
/* مدیریت مدیران — فقط مالک سیستم                                      */
/* ------------------------------------------------------------------ */
export async function createAdmin(_p: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireSuperAdminAction("createAdmin");
  const c = new Check();
  const name = c.keep("name", cleanLine(field(fd, "name"), 60));
  const phone = c.keep("phone", cleanPhone(field(fd, "phone")));
  const username = c.keep("username", cleanLine(field(fd, "username"), 30).toLowerCase());
  const password = field(fd, "password");
  const promote = fd.get("promote") === "on";
  c.personName("name", name);
  c.phone("phone", phone);
  if (username && !/^[a-z][a-z0-9_]{3,29}$/.test(username))
    c.fail("username", "نام کاربری باید با حرف لاتین شروع شود و ۴ تا ۳۰ حرف لاتین، عدد یا _ باشد.");
  if (password) {
    c.newPassword("password", password, "رمز عبور");
    if (!username) c.fail("username", "برای تعیین رمز، نام کاربری هم لازم است.");
  }
  if (!c.ok) return c.result();

  const fail = (field: string, message: string): ActionState => ({ ok: false, message, errors: { [field]: message }, values: c.values });

  try {
    return await db.transaction(async (tx): Promise<ActionState> => {
      const actor = await lockActor(tx, me.id, "super_admin");
      const [existing] = await tx.select().from(users).where(eq(users.phone, phone)).for("update").limit(1);
      await grantRoleAuthority(tx, "super_admin");

      if (existing) {
        if (existing.role !== "customer") return fail("phone", "این شماره قبلاً برای یک مدیر یا مالک سیستم ثبت شده است.");
        if (!promote)
          return fail("phone", "این شماره قبلاً به‌عنوان مشتری ثبت شده است. برای ارتقای همان حساب، گزینه‌ی «ارتقای کاربر موجود» را فعال کنید.");
        if (existing.isBlocked) return fail("phone", "حساب این کاربر مسدود است؛ ابتدا مسدودی را بردارید.");
        // حساب موجود (نام، رمز، سفارش‌ها…) دست‌نخورده می‌ماند؛ فقط نقش تغییر می‌کند
        await tx.update(users).set({ role: "admin", sessionVersion: bumpSession }).where(eq(users.id, existing.id));
        await logAudit(tx, actor, { action: "staff.promote", targetType: "user", targetId: existing.id, targetLabel: existing.name, details: { phone, via: "createAdmin" } });
        return { ok: true, message: `حساب «${existing.name}» به مدیر ارتقا یافت.` };
      }

      if (username) {
        const [dup] = await tx.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
        if (dup) return fail("username", "این نام کاربری قبلاً گرفته شده است.");
      }
      const [row] = await tx
        .insert(users)
        .values({ name, phone, username: username || null, passwordHash: password ? hashPassword(password) : null, role: "admin" })
        .returning({ id: users.id });
      await logAudit(tx, actor, { action: "staff.create", targetType: "user", targetId: row.id, targetLabel: name, details: { phone } });
      return { ok: true, message: `مدیر جدید «${name}» ساخته شد.` };
    }).then((r) => {
      refresh();
      return r;
    });
  } catch (e) {
    if (await reportDenied(me, "createAdmin", null, e)) return { ok: false, message: "شما اجازه‌ی این عملیات را ندارید.", values: c.values };
    if (isUniqueViolation(e)) return { ok: false, message: "شماره موبایل یا نام کاربری تکراری است.", values: c.values };
    throw e;
  }
}

/** ارتقای یک مشتری موجود به مدیر (از لیست کاربران) */
export async function promoteToAdmin(fd: FormData) {
  const me = await requireSuperAdminAction("promoteToAdmin");
  const uid = id(fd);
  if (!uid) return;
  try {
    await db.transaction(async (tx) => {
      const actor = await lockActor(tx, me.id, "super_admin");
      const t = await lockTarget(tx, uid);
      if (!t || t.role !== "customer" || t.isBlocked || t.id === actor.id) throw new Denied("promote target invalid");
      await grantRoleAuthority(tx, "super_admin");
      await tx.update(users).set({ role: "admin", sessionVersion: bumpSession }).where(eq(users.id, t.id));
      await logAudit(tx, actor, { action: "staff.promote", targetType: "user", targetId: t.id, targetLabel: t.name, details: { via: "users" } });
    });
  } catch (e) {
    if (!(await reportDenied(me, "promoteToAdmin", uid, e))) throw e;
  }
  refresh();
}

/** لغو دسترسی مدیر: حساب و سابقه‌ی او حفظ می‌شود و به «مشتری» برمی‌گردد؛ همه‌ی نشست‌هایش باطل می‌شود */
export async function revokeAdmin(fd: FormData) {
  const me = await requireSuperAdminAction("revokeAdmin");
  const uid = id(fd);
  if (!uid) return;
  try {
    await db.transaction(async (tx) => {
      const actor = await lockActor(tx, me.id, "super_admin");
      const t = await lockTarget(tx, uid);
      if (!t) return;
      if (t.role !== "admin" || t.id === actor.id) throw new Denied("revoke target invalid");
      await grantRoleAuthority(tx, "super_admin");
      await tx.update(users).set({ role: "customer", sessionVersion: bumpSession }).where(eq(users.id, t.id));
      await logAudit(tx, actor, { action: "staff.revoke", targetType: "user", targetId: t.id, targetLabel: t.name });
    });
  } catch (e) {
    if (!(await reportDenied(me, "revokeAdmin", uid, e))) throw e;
  }
  refresh();
}

/** مسدود (block=1) یا فعال (block=0) کردن مدیر؛ همه‌ی نشست‌های قبلی او باطل می‌شود */
export async function setAdminBlocked(fd: FormData) {
  const me = await requireSuperAdminAction("setAdminBlocked");
  const uid = id(fd);
  const block = field(fd, "block") === "1";
  if (!uid) return;
  try {
    await db.transaction(async (tx) => {
      const actor = await lockActor(tx, me.id, "super_admin");
      const t = await lockTarget(tx, uid);
      if (!t) return;
      if (t.role !== "admin" || t.id === actor.id) throw new Denied("block target invalid");
      if (t.isBlocked === block) return;
      await grantRoleAuthority(tx, "super_admin");
      await tx.update(users).set({ isBlocked: block, sessionVersion: bumpSession }).where(eq(users.id, t.id));
      await logAudit(tx, actor, { action: block ? "staff.block" : "staff.unblock", targetType: "user", targetId: t.id, targetLabel: t.name });
    });
  } catch (e) {
    if (!(await reportDenied(me, "setAdminBlocked", uid, e))) throw e;
  }
  refresh();
}
