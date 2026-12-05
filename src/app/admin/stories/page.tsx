import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { storyGroups, storySlides } from "@/db/schema";
import { Card } from "@/components/admin/AdminUI";
import { ConfirmButton } from "@/components/ConfirmButton";
import { StoryForm } from "@/components/admin/Forms2";
import { deleteStory } from "@/app/actions/admin2";
import { toFa } from "@/lib/format";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "استوری‌ها" };

export default async function AdminStories() {
  await requireAdmin();
  const [groups, slides] = await Promise.all([
    db.select().from(storyGroups).orderBy(asc(storyGroups.sortOrder), asc(storyGroups.id)),
    db.select().from(storySlides).orderBy(asc(storySlides.sortOrder), asc(storySlides.id)),
  ]);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-light">استوری‌ها</h1>
        <p className="mt-1 text-sm text-ash">{toFa(groups.length)} استوری؛ دایره‌های بالای صفحه نخست که با کلیک، اسلایدهای تمام‌صفحه نمایش می‌دهند.</p>
      </div>
      <Card title="استوری جدید"><StoryForm /></Card>
      <div className="grid gap-4 lg:grid-cols-2">
        {groups.length === 0 && <p className="py-10 text-center text-sm text-ash lg:col-span-2">هنوز استوری‌ای ثبت نشده است.</p>}
        {groups.map((g) => {
          const sl = slides.filter((s) => s.groupId === g.id).map((s) => ({ image: s.image, caption: s.caption, link: s.link }));
          return (
            <Card key={g.id}>
              <details>
                <summary className="flex cursor-pointer list-none items-center gap-4 p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={g.cover} alt="" className="h-14 w-14 rounded-full bg-linen object-cover" />
                  <div className="flex-1"><p className="font-medium">{g.title}</p><p className="text-xs text-mist">{toFa(sl.length)} اسلاید · {g.isActive ? "فعال" : "غیرفعال"}</p></div>
                  <span className="text-xs text-ash">ویرایش</span>
                </summary>
                <div className="border-t border-bone">
                  <StoryForm group={{ id: g.id, title: g.title, cover: g.cover, sortOrder: g.sortOrder, isActive: g.isActive, slides: sl }} />
                  <form action={deleteStory} className="border-t border-bone px-5 py-3"><input type="hidden" name="id" value={g.id} /><ConfirmButton tone="danger" confirmLabel="بله، حذف شود" message="این استوری حذف شود؟" className="text-xs text-red-600 hover:underline">حذف استوری</ConfirmButton></form>
                </div>
              </details>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
