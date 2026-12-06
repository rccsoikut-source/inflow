import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Inflow", template: "%s · Inflow" },
  description: "Social inbox, leads and content calendar for your team.",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#edf0ee" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
