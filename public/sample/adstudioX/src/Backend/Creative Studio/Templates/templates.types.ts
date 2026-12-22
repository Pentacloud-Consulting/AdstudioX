export type CreativeChannel = "facebook" | "instagram" | "linkedin";

export interface AspectRatioPreset {
  id: string;
  channel: CreativeChannel;
  label: string;
  aspectRatio: string;
  dimensions: string;
  recommendedFor: string;
}

export const CHANNEL_ASPECT_PRESETS: AspectRatioPreset[] = [
  {
    id: "ig-square",
    channel: "instagram",
    label: "Instagram Square Feed",
    aspectRatio: "1:1",
    dimensions: "1080 × 1080",
    recommendedFor: "Carousel & Feed posts",
  },
  {
    id: "ig-portrait",
    channel: "instagram",
    label: "Instagram Portrait Feed",
    aspectRatio: "4:5",
    dimensions: "1080 × 1350",
    recommendedFor: "High-engagement Feed creatives",
  },
  {
    id: "ig-reels",
    channel: "instagram",
    label: "Instagram Reels & Story",
    aspectRatio: "9:16",
    dimensions: "1080 × 1920",
    recommendedFor: "Vertical Reels & Stories",
  },
  {
    id: "fb-landscape",
    channel: "facebook",
    label: "Facebook Link & Feed Ad",
    aspectRatio: "1.91:1",
    dimensions: "1200 × 628",
    recommendedFor: "Page link shares & conversion ads",
  },
  {
    id: "fb-square",
    channel: "facebook",
    label: "Facebook Square Post",
    aspectRatio: "1:1",
    dimensions: "1080 × 1080",
    recommendedFor: "Organic & boosted Page posts",
  },
  {
    id: "li-landscape",
    channel: "linkedin",
    label: "LinkedIn Single Image / Article",
    aspectRatio: "1.91:1",
    dimensions: "1200 × 627",
    recommendedFor: "Company Page updates & Sponsored Content",
  },
  {
    id: "li-square",
    channel: "linkedin",
    label: "LinkedIn Square Carousel",
    aspectRatio: "1:1",
    dimensions: "1080 × 1080",
    recommendedFor: "B2B thought-leadership & document cards",
  },
];

export interface CreativeTemplateRecord {
  id: string;
  workspaceId: string;
  name: string;
  channel: CreativeChannel;
  presetId: string;
  aspectRatio: string;
  dimensions: string;
  headline: string;
  bodyCopy: string;
  ctaLabel: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTemplateInput {
  workspaceId: string;
  storageOrgId: string;
  name: string;
  channel: CreativeChannel;
  presetId: string;
  headline: string;
  bodyCopy: string;
  ctaLabel: string;
}

