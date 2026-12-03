import type { Metadata } from "next";
import { plusJakartaSans } from "@/Frontend/Components/Font Style";
import "./globals.css";

export const metadata: Metadata = {
  title: "adstudioX | Digital Atelier & Cinema",
  description: "A premium creative studio for digital design, motion, and art direction.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${plusJakartaSans.className} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans bg-background text-foreground overflow-x-hidden selection:bg-orange-100 selection:text-orange-950">
        {children}
      </body>
    </html>
  );
}
