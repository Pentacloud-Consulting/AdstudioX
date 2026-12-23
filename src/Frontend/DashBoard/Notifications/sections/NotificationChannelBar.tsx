"use client";

import React from "react";
import type { NotificationChannelStatus } from "@/Backend/Notifications/types";
import { HEALTH_META, PLATFORM_META, channelTitle } from "../constants";

interface NotificationChannelBarProps {
  channels: NotificationChannelStatus[];
  warnings: string[];
  now: number;
}

export default function NotificationChannelBar({
  channels,
  warnings,
  now,
}: NotificationChannelBarProps): React.ReactElement | null {
  if (channels.length === 0 && warnings.length === 0) return null;

  return (
    <div className="space-y-2.5">
      {channels.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {channels.map((c) => {
            const p = PLATFORM_META[c.platform];
            const h = HEALTH_META[c.health];
            return (
              <div
                key={c.platform}
                title={channelTitle(c, now)}
                className="inline-flex items-center gap-2 rounded-xl border border-orange-200/80 bg-[#FFFBF7] px-3 py-1.5 text-xs"
              >
                <span className={`w-2 h-2 rounded-full ${h.dot}`} />
                <span className="font-semibold text-[#141210]">{p.label}</span>
                <span className="text-[11px] text-stone-500">{h.label}</span>
              </div>
            );
          })}
        </div>
      )}

      {channels.map((c) =>
        c.notice ? (
          <div
            key={`${c.platform}-notice`}
            className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs text-amber-900"
          >
            <strong>{PLATFORM_META[c.platform].label}:</strong> {c.notice}
          </div>
        ) : null
      )}

      {warnings.map((w, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-orange-200 bg-[#FFF9F4] px-3.5 py-2 text-xs text-stone-700"
        >
          {w}
        </div>
      ))}
    </div>
  );
}

