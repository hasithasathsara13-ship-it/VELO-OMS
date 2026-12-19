import type { Metadata } from "next";
import "./globals.css";
import { WorkspaceProvider } from "@/lib/workspace-context";
import { OMSProvider } from "@/lib/store";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://oms.veloai.pro"),
  title: "Velo OMS — AI-Native Order Management for Sri Lanka",
  description:
    "End-to-end Sri Lankan e-commerce & social-commerce OMS synced in real time with Velo.ai WhatsApp automation.",
  icons: {
    icon: "/velo-icon.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
        className="bg-[#F5F7FB] text-[#0F172A] antialiased selection:bg-[#DBEAFE] selection:text-[#0F172A]"
      >
        <WorkspaceProvider>
          <OMSProvider>{children}</OMSProvider>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
