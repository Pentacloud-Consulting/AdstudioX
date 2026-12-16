/**
 * Redacts PII from raw social comment text BEFORE any classification or snippet display.
 * Removes URLs, email addresses, @mentions/usernames, and phone numbers.
 * Never logs or persists raw text.
 */

const URL_REGEX = /\b(?:https?:\/\/|www\.)\S+/gi;
const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const MENTION_REGEX = /(?:^|(?<=\s))@[A-Za-z0-9._]{1,40}\b/g;
// Matches international, Indian (+91 98765 43210), US ((555) 123-4567), and contiguous 10-13 digit phone numbers
const PHONE_REGEX =
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,6}\b|\b\d{10,13}\b/g;

export function redactCommentText(rawText: string): string {
  if (!rawText) return "";

  return rawText
    .replace(URL_REGEX, "")
    .replace(EMAIL_REGEX, "")
    .replace(MENTION_REGEX, "")
    .replace(PHONE_REGEX, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function truncateSnippet(redactedText: string, maxChars = 160): string {
  const clean = redactedText.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars - 1).trimEnd()}…`;
}

