import type { SentimentLabel } from "../sentiment.types";

export type ConfiguredLlmProvider = "gemini" | "openai";

interface LlmConfig {
  provider: ConfiguredLlmProvider;
  apiKey: string;
  model: string;
}

export function resolveSentimentLlmConfig(): LlmConfig | null {
  const explicit = process.env.SENTIMENT_LLM_PROVIDER?.trim().toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  const customModel = process.env.SENTIMENT_LLM_MODEL?.trim();

  if (explicit === "openai" && openaiKey) {
    return {
      provider: "openai",
      apiKey: openaiKey,
      model: customModel || "gpt-4o-mini",
    };
  }
  if (explicit === "gemini" && geminiKey) {
    return {
      provider: "gemini",
      apiKey: geminiKey,
      model: customModel || "gemini-2.0-flash",
    };
  }
  if (!explicit) {
    if (geminiKey) {
      return {
        provider: "gemini",
        apiKey: geminiKey,
        model: customModel || "gemini-2.0-flash",
      };
    }
    if (openaiKey) {
      return {
        provider: "openai",
        apiKey: openaiKey,
        model: customModel || "gpt-4o-mini",
      };
    }
  }
  return null;
}

const SYSTEM_INSTRUCTION = `You are a multilingual social media comment sentiment classifier.
Classify each redacted comment into "positive", "neutral", or "negative" with a score from -1.0 to 1.0.
Understand English, Hindi, Urdu, Hinglish (Hindi/Urdu written in Roman letters, e.g. "mast hai", "bekar hai", "nhi acha laga"), emojis, slang, and sarcasm.
Return ONLY valid JSON with shape:
{"results":[{"id":"<same id>","label":"positive"|"neutral"|"negative","score":number}]}`;

function parseStrictJsonResults(
  raw: string,
  expectedIds: Set<string>
): Array<{ id: string; label: SentimentLabel; score: number }> | null {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(trimmed) as {
      results?: Array<{ id?: unknown; label?: unknown; score?: unknown }>;
    };
    if (!Array.isArray(parsed.results)) return null;

    const valid: Array<{ id: string; label: SentimentLabel; score: number }> = [];
    for (const row of parsed.results) {
      if (typeof row.id !== "string" || !expectedIds.has(row.id)) continue;
      const lbl = row.label;
      if (lbl !== "positive" && lbl !== "neutral" && lbl !== "negative") continue;
      const numScore = typeof row.score === "number" && Number.isFinite(row.score)
        ? Math.max(-1, Math.min(1, row.score))
        : lbl === "positive"
        ? 0.7
        : lbl === "negative"
        ? -0.7
        : 0;
      valid.push({ id: row.id, label: lbl, score: numScore });
    }
    return valid;
  } catch {
    return null;
  }
}

async function callLlmOnce(
  config: LlmConfig,
  batch: Array<{ id: string; text: string }>,
  timeoutMs: number
): Promise<Array<{ id: string; label: SentimentLabel; score: number }>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const userPayload = JSON.stringify({
      comments: batch.map((c) => ({ id: c.id, text: c.text.slice(0, 400) })),
    });

    let rawContent = "";

    if (config.provider === "gemini") {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        config.model
      )}:generateContent?key=${encodeURIComponent(config.apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: [{ role: "user", parts: [{ text: userPayload }] }],
          generationConfig: {
            temperature: 0,
            responseMimeType: "application/json",
          },
        }),
      });
      if (!res.ok) {
        throw new Error(`LLM HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      rawContent = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    } else {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: config.model,
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM_INSTRUCTION },
            { role: "user", content: userPayload },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`LLM HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawContent = data.choices?.[0]?.message?.content ?? "";
    }

    const expectedIds = new Set(batch.map((b) => b.id));
    const parsed = parseStrictJsonResults(rawContent, expectedIds);
    if (!parsed) {
      throw new Error("Invalid JSON from sentiment LLM");
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

export async function classifyBatchWithLlm(
  batch: Array<{ id: string; text: string }>,
  options?: { timeoutMs?: number; retries?: number }
): Promise<Array<{ id: string; label: SentimentLabel; score: number }> | null> {
  const config = resolveSentimentLlmConfig();
  if (!config) return null;

  const timeoutMs = options?.timeoutMs ?? 8000;
  const retries = options?.retries ?? 1;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await callLlmOnce(config, batch, timeoutMs);
    } catch {
      if (attempt === retries) {
        return null;
      }
    }
  }
  return null;
}

