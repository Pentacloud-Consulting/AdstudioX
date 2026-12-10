import type { Metadata } from "next";
import TermsSection from "@/Frontend/Contact/Section/Terms ";

export const metadata: Metadata = {
  title: "Terms of Service | AdstudioX.com • Pentalcloud Consulting",
  description:
    "Terms of Service for AdstudioX.com, operated by Pentalcloud Consulting, including the Bring Your Own Storage (BYOS) model.",
};

export default function TermsPage() {
  return <TermsSection />;
}
