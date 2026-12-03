import type { Metadata } from "next";
import ContactPage from "@/Frontend/Contact/Contact Page";

export const metadata: Metadata = {
  title: "Contact Us | adstudioX • Pentalcloud Consulting",
  description:
    "Connect with adstudioX by Pentalcloud Consulting for short-form cinema production, creator campaigns, and unified social growth.",
};

export default function ContactRoutePage() {
  return <ContactPage />;
}
