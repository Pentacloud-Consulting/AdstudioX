export type SentimentLabel = "positive" | "neutral" | "negative";

export type SentimentEngine = "llm" | "rule-based";

export interface RawCommentForSentiment {
  id: string;
  postId: string;
  text: string;
  publishedAt?: string;
}

export interface ClassifiedComment {
  id: string;
  postId: string;
  redactedText: string;
  label: SentimentLabel;
  score: number; // -1..1
  publishedAt?: string;
}

export interface BatchClassifyResult {
  items: Array<{
    id: string;
    label: SentimentLabel;
    score: number;
  }>;
  engine: SentimentEngine;
}

