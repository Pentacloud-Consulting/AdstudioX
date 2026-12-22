"use client";

import React from "react";
import { ExternalLink } from "lucide-react";
import type { CampaignPostSummary } from "../types/analysis.types";

interface PostsTableProps {
  channel: "facebook" | "instagram" | "linkedin";
  posts: CampaignPostSummary[];
}

function cell(v: number | null): string {
  return v === null || !Number.isFinite(v) ? "—" : v.toLocaleString();
}

export default function PostsTable({ channel, posts }: PostsTableProps) {
  if (posts.length === 0) return null;
  const likesHeader = channel === "facebook" ? "Reactions" : "Likes";

  return (
    <div className="rounded-2xl bg-white border border-orange-200/70 p-5 space-y-3">
      <h2 className="text-sm font-semibold text-[#141210]">
        Posts &amp; Reels in Campaign Window ({posts.length})
      </h2>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-orange-100 text-[11px] text-stone-500">
              <th className="py-2 pr-3 font-semibold">Post</th>
              <th className="py-2 pr-3 font-semibold">Type</th>
              <th className="py-2 pr-3 font-semibold">Published</th>
              <th className="py-2 pr-3 font-semibold">Reach</th>
              <th className="py-2 pr-3 font-semibold">Views</th>
              <th className="py-2 pr-3 font-semibold">{likesHeader}</th>
              <th className="py-2 pr-3 font-semibold">Comments</th>
              <th className="py-2 pr-3 font-semibold">Shares</th>
              <th className="py-2 pr-3 font-semibold">Saves</th>
              <th className="py-2 pr-3 font-semibold">Comment Sentiment</th>
              <th className="py-2 font-semibold">Link</th>
            </tr>
          </thead>
          <tbody>
            {posts.map((post) => {
              const sTotal =
                post.sentiment.positive +
                post.sentiment.neutral +
                post.sentiment.negative;
              const posPct =
                sTotal > 0 ? Math.round((post.sentiment.positive / sTotal) * 100) : 0;
              const neuPct =
                sTotal > 0 ? Math.round((post.sentiment.neutral / sTotal) * 100) : 0;
              const negPct = Math.max(0, 100 - posPct - neuPct);

              return (
                <tr
                  key={post.id}
                  className="border-b border-orange-50 last:border-0"
                >
                  <td className="py-2.5 pr-3 max-w-[220px] truncate font-medium text-[#141210]">
                    {post.captionPreview || "(No caption)"}
                  </td>
                  <td className="py-2.5 pr-3 uppercase text-[10px] font-semibold text-[#EA580C]">
                    {post.type}
                  </td>
                  <td className="py-2.5 pr-3 text-stone-500 whitespace-nowrap">
                    {new Date(post.publishedAt).toLocaleDateString()}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">
                    {cell(post.metrics.reach)}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">
                    {cell(post.metrics.views)}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">
                    {cell(post.metrics.likes)}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">
                    {cell(post.metrics.comments)}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">
                    {cell(post.metrics.shares)}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">
                    {cell(post.metrics.saves)}
                  </td>
                  <td className="py-2.5 pr-3 min-w-[110px]">
                    {sTotal === 0 ? (
                      <span className="text-stone-400">No comments</span>
                    ) : (
                      <div
                        title={`+${post.sentiment.positive} / ${post.sentiment.neutral} / -${post.sentiment.negative}`}
                        className="w-24 h-2 rounded-full overflow-hidden flex bg-stone-100"
                      >
                        <span
                          style={{ width: `${posPct}%` }}
                          className="bg-emerald-500"
                        />
                        <span
                          style={{ width: `${neuPct}%` }}
                          className="bg-stone-400"
                        />
                        <span
                          style={{ width: `${negPct}%` }}
                          className="bg-rose-500"
                        />
                      </div>
                    )}
                  </td>
                  <td className="py-2.5">
                    {post.permalink ? (
                      <a
                        href={post.permalink}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Open post on platform"
                        className="inline-flex items-center text-[#EA580C] hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

