import { Breadcrumbs } from "./Breadcrumbs";
import type { ReactNode } from "react";

/** قالب مشترک صفحه‌های متنی (درباره ما، قوانین، حریم خصوصی، تماس) */
export function InfoPage({ title, subtitle, crumb, wide = false, children }: { title: string; subtitle?: string; crumb: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className="v-wrap" style={wide ? undefined : { maxWidth: 860 }}>
      <Breadcrumbs items={[{ label: crumb }]} />
      <div className="v-page">
        <header className="v-phead">
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </header>
        {children}
      </div>
    </div>
  );
}
