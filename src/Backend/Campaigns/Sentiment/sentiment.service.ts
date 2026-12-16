import {
  classifyBatchWithLlm,
  resolveSentimentLlmConfig,
} from "./providers/llm.provider";
import {
  classifyBatchRuleBased,
  classifySingleRuleBased,
} from "./providers/rule-based.provider";
import { redactCommentText } from "./redact";
import type {
  ClassifiedComment,
  RawCommentForSentiment,
  SentimentEngine,
} from "./sentiment.types";

const BATCH_SIZE = 50;
const CONCURRENCY = 3;

export async function classifyComments(
  comments: RawCommentForSentiment[]
): Promise<{ classified: ClassifiedComment[]; engine: SentimentEngine }> {
  const llmAvailable = Boolean(resolveSentimentLlmConfig());
  if (comments.length === 0) {
    return {
      classified: [],
      engine: llmAvailable ? "llm" : "rule-based",
    };
  }

  // Always redact PII before any provider sees the text
  const redactedList = comments.map((c) => ({
    id: c.id,
    postId: c.postId,
    publishedAt: c.publishedAt,
    redactedText: redactCommentText(c.text),
  }));

  const batches: Array<Array<{ id: string; text: string }>> = [];
  for (let i = 0; i < redactedList.length; i += BATCH_SIZE) {
    batches.push(
      redactedList.slice(i, i + BATCH_SIZE).map((item) => ({
        id: item.id,
        text: item.redactedText,
      }))
    );
  }

  const labelMap = new Map<
    string,
    { label: ClassifiedComment["label"]; score: number }
  >();
  let usedLlm = false;

  // Run batches with max concurrency 3
  let nextIdx = 0;
  const workers = Array.from(
    { length: Math.min(CONCURRENCY, batches.length) },
    async () => {
      while (nextIdx < batches.length) {
        const currentIdx = nextIdx++;
        const batch = batches[currentIdx];

        if (llmAvailable) {
          const llmRes = await classifyBatchWithLlm(batch);
          if (llmRes) {
            usedLlm = true;
            for (const row of llmRes) {
              labelMap.set(row.id, { label: row.label, score: row.score });
            }
            // Any missing IDs in partial LLM output fall back to rule-based
            for (const item of batch) {
              if (!labelMap.has(item.id)) {
                labelMap.set(item.id, classifySingleRuleBased(item.text));
              }
            }
            continue;
          }
        }

        const fallback = classifyBatchRuleBased(batch);
        for (const row of fallback) {
          labelMap.set(row.id, { label: row.label, score: row.score });
        }
      }
    }
  );

  await Promise.all(workers);

  const classified: ClassifiedComment[] = redactedList.map((item) => {
    const res =
      labelMap.get(item.id) ?? classifySingleRuleBased(item.redactedText);
    return {
      id: item.id,
      postId: item.postId,
      redactedText: item.redactedText,
      label: res.label,
      score: res.score,
      publishedAt: item.publishedAt,
    };
  });

  return {
    classified,
    engine: usedLlm ? "llm" : "rule-based",
  };
}

