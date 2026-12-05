import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "vazirmatn/Vazirmatn-Variable-font-face.css";
import "./globals.css";
import { ToastProvider } from "@/components/Toaster";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"),
  title: {
    default: "دارکی اکسسوری | Darci Accessory",
    template: "%s | دارکی اکسسوری",
  },
  description:
    "دارکی اکسسوری؛ فروشگاه آنلاین ساعت و اکسسوری با ضمانت اصالت کالا و ارسال سریع به سراسر ایران.",
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen font-sans antialiased"><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
