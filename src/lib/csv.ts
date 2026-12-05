import { jalaliDateTimeText } from "@/lib/jalali";

/** ساخت فایل CSV سازگار با اکسل (UTF-8 با BOM) */
export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    let s = v === null || v === undefined ? "" : String(v);
    // جلوگیری از اجرای فرمول در اکسل (CSV injection)
    if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "\uFEFF" + [headers, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
}

export function csvResponse(name: string, body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}-${jalaliDateTimeText(new Date()).slice(0, 10).replace(/\//g, "-")}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
