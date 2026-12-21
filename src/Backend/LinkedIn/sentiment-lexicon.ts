import type { LinkedInReactionType } from "./community";

/**
 * Editable word, phrase, emoji, negation, intensifier, and reaction tables
 * for rule-based LinkedIn comment & reaction sentiment analysis (v1).
 */

export const ENGLISH_POSITIVE_PHRASES: readonly string[] = [
  "well done",
  "great insights",
  "great insight",
  "great post",
  "love this",
  "thank you",
  "thanks for sharing",
  "spot on",
  "keep it up",
  "very helpful",
  "so helpful",
  "much needed",
  "well said",
  "great work",
];

export const ENGLISH_NEGATIVE_PHRASES: readonly string[] = [
  "not helpful",
  "waste of time",
  "makes no sense",
  "no sense",
  "not good",
  "very bad",
  "poor quality",
  "misleading post",
  "clickbait",
];

export const ENGLISH_POSITIVE_WORDS: readonly string[] = [
  "congratulations",
  "congrats",
  "helpful",
  "inspiring",
  "inspired",
  "insightful",
  "informative",
  "excellent",
  "amazing",
  "awesome",
  "brilliant",
  "fantastic",
  "wonderful",
  "impressive",
  "valuable",
  "useful",
  "kudos",
  "good",
  "great",
  "best",
  "love",
  "loved",
  "nice",
  "superb",
  "outstanding",
  "solid",
  "appreciate",
  "appreciated",
  "thanks",
  "thankful",
  "agree",
  "agreed",
];

export const ENGLISH_NEGATIVE_WORDS: readonly string[] = [
  "disappointing",
  "disappointed",
  "misleading",
  "useless",
  "terrible",
  "horrible",
  "awful",
  "bad",
  "worst",
  "poor",
  "spam",
  "fake",
  "scam",
  "irrelevant",
  "wrong",
  "false",
  "frustrating",
  "broken",
  "boring",
  "pathetic",
  "confusing",
  "unhelpful",
  "trash",
  "garbage",
  "hate",
];

export const HINGLISH_POSITIVE_PHRASES: readonly string[] = [
  "bahut accha",
  "bahut achha",
  "bahut badhiya",
  "bahut badiya",
  "bahut shandaar",
  "kaafi accha",
  "ekdum mast",
];

export const HINGLISH_NEGATIVE_PHRASES: readonly string[] = [
  "bilkul bekar",
  "ekdum bakwas",
  "bahut bura",
  "sabse ghatiya",
  "samay barbaad",
];

export const HINGLISH_POSITIVE_WORDS: readonly string[] = [
  "accha",
  "achha",
  "badhiya",
  "badiya",
  "shandaar",
  "zabardast",
  "kamaal",
  "kamal",
  "lajawab",
  "mast",
  "shukriya",
  "dhanyavad",
  "dhanyavaad",
  "umda",
  "sahi",
  "uttam",
  "pyaara",
  "behtareen",
];

export const HINGLISH_NEGATIVE_WORDS: readonly string[] = [
  "bekar",
  "bekaar",
  "bakwas",
  "bakwaas",
  "ghatiya",
  "bura",
  "faltu",
  "galat",
  "dhokha",
  "wahiyat",
  "nakli",
  "jhooth",
  "jhoot",
  "kharab",
  "kharaab",
  "barbaad",
];

export const DEVANAGARI_POSITIVE_WORDS: readonly string[] = [
  "अच्छा",
  "अच्छी",
  "बढ़िया",
  "शानदार",
  "ज़बरदस्त",
  "जबरदस्त",
  "कमाल",
  "लाजवाब",
  "मस्त",
  "शुक्रिया",
  "धन्यवाद",
  "उत्तम",
  "सही",
  "बेहतरीन",
];

export const DEVANAGARI_NEGATIVE_WORDS: readonly string[] = [
  "बेकार",
  "बकवास",
  "घटिया",
  "बुरा",
  "बुरी",
  "फालतू",
  "गलत",
  "धोखा",
  "खराब",
  "वाहियात",
  "नकली",
  "झूठ",
];

