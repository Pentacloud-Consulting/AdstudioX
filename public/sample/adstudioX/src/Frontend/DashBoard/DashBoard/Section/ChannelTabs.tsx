"use client";

import React from "react";
import ChannelTabBar, {
  type ActiveChannelFilter,
  type ChannelConnectionFlags,
} from "@/Frontend/DashBoard/Components/ChannelTabBar";
import type { DashboardNavId } from "@/Frontend/DashBoard/Components/Side Bar";

interface ChannelTabsProps {
  value: ActiveChannelFilter;
  onChange: (channel: ActiveChannelFilter) => void;
  connected: ChannelConnectionFlags;
  onOpenIntegration: (navId: DashboardNavId) => void;
}

export default function ChannelTabs({
  value,
  onChange,
  connected,
  onOpenIntegration,
}: ChannelTabsProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <ChannelTabBar value={value} onChange={onChange} connected={connected} />
      {value !== "all" && (
        <button
          type="button"
          onClick={() =>
            onOpenIntegration(value === "facebook" ? "fb" : value)
          }
          className="text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
        >
          Open{" "}
          {value === "facebook"
            ? "Facebook"
            : value === "instagram"
            ? "Instagram"
            : "LinkedIn"}{" "}
          integration →
        </button>
      )}
    </div>
  );
}

