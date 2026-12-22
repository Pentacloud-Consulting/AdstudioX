import React from "react";
import { Plus_Jakarta_Sans } from "next/font/google";

/**
 * Modern SaaS Typography Preset
 * Heading: Plus Jakarta Sans
 * Body:    Plus Jakarta Sans
 */
export const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  style: ["normal", "italic"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const FONT_STYLE_CONFIG = {
  style: "Modern SaaS",
  heading: "Plus Jakarta Sans",
  body: "Plus Jakarta Sans",
  className: plusJakartaSans.className,
  variable: plusJakartaSans.variable,
} as const;

interface FontStyleProps {
  children: React.ReactNode;
  className?: string;
}

export default function FontStyle({
  children,
  className = "",
}: FontStyleProps) {
  return (
    <div
      style={{ fontFamily: plusJakartaSans.style.fontFamily }}
      className={`${plusJakartaSans.variable} ${plusJakartaSans.className} antialiased [&_code]:[font-family:inherit] [&_code]:!text-stone-800 [&_code]:font-medium ${className}`}
    >
      {children}
    </div>
  );
}
