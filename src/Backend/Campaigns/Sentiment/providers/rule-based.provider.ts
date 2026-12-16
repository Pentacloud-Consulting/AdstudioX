import type { SentimentLabel } from "../sentiment.types";

/**
 * Offline rule-based fallback sentiment classifier.
 * Lower accuracy (especially on sarcasm and complex Hinglish), used only when no LLM API key is configured.
 */

const POSITIVE_WORDS = new Set([
  "good",
  "great",
  "awesome",
  "amazing",
  "love",
  "loved",
  "nice",
  "best",
  "super",
  "superb",
  "helpful",
  "beautiful",
  "cute",
  "excellent",
  "perfect",
  "fantastic",
  "wow",
  "thanks",
  "thank",
  "congrats",
  "mast",
  "badiya",
  "badhiya",
  "shandar",
  "zabardast",
  "pyara",
  "acha",
  "accha",
  "achha",
  "sahi",
  "kamaal",
  "solid",
  "op",
  "fire",
]);

const NEGATIVE_WORDS = new Set([
  "bad",
  "worst",
  "hate",
  "terrible",
  "awful",
  "fake",
  "scam",
  "fraud",
  "poor",
  "useless",
  "waste",
  "boring",
  "ugly",
  "slow",
  "broken",
  "pathetic",
  "disappointed",
  "refund",
  "bekar",
  "bekaar",
  "bakwas",
  "bakwaas",
  "ghatiya",
  "kharab",
  "bura",
  "faltu",
  "jhoot",
  "galat",
]);

const POSITIVE_EMOJIS = [
  "❤️",
  "❤",
  "🔥",
  "😍",
  "🥰",
  "👏",
  "🙌",
  "👍",
  "✨",
  "💯",
  "😊",
  "😁",
  "🥳",
  "💖",
  "💕",
  "🤩",
];

const NEGATIVE_EMOJIS = [
  "😡",
  "🤬",
  "👎",
  "🤮",
  "🤢",
  "💩",
  "😠",
  "😤",
  "💔",
  "😒",
  "😞",
];

export function classifySingleRuleBased(redactedText: string): {
  label: SentimentLabel;
  score: number;
} {
  if (!redactedText.trim()) {
    return { label: "neutral", score: 0 };
  }

  let rawScore = 0;

  for (const emoji of POSITIVE_EMOJIS) {
    if (redactedText.includes(emoji)) rawScore += 1.2;
  }
  for (const emoji of NEGATIVE_EMOJIS) {
    if (redactedText.includes(emoji)) rawScore -= 1.2;
  }

  const tokens = redactedText
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const prev = i > 0 ? tokens[i - 1] : "";
    const negated =
      prev === "not" ||
      prev === "no" ||
      prev === "never" ||
      prev === "nahi" ||
      prev === "nhi" ||
      prev === "mat";

    if (POSITIVE_WORDS.has(token)) {
      rawScore += negated ? -1 : 1;
    } else if (NEGATIVE_WORDS.has(token)) {
      rawScore += negated ? 0.5 : -1;
    }
  }

  const clamped = Math.max(-1, Math.min(1, Number((rawScore / 3).toFixed(2))));
  if (clamped >= 0.2) return { label: "positive", score: clamped };
  if (clamped <= -0.2) return { label: "negative", score: clamped };
  return { label: "neutral", score: clamped };
}

export function classifyBatchRuleBased(
  batch: Array<{ id: string; text: string }>
): Array<{ id: string; label: SentimentLabel; score: number }> {
  return batch.map((item) => {
    const res = classifySingleRuleBased(item.text);
    return { id: item.id, label: res.label, score: res.score };
  });
}

