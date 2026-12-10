import type { Metadata } from "next";
import PrivacySection from "@/Frontend/Contact/Section/Privacy";

export const metadata: Metadata = {
  title: "Privacy Policy | AdstudioX.com • Pentalcloud Consulting",
  description:
    "Zero-Retention, Bring Your Own Storage (BYOS) Privacy Policy for AdstudioX.com by Pentalcloud Consulting.",
};

export default function PrivacyPage() {
  return <PrivacySection />;
}
