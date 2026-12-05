"use client";

import { IconPrint } from "../Icons";

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="btn btn-outline btn-sm">
      <IconPrint width={16} height={16} /> چاپ فاکتور
    </button>
  );
}
