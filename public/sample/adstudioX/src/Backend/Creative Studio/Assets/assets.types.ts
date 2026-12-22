export type CreativeAssetKind = "image" | "video" | "gif";

export interface CreativeAssetItem {
  id: string;
  kind: CreativeAssetKind;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  previewUrl: string;
  width?: number;
  height?: number;
  aspectRatio?: number;
  createdAt: string;
}

