import type { Metadata } from "next";
import DataDeletionSection from "@/Frontend/Contact/Section/Data Deletion";

export const metadata: Metadata = {
  title: "User Data Deletion Instructions | AdstudioX.com • Pentalcloud Consulting",
  description:
    "Step-by-step instructions to disconnect integrations, revoke social permissions, and request workspace deletion on AdstudioX.com.",
};

export default function DataDeletionPage() {
  return <DataDeletionSection />;
}
