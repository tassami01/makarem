import type { Metadata, Viewport } from "next";
import { displayFont, sansFont } from "../fonts";
import "../globals.css";

export const metadata: Metadata = {
  title: { default: "Gestion · MAKAREM", template: "%s · Gestion MAKAREM" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#170910" };

export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return (
    <html lang="fr" dir="ltr" className={`${displayFont.variable} ${sansFont.variable}`}>
      <body className="min-h-dvh text-ivory">{children}</body>
    </html>
  );
}
