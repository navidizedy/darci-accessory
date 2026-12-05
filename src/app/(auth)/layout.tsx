import type { ReactNode } from "react";
import "../vr.css";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <div className="vs">{children}</div>;
}
