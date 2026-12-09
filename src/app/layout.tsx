import type { Metadata } from "next";
import { plusJakartaSans } from "@/Frontend/Components/Font Style";
import "./globals.css";

const FAVICON_PATH = "/images/Logo/adstudioX%20Favicon%20Logo.png";

export const metadata: Metadata = {
  title: "adstudioX | Pentalcloud Consulting",
  description:
    "adstudioX by Pentalcloud Consulting, a unified creative studio for short-form social cinema, creator campaigns, and channel orchestration.",
  icons: {
    icon: [{ url: FAVICON_PATH, type: "image/png" }],
    shortcut: [FAVICON_PATH],
    apple: [FAVICON_PATH],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${plusJakartaSans.className} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col font-sans bg-background text-foreground overflow-x-hidden selection:bg-orange-100 selection:text-orange-950"
      >
        {children}
      </body>
    </html>
  );
}