export const NEGATION_WORDS: readonly string[] = [
  // English
  "not",
  "no",
  "never",
  "hardly",
  "barely",
  "neither",
  "nor",
  "isnt",
  "arent",
  "wasnt",
  "werent",
  "dont",
  "doesnt",
  "didnt",
  "cant",
  "couldnt",
  "wouldnt",
  "shouldnt",
  "wont",
  // Hinglish
  "nahi",
  "nahin",
  "nhi",
  "na",
  "mat",
  // Devanagari
  "नहीं",
  "नही",
  "ना",
  "मत",
];

/**
 * Negators that follow the word they negate (Hindi/Hinglish word order: "accha nahi",
 * "अच्छा नहीं"). English negators only look backwards, so "good, not bad" stays positive.
 * "na"/"ना" are left out because they are often a tag ("badhiya na" = "great, right?").
 */
export const TRAILING_NEGATION_WORDS: readonly string[] = [
  "nahi",
  "nahin",
  "nhi",
  "नहीं",
  "नही",
];

/**
 * Words allowed between a leading negator and the word it negates ("not very good",
 * "not that helpful"). Without one of these, only the word right after a negator is
 * flipped, so "no doubt, great post" stays positive.
 */
export const NEGATION_BRIDGE_WORDS: readonly string[] = [
  "that",
  "very",
  "so",
  "too",
  "really",
  "quite",
  "bahut",
  "bohot",
  "zyada",
  "itna",
  "bhi",
  "बहुत",
  "इतना",
  "भी",
];

export const INTENSIFIER_WORDS: readonly string[] = [
  // English
  "very",
  "really",
  "extremely",
  "super",
  "so",
  "too",
  "truly",
  "highly",
  "totally",
  "absolutely",
  "quite",
  "deeply",
  // Hinglish
  "bahut",
  "bohot",
  "bhot",
  "kaafi",
  "bilkul",
  "ekdum",
  "zyada",
  // Devanagari
  "बहुत",
  "काफी",
  "बिल्कुल",
  "एकदम",
  "ज़्यादा",
];

export const POSITIVE_EMOJIS: readonly string[] = [
  "👍",
  "👏",
  "🎉",
  "🥳",
  "❤️",
  "❤",
  "🧡",
  "💛",
  "💚",
  "💙",
  "💜",
  "🔥",
  "💯",
  "😊",
  "😁",
  "😄",
  "🙌",
  "🚀",
  "💡",
  "⭐",
  "🌟",
  "✨",
  "🫶",
  "🙏",
  "💪",
];

export const NEGATIVE_EMOJIS: readonly string[] = [
  "👎",
  "😡",
  "😠",
  "🤬",
  "😢",
  "😭",
  "😞",
  "😔",
  "😒",
  "🤮",
  "🤢",
  "💔",
  "😤",
  "🙄",
  "💩",
];

/**
 * Editable mapping from LinkedIn reaction types to sentiment signal.
 * All LinkedIn reactions (LIKE, PRAISE, APPRECIATION, EMPATHY, INTEREST, ENTERTAINMENT)
 * are positive signals, so they are reported SEPARATELY from comment sentiment and
 * given a small weight (`REACTION_OVERALL_WEIGHT`) when computing the overall mood label.
 */
export const REACTION_SENTIMENT_TABLE: Record<
  Exclude<LinkedInReactionType, "MAYBE">,
  { label: string; signal: number }
> = {
  LIKE: { label: "Like", signal: 1 },
  PRAISE: { label: "Celebrate", signal: 1 },
  APPRECIATION: { label: "Support", signal: 1 },
  EMPATHY: { label: "Love", signal: 1 },
  INTEREST: { label: "Insightful", signal: 1 },
  ENTERTAINMENT: { label: "Funny", signal: 1 },
};

/** Largest shift reactions can add to the comment score (-1..1) when computing overall mood. */
export const REACTION_OVERALL_WEIGHT = 0.25;

/**
 * Reaction count that gives half of REACTION_OVERALL_WEIGHT. The boost grows with volume
 * (count / (count + saturation)), so a single like barely moves the mood.
 */
export const REACTION_SATURATION = 20;
