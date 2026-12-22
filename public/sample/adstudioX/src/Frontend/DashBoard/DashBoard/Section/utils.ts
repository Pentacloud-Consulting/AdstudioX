export const GUARDED_COMPANY_AD_ACCOUNT_NAME = "Pentacloud Consulting";

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(Math.round(value));
}

export function mapAudienceErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  return "Unable to load or update Matched Audience.";
}

export function mapReportingErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  return "Unable to load reporting data.";
}

export const CHANNEL_META: Record<
  string,
  { title: string; apiNote: string; description: string }
> = {
  fb: {
    title: "Facebook Pages & Ads",
    apiNote: "Meta Graph API v27.0",
    description:
      "Manage page publishing, reels distribution, live comment sentiment, and custom audience sync.",
  },
  instagram: {
    title: "Instagram Business",
    apiNote: "Instagram Graph API v27.0",
    description:
      "Schedule carousel drops and Reels, pull viewer retention insights, and monitor post comments.",
  },
  linkedin: {
    title: "LinkedIn Campaign Manager",
    apiNote: "LinkedIn Advertising API",
    description:
      "Manage advertising accounts, build Matched Audiences, and export campaign analytics.",
  },
  tiktok: {
    title: "TikTok Creator & Business",
    apiNote: "TikTok Content Posting API",
    description:
      "Coordinate creator video drops and pull short-form hook and watch-through retention.",
  },
  snapchat: {
    title: "Snapchat Public Profile & Ads",
    apiNote: "Snap Marketing API",
    description:
      "Sync vertical story creatives and monitor audience engagement metrics across feeds.",
  },
  "google-ads": {
    title: "Google Ads & YouTube",
    apiNote: "Google Ads API",
    description:
      "Track paid search, YouTube Shorts campaigns, and consolidated ROAS attribution.",
  },
};
