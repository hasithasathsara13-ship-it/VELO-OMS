import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { WorkspaceProvider } from "@/lib/workspace-context";
import { OMSProvider } from "@/lib/store";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  title: "Velo OMS — AI-Native Order Management for Sri Lanka",
  description:
    "End-to-end Sri Lankan e-commerce & social-commerce OMS synced in real time with Velo.ai WhatsApp automation.",
  icons: {
    icon: "/velo-icon.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`}>
      <body className="font-[family-name:var(--font-inter)] bg-[#F5F7FB] text-[#0F172A] antialiased selection:bg-[#DBEAFE] selection:text-[#0F172A]">
        <WorkspaceProvider>
          <OMSProvider>{children}</OMSProvider>
        </WorkspaceProvider>
      </body>
    </html>
  );
}
