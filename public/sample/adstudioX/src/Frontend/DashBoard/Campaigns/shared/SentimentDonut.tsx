"use client";

import React from "react";

interface SentimentDonutProps {
  positive: number;
  neutral: number;
  negative: number;
  size?: number;
}

export default function SentimentDonut({
  positive,
  neutral,
  negative,
  size = 148,
}: SentimentDonutProps) {
  const total = positive + neutral + negative;
  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  const segments =
    total > 0
      ? [
          { key: "positive", val: positive, color: "#10B981" },
          { key: "neutral", val: neutral, color: "#A8A29E" },
          { key: "negative", val: negative, color: "#F43F5E" },
        ]
      : [];

  let currentOffset = 0;

  return (
    <div
      style={{ width: size, height: size }}
      className="relative shrink-0 flex items-center justify-center"
    >
      <svg viewBox="0 0 148 148" className="w-full h-full -rotate-90">
        <circle
          cx="74"
          cy="74"
          r={radius}
          fill="none"
          stroke="#FFF7ED"
          strokeWidth="16"
        />
        {segments.map((seg) => {
          const len = (seg.val / total) * circumference;
          const offset = currentOffset;
          currentOffset -= len;
          return (
            <circle
              key={seg.key}
              cx="74"
              cy="74"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth="16"
              strokeDasharray={`${len} ${circumference}`}
              strokeDashoffset={offset}
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-bold text-[#141210] tabular-nums">
          {total}
        </span>
        <span className="text-[10px] text-stone-500">Comments</span>
      </div>
    </div>
  );
}

