import type { Metadata, Viewport } from "next";
import { getWorkspaceConfig } from "@/lib/workspace";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const ws = await getWorkspaceConfig();
  const titleName = ws.workspaceName || "Rcc CRM";
  return {
    title: { default: titleName, template: `%s · ${titleName}` },
    description: "Social inbox, leads and content calendar for your team.",
    icons: { icon: ws.logoUrl || "/icon.svg" },
  };
}

export const viewport: Viewport = { themeColor: "#edf0ee" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
