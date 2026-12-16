"use client";

import React from "react";
import SentimentTrend from "../../Campaign Analysis/sections/SentimentTrend";
import type { SentimentDayPoint } from "../../Campaign Analysis/types/analysis.types";

interface SentimentTrendChartProps {
  byDay: SentimentDayPoint[];
}

export default function SentimentTrendChart({
  byDay,
}: SentimentTrendChartProps) {
  return <SentimentTrend byDay={byDay} />;
}

