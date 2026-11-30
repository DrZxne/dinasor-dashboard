import "./globals.css";
import type { Metadata, Viewport } from "next";
import { getPrefs } from "@/lib/prefs";

export const metadata: Metadata = {
  title: "ديناصور · Dinasor",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/brand/mascot.png", apple: "/brand/mascot.png" },
  appleWebApp: { capable: true, title: "Dinasor", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#4A2A20" }, { media: "(prefers-color-scheme: dark)", color: "#140D0A" }],
  width: "device-width", initialScale: 1, viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const p = await getPrefs();
  return (
    <html lang={p.lang} dir={p.lang === "ar" ? "rtl" : "ltr"} data-theme={p.theme} data-accent={p.accent} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
