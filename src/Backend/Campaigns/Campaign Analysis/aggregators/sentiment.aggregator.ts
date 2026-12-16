import {
  truncateSnippet,
  type ClassifiedComment,
  type SentimentEngine,
} from "@/Backend/Campaigns/Sentiment";
import type {
  CampaignSentimentSummary,
  PostSentimentCounts,
  SentimentDayPoint,
  TopCommentSnippet,
} from "../analysis.types";

export interface AggregatedSentimentResult {
  summary: CampaignSentimentSummary;
  perPost: Map<string, PostSentimentCounts>;
}

export function aggregateSentiment(
  classified: ClassifiedComment[],
  engine: SentimentEngine
): AggregatedSentimentResult {
  let positive = 0;
  let neutral = 0;
  let negative = 0;

  const perPost = new Map<string, PostSentimentCounts>();
  const byDayMap = new Map<string, SentimentDayPoint>();

  for (const item of classified) {
    if (item.label === "positive") positive += 1;
    else if (item.label === "negative") negative += 1;
    else neutral += 1;

    const postEntry = perPost.get(item.postId) ?? {
      positive: 0,
      neutral: 0,
      negative: 0,
    };
    postEntry[item.label] += 1;
    perPost.set(item.postId, postEntry);

    if (item.publishedAt) {
      const day = item.publishedAt.slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        const dayEntry = byDayMap.get(day) ?? {
          date: day,
          positive: 0,
          neutral: 0,
          negative: 0,
        };
        dayEntry[item.label] += 1;
        byDayMap.set(day, dayEntry);
      }
    }
  }

  const byDay = Array.from(byDayMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const positiveRanked = classified
    .filter((c) => c.label === "positive" && c.redactedText.length > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map<TopCommentSnippet>((c) => ({
      text: truncateSnippet(c.redactedText, 160),
      postId: c.postId,
    }));

  const negativeRanked = classified
    .filter((c) => c.label === "negative" && c.redactedText.length > 0)
    .sort((a, b) => a.score - b.score)
    .slice(0, 5)
    .map<TopCommentSnippet>((c) => ({
      text: truncateSnippet(c.redactedText, 160),
      postId: c.postId,
    }));

  return {
    summary: {
      positive,
      neutral,
      negative,
      total: positive + neutral + negative,
      byDay,
      topPositive: positiveRanked,
      topNegative: negativeRanked,
      engine,
    },
    perPost,
  };
}

