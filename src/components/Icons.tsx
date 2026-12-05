import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;
const base = (p: P) => ({
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.25,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  ...p,
});

export const IconSearch = (p: P) => (
  <svg {...base(p)}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
);
export const IconBag = (p: P) => (
  <svg {...base(p)}><path d="M5 8h14l-1 12H6L5 8Z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></svg>
);
export const IconHeart = (p: P) => (
  <svg {...base(p)}><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" /></svg>
);
export const IconUser = (p: P) => (
  <svg {...base(p)}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></svg>
);
export const IconMenu = (p: P) => (
  <svg {...base(p)}><path d="M4 8h16M4 16h10" /></svg>
);
export const IconClose = (p: P) => (
  <svg {...base(p)}><path d="m6 6 12 12M18 6 6 18" /></svg>
);
export const IconArrowLeft = (p: P) => (
  <svg {...base(p)}><path d="M20 12H4m6-6-6 6 6 6" /></svg>
);
export const IconPlus = (p: P) => (
  <svg {...base(p)}><path d="M12 5v14M5 12h14" /></svg>
);
export const IconMinus = (p: P) => (
  <svg {...base(p)}><path d="M5 12h14" /></svg>
);
export const IconTrash = (p: P) => (
  <svg {...base(p)}><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
);
export const IconStar = (p: P) => (
  <svg {...base({ fill: "currentColor", strokeWidth: 0, ...p })}><path d="m12 2.8 2.7 5.7 6.2.8-4.6 4.3 1.2 6.1L12 16.7l-5.5 3 1.2-6.1L3.1 9.3l6.2-.8L12 2.8Z" /></svg>
);
export const IconCheck = (p: P) => (
  <svg {...base(p)}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
export const IconFilter = (p: P) => (
  <svg {...base(p)}><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>
);
export const IconChevron = (p: P) => (
  <svg {...base(p)}><path d="m6 9 6 6 6-6" /></svg>
);
export const IconTruck = (p: P) => (
  <svg {...base(p)}><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></svg>
);
export const IconShield = (p: P) => (
  <svg {...base(p)}><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2.2 2.2L15.5 10" /></svg>
);
export const IconGift = (p: P) => (
  <svg {...base(p)}><rect x="4" y="9" width="16" height="11" /><path d="M3 9h18v-3H3zM12 6v14M12 6c-1-3-5-3-5-1s3 1 5 1Zm0 0c1-3 5-3 5-1s-3 1-5 1Z" /></svg>
);
export const IconReturn = (p: P) => (
  <svg {...base(p)}><path d="M4 9h11a5 5 0 0 1 0 10H8M4 9l4-4M4 9l4 4" /></svg>
);
export const IconInstagram = (p: P) => (
  <svg {...base(p)}><rect x="4" y="4" width="16" height="16" rx="4.5" /><circle cx="12" cy="12" r="3.6" /><circle cx="17" cy="7" r=".6" fill="currentColor" /></svg>
);
export const IconTelegram = (p: P) => (
  <svg {...base(p)}><path d="m21 4-3 16-6-4.5-3 3 .5-5L19 6 7 11 3 9.5 21 4Z" /></svg>
);
export const IconPhone = (p: P) => (
  <svg {...base(p)}><path d="M6 4h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-2Z" /></svg>
);
export const IconPin = (p: P) => (
  <svg {...base(p)}><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.3" /></svg>
);
export const IconGrid = (p: P) => (
  <svg {...base(p)}><rect x="4" y="4" width="6.5" height="6.5" /><rect x="13.5" y="4" width="6.5" height="6.5" /><rect x="4" y="13.5" width="6.5" height="6.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" /></svg>
);
export const IconBox = (p: P) => (
  <svg {...base(p)}><path d="m3 7.5 9-4.5 9 4.5v9L12 21l-9-4.5v-9Z" /><path d="m3 7.5 9 4.5 9-4.5M12 12v9" /></svg>
);
export const IconTag = (p: P) => (
  <svg {...base(p)}><path d="M3 12.5V4h8.5L21 13.5 13.5 21 3 12.5Z" /><circle cx="8" cy="9" r="1.4" /></svg>
);
export const IconChat = (p: P) => (
  <svg {...base(p)}><path d="M4 5h16v11H9l-5 4V5Z" /></svg>
);
export const IconSettings = (p: P) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="3" /><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" /></svg>
);
export const IconLogout = (p: P) => (
  <svg {...base(p)}><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" /></svg>
);
export const IconUsers = (p: P) => (
  <svg {...base(p)}><circle cx="9" cy="9" r="3" /><path d="M3 19c.6-3 3-4.5 6-4.5s5.4 1.5 6 4.5M16 6.2a3 3 0 0 1 0 5.6M18 14.8c1.8.5 3 1.8 3.4 4.2" /></svg>
);
export const IconHome = (p: P) => (
  <svg {...base(p)}><path d="m4 11 8-7 8 7v9h-5v-6H9v6H4v-9Z" /></svg>
);
export const IconEdit = (p: P) => (
  <svg {...base(p)}><path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" /></svg>
);
export const IconEye = (p: P) => (
  <svg {...base(p)}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" /></svg>
);
export const IconUpload = (p: P) => (
  <svg {...base(p)}><path d="M12 16V4m0 0L8 8m4-4 4 4M4 16v4h16v-4" /></svg>
);
export const IconPrint = (p: P) => (
  <svg {...base(p)}><path d="M7 9V4h10v5M7 17H4v-7h16v7h-3M7 14h10v6H7z" /></svg>
);

export const IconChart = (p: P) => (
  <svg {...base(p)}><path d="M4 20V4" /><path d="M4 20h16" /><path d="M8 16v-5" /><path d="M12 16V8" /><path d="M16 16v-3" /></svg>
);
export const IconWarehouse = (p: P) => (
  <svg {...base(p)}><path d="M3 10.5 12 4l9 6.5V20H3v-9.5Z" /><path d="M8 20v-6h8v6" /><path d="M8 17h8" /></svg>
);
export const IconCard = (p: P) => (
  <svg {...base(p)}><rect x="3" y="5.5" width="18" height="13" rx="1.5" /><path d="M3 10h18" /><path d="M7 15h3" /></svg>
);
export const IconBell = (p: P) => (
  <svg {...base(p)}><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15L6 17Z" /><path d="M10 21h4" /></svg>
);
export const IconCrown = (p: P) => (
  <svg {...base(p)}><path d="m3.5 8 4.5 4 4-6.5 4 6.5 4.5-4-1.8 10H5.3L3.5 8Z" /><path d="M5.8 21h12.4" /></svg>
);
export const IconStory = (p: P) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="9" strokeDasharray="3.6 2.4" /><path d="m10.2 8.9 4.6 3.1-4.6 3.1V8.9Z" /></svg>
);
