import React from "react";
import type { Metadata } from "next";
import PublisherWorkspace from "@/Frontend/DashBoard/Publisher/PublisherWorkspace";

export const metadata: Metadata = {
  title: "Unified Publisher | adstudioX • Pentalcloud Consulting",
  description:
    "Compose, preview, and publish posts across connected Facebook Pages and Instagram Professional accounts.",
};

export default function PublisherPage() {
  return <PublisherWorkspace />;
}