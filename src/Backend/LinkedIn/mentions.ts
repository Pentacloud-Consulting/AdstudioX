export interface MentionCandidate {
  organizationId: string;
  urn: string;
  name: string;
  vanityName?: string | null;
  logoUrl?: string | null;
  source: "managed" | "session" | "lookup";
}

/**
 * Extracts a LinkedIn organization vanity name from either a full LinkedIn
 * company URL (e.g. https://www.linkedin.com/company/pentacloud-consulting/)
 * or a plain vanity slug (e.g. pentacloud-consulting).
 * Returns null if the input cannot be treated as a valid vanity slug.
 */
export function parseLinkedInCompanyVanityName(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Match linkedin.com/company/<slug> or linkedin.com/school/<slug>
  const urlMatch = trimmed.match(
    /(?:https?:\/\/)?(?:[\w-]+\.)?linkedin\.com\/(?:company|school)\/([A-Za-z0-9._-]+)(?:[/?#].*)?$/i
  );
  if (urlMatch?.[1]) {
    return urlMatch[1].toLowerCase();
  }

  // Plain slug (letters, digits, hyphens, underscores, dots; no spaces)
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{1,99}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }

  return null;
}

/**
 * Filters and deduplicates mention candidates in priority order:
 * 1) Managed Company Pages
 * 2) Mentions used earlier in this browser session
 * 3) Looked-up organizations
 */
export function filterMentionCandidates(
  candidates: MentionCandidate[],
  query: string
): MentionCandidate[] {
  const seen = new Set<string>();
  const q = query.trim().toLowerCase();
  const parsedSlug = parseLinkedInCompanyVanityName(query);

  const ordered: MentionCandidate[] = [];
  for (const item of candidates) {
    if (!item.urn || seen.has(item.urn)) continue;
    seen.add(item.urn);

    if (!q) {
      ordered.push(item);
      continue;
    }

    const nameMatch = item.name.toLowerCase().includes(q);
    const vanityMatch = item.vanityName
      ? item.vanityName.toLowerCase().includes(q) ||
        (parsedSlug !== null && item.vanityName.toLowerCase() === parsedSlug)
      : false;
    const idMatch = item.organizationId === q;

    if (nameMatch || vanityMatch || idMatch) {
      ordered.push(item);
    }
  }

  return ordered;
}

/**
 * Builds the LinkedIn Little Text Format mention token for an organization.
 */
export function formatOrganizationMentionToken(
  name: string,
  organizationId: string
): string {
  const cleanId = organizationId.replace(/^urn:li:organization:/, "").trim();
  const cleanName = name.replace(/[\[\]]/g, "").trim();
  return `@[${cleanName}](urn:li:organization:${cleanId})`;
}
