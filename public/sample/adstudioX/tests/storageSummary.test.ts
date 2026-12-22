import { describe, expect, it } from "vitest";
import { aggregateStorageSummary } from "@/Backend/Storage/core/summary.service";

describe("aggregateStorageSummary", () => {
  it("returns empty summary when no connector is connected and no events exist", () => {
    const result = aggregateStorageSummary({
      connected: false,
      provider: null,
      destinationMasked: null,
      mapping: {},
      status: "not_connected",
      lastVerifiedAt: null,
      days: 30,
      auditEvents: [],
      now: new Date("2026-12-16T12:00:00.000Z"),
    });

    expect(result.connected).toBe(false);
    expect(result.provider).toBeNull();
    expect(result.totals).toEqual({
      drafts: 0,
      sentiment: 0,
      reports: 0,
      total: 0,
    });
    expect(result.byDay).toEqual([]);
    expect(result.recent).toEqual([]);
    expect(result.activity).toEqual([]);
  });

  it("aggregates counts by kind, daily bars, and recent deliveries without payload leakage", () => {
    const now = new Date("2026-12-16T12:00:00.000Z");
    const result = aggregateStorageSummary({
      connected: true,
      provider: "mongodb",
      destinationMasked: "mongodb+srv://*** / byos_db",
      mapping: {
        drafts: "adstudiox_drafts",
        sentiment: "adstudiox_sentiment",
        reports: "adstudiox_reports",
      },
      status: "healthy",
      lastVerifiedAt: "2026-12-16T11:00:00.000Z",
      days: 30,
      now,
      auditEvents: [
        {
          id: "ev-1",
          action: "BYOS Write (draft)",
          status: "success",
          latencyMs: 42,
          createdAt: "2026-12-16T10:00:00.000Z",
          provider: "mongodb",
          metadata: { kind: "draft", count: 2 },
        },
        {
          id: "ev-2",
          action: "BYOS Write (sentiment)",
          status: "success",
          latencyMs: 31,
          createdAt: "2026-12-15T09:00:00.000Z",
          provider: "mongodb",
          metadata: { kind: "sentiment", count: 5 },
        },
        {
          id: "ev-3",
          action: "BYOS Write (report)",
          status: "failed",
          latencyMs: 120,
          createdAt: "2026-12-15T08:00:00.000Z",
          provider: "mongodb",
          metadata: { kind: "report", count: 1 },
          errorCode: "NO_CONNECTOR",
        },
        {
          id: "ev-4",
          action: "connect",
          status: "success",
          latencyMs: 18,
          createdAt: "2026-12-14T08:00:00.000Z",
          provider: "mongodb",
        },
        {
          id: "ev-old",
          action: "BYOS Write (draft)",
          status: "success",
          latencyMs: 25,
          createdAt: "2026-10-01T08:00:00.000Z",
          provider: "mongodb",
          metadata: { kind: "draft", count: 99 },
        },
      ],
    });

    expect(result.totals).toEqual({
      drafts: 2,
      sentiment: 5,
      reports: 0, // failed write is not counted in successful totals
      total: 7,
    });
    expect(result.byDay).toEqual([
      { date: "2026-12-15", count: 5 },
      { date: "2026-12-16", count: 2 },
    ]);
    expect(result.recent).toHaveLength(3);
    expect(result.recent[2].errorCode).toBe("NO_CONNECTOR");
    expect(result.activity.map((a) => a.action)).toContain("connect");

    // Zero-retention check: ensure no payload/secret keys exist on output
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("payload");
    expect(serialized).not.toContain("secretAccessKey");
    expect(serialized).not.toContain("refreshToken");
  });
});

