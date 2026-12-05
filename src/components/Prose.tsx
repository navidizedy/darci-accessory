import { Fragment } from "react";

/** متن ساده مدیر را به پاراگراف/تیتر/لیست تبدیل می‌کند (بدون HTML خام؛ ایمن در برابر XSS) */
export function Prose({ text }: { text: string }) {
  const blocks = text.replace(/\r/g, "").split(/\n{2,}/);
  return (
    <div className="v-prose">
      {blocks.map((b, i) => {
        const lines = b.split("\n").filter(Boolean);
        if (!lines.length) return null;
        if (lines.every((l) => /^[-•]\s+/.test(l)))
          return <ul key={i}>{lines.map((l, k) => <li key={k}>{l.replace(/^[-•]\s+/, "")}</li>)}</ul>;
        return (
          <Fragment key={i}>
            {lines.map((l, k) =>
              l.startsWith("## ") ? <h2 key={k}>{l.slice(3)}</h2> : <p key={k}>{l}</p>,
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
