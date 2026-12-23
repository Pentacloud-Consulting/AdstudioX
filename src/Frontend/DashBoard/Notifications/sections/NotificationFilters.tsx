"use client";

import React from "react";
import type { NotificationItem } from "@/Backend/Notifications/types";
import { NOTIFICATION_FILTERS, type NotificationFilterId } from "../constants";

interface NotificationFiltersProps {
  activeFilter: NotificationFilterId;
  items: NotificationItem[];
  onChange: (filter: NotificationFilterId) => void;
}

export default function NotificationFilters({
  activeFilter,
  items,
  onChange,
}: NotificationFiltersProps): React.ReactElement {
  return (
    <div className="flex flex-wrap gap-2">
      {NOTIFICATION_FILTERS.map((f) => {
        const count = items.filter(f.match).length;
        const active = activeFilter === f.id;
        return (
          <button
            key={f.id}
            type="button"
            onClick={() => onChange(f.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold border transition-colors cursor-pointer ${
              active
                ? "bg-[#141210] text-white border-[#141210]"
                : "bg-[#FFFBF7] text-stone-600 border-orange-200 hover:bg-orange-50"
            }`}
          >
            <span>{f.label}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                active ? "bg-white/20 text-white" : "bg-orange-100 text-[#EA580C]"
              }`}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

