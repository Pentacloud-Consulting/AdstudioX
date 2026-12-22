"use client";

import React, { useState } from "react";
import {
  Bookmark,
  Globe,
  Heart,
  Layers,
  MessageCircle,
  MoreHorizontal,
  Share2,
  ThumbsUp,
  Video,
} from "lucide-react";

export type AdPreviewPlacement = "facebook" | "instagram" | "lead_form";
export type AdPlacementTarget = "facebook" | "instagram" | "both";
export type AdAspectRatioOption = "original" | "1:1" | "4:5" | "1.91:1" | "9:16";

interface MetaAdLivePreviewProps {
  defaultChannel?: "facebook" | "instagram" | "linkedin";
  placementTarget?: AdPlacementTarget;
  fbAspectRatio?: AdAspectRatioOption;
  igAspectRatio?: AdAspectRatioOption;
  pageName?: string;
  igHandle?: string;
  primaryText: string;
  headline: string;
  subtitle?: string;
  description?: string;
  ctaLabel: string;
  mediaPreviewUrl?: string;
  mediaKind?: "image" | "video" | "gif";
  formFields?: Array<{ key: string; label: string; required: boolean }>;
}

const RATIO_CSS: Record<Exclude<AdAspectRatioOption, "original">, string> = {
  "1:1": "1 / 1",
  "4:5": "4 / 5",
  "1.91:1": "1.91 / 1",
  "9:16": "9 / 16",
};

const RATIO_LABEL: Record<AdAspectRatioOption, string> = {
  original: "Original",
  "1:1": "1:1 Square",
  "4:5": "4:5 Portrait",
  "1.91:1": "1.91:1 Landscape",
  "9:16": "9:16 Vertical",
};

export default function MetaAdLivePreview({
  defaultChannel = "facebook",
  placementTarget,
  fbAspectRatio = "original",
  igAspectRatio = "original",
  pageName = "Daily Finds Hub",
  igHandle = "@pihu.piyu_",
  primaryText,
  headline,
  subtitle,
  description,
  ctaLabel,
  mediaPreviewUrl,
  mediaKind,
  formFields = [],
}: MetaAdLivePreviewProps) {
  const [userTab, setUserTab] = useState<AdPreviewPlacement>(
    placementTarget === "instagram"
      ? "instagram"
      : placementTarget === "facebook"
      ? "facebook"
      : defaultChannel === "instagram"
      ? "instagram"
      : "facebook"
  );

  const placement: AdPreviewPlacement =
    placementTarget === "instagram" && userTab === "facebook"
      ? "instagram"
      : placementTarget === "facebook" && userTab === "instagram"
      ? "facebook"
      : userTab;

  const safeCopy =
    primaryText.trim() ||
    "Your primary ad caption appears here so people see your offer before clicking.";
  const safeTitle = headline.trim() || "Your Paid Ad Title / Headline";
  const safeSubtitle =
    subtitle?.trim() || "Fast 30-second inquiry · Limited spots available";
  const safeCta = ctaLabel.trim() || "Sign Up";

  const activeRatio: AdAspectRatioOption =
    placement === "instagram" ? igAspectRatio : fbAspectRatio;

  const renderMediaFrame = (
    ratio: AdAspectRatioOption,
    options?: { leadFormBanner?: boolean }
  ) => {
    const isOriginal = ratio === "original";
    const isTall = ratio === "9:16";
    const cssRatio = !isOriginal ? RATIO_CSS[ratio] : undefined;

    if (!mediaPreviewUrl) {
      return (
        <div
          style={!isOriginal ? { aspectRatio: cssRatio } : undefined}
          className={`${
            isOriginal ? "aspect-[16/10]" : ""
          } w-full ${
            isTall ? "max-w-[230px] mx-auto my-2 rounded-xl overflow-hidden" : ""
          } bg-gradient-to-br from-[#FFF9F4] to-orange-100/70 flex flex-col items-center justify-center gap-2.5 text-stone-400 px-6 py-8 text-center`}
        >
          <Video className="w-7 h-7 text-[#EA580C]/75" />
          <span className="text-[11px] leading-relaxed font-medium text-stone-500 max-w-[240px]">
            Upload a Video or Image on the left to preview your live Ad creative
          </span>
        </div>
      );
    }

    if (mediaKind === "video") {
      return (
        <div
          style={!isOriginal ? { aspectRatio: cssRatio } : undefined}
          className={`w-full bg-[#141210] flex items-center justify-center overflow-hidden ${
            isTall ? "max-w-[240px] mx-auto" : ""
          } ${isOriginal ? "max-h-[340px]" : "max-h-[380px]"}`}
        >
          <video
            key={mediaPreviewUrl}
            src={mediaPreviewUrl}
            controls
            playsInline
            muted
            className={`w-full h-full ${
              isOriginal ? "max-h-[340px] object-contain" : "object-cover"
            }`}
          />
        </div>
      );
    }

    if (isOriginal || options?.leadFormBanner) {
      const useRatioStyle =
        options?.leadFormBanner && !isOriginal ? { aspectRatio: cssRatio } : undefined;
      return (
        <div
          style={useRatioStyle}
          className={`w-full bg-[#141210] flex items-center justify-center overflow-hidden ${
            options?.leadFormBanner ? "max-h-60" : "max-h-[360px]"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={mediaPreviewUrl}
            alt={safeTitle}
            className={`w-full ${
              options?.leadFormBanner
                ? isOriginal
                  ? "max-h-60 h-auto object-contain"
                  : "h-full object-cover object-top"
                : "max-h-[360px] h-auto object-contain"
            }`}
          />
        </div>
      );
    }

    return (
      <div
        style={{ aspectRatio: cssRatio }}
        className={`w-full bg-[#141210] overflow-hidden ${
          isTall ? "max-w-[240px] mx-auto" : ""
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={mediaPreviewUrl}
          alt={safeTitle}
          className="w-full h-full object-cover object-center"
        />
      </div>
    );
  };

  return (
    <div className="rounded-2xl bg-[#FFFBF7] border border-orange-200/80 p-5 space-y-4 text-xs shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#EA580C]">
            Live Ad Preview
          </span>
          {placement !== "lead_form" && (
            <span className="px-2 py-0.5 rounded-full bg-white border border-orange-200 text-[10px] font-semibold text-stone-600">
              {RATIO_LABEL[activeRatio]}
            </span>
          )}
        </div>

        <div className="inline-flex rounded-xl bg-white border border-orange-200 p-1 gap-1 text-[11px]">
          <button
            type="button"
            onClick={() => setUserTab("facebook")}
            className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
              placement === "facebook"
                ? "bg-[#1877F2] text-white shadow-xs"
                : "text-stone-600 hover:text-[#1877F2]"
            }`}
          >
            Facebook
          </button>
          <button
            type="button"
            onClick={() => setUserTab("instagram")}
            className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
              placement === "instagram"
                ? "bg-[#E1306C] text-white shadow-xs"
                : "text-stone-600 hover:text-[#E1306C]"
            }`}
          >
            Instagram
          </button>
          <button
            type="button"
            onClick={() => setUserTab("lead_form")}
            className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
              placement === "lead_form"
                ? "bg-[#EA580C] text-white shadow-xs"
                : "text-stone-600 hover:text-[#EA580C]"
            }`}
          >
            Lead Form
          </button>
        </div>
      </div>

      {placementTarget && (
        <div className="flex items-center justify-between rounded-xl bg-white border border-orange-100 px-3 py-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-stone-600">
            <Layers className="w-3.5 h-3.5 text-[#EA580C]" />
            Delivery Placement:
          </span>
          <span className="font-semibold text-[#141210]">
            {placementTarget === "both"
              ? "Facebook + Instagram (Both)"
              : placementTarget === "instagram"
              ? "Instagram Only"
              : "Facebook Only"}
          </span>
        </div>
      )}

      {placement === "facebook" && (
        <div className="rounded-2xl bg-white border border-stone-200/90 shadow-xs overflow-hidden">
          <div className="px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#1877F2]/10 text-[#1877F2] font-bold flex items-center justify-center text-xs shrink-0">
                {pageName.slice(0, 1).toUpperCase()}
              </div>
              <div className="space-y-0.5">
                <p className="font-semibold text-[#141210] leading-tight">
                  {pageName}
                </p>
                <p className="text-[10px] text-stone-500 flex items-center gap-1">
                  Sponsored · <Globe className="w-2.5 h-2.5" />
                </p>
              </div>
            </div>
            <MoreHorizontal className="w-4 h-4 text-stone-400" />
          </div>

          <p className="px-4 pb-3 text-xs leading-relaxed text-[#141210] whitespace-pre-wrap">
            {safeCopy}
          </p>

          <div className="bg-[#141210]">
            {renderMediaFrame(fbAspectRatio)}
          </div>

          <div className="bg-stone-50 border-t border-stone-200 px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-[10px] uppercase tracking-wider text-stone-500 truncate">
                ADSTUDIOX.COM · FORM
              </p>
              <p className="text-xs font-bold text-[#141210] line-clamp-1">
                {safeTitle}
              </p>
              <p className="text-[11px] text-stone-500 line-clamp-1">
                {safeSubtitle}
              </p>
            </div>
            <span className="px-3.5 py-2 rounded-lg bg-[#E4E6EB] text-[#141210] text-[11px] font-semibold shrink-0">
              {safeCta}
            </span>
          </div>

          <div className="border-t border-stone-200 px-4 py-2.5 flex items-center justify-around text-[11px] font-semibold text-stone-500">
            <span className="inline-flex items-center gap-1.5">
              <ThumbsUp className="w-3.5 h-3.5" /> Like
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5" /> Comment
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Share2 className="w-3.5 h-3.5" /> Share
            </span>
          </div>
        </div>
      )}

      {placement === "instagram" && (
        <div className="rounded-2xl bg-white border border-stone-200/90 shadow-xs overflow-hidden max-w-[360px] mx-auto">
          <div className="px-3.5 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 p-[1.5px] shrink-0">
                <div className="w-full h-full rounded-full bg-white flex items-center justify-center text-[10px] font-bold text-[#141210]">
                  {igHandle.replace("@", "").slice(0, 1).toUpperCase()}
                </div>
              </div>
              <div className="space-y-0.5">
                <p className="font-semibold text-[#141210] text-[11px] leading-tight">
                  {igHandle}
                </p>
                <p className="text-[10px] text-stone-500">Sponsored</p>
              </div>
            </div>
            <MoreHorizontal className="w-4 h-4 text-stone-400" />
          </div>

          <div className="bg-[#141210]">
            {renderMediaFrame(igAspectRatio)}
          </div>

          <div className="bg-[#FFF9F4] border-b border-orange-100 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-semibold text-[#EA580C] line-clamp-1">
                {safeTitle}
              </p>
              <p className="text-[10px] text-stone-500 line-clamp-2 leading-snug">
                {safeSubtitle}
              </p>
            </div>
            <span className="px-3 py-1.5 rounded-lg bg-[#EA580C] text-white text-[10px] font-semibold shrink-0">
              {safeCta}
            </span>
          </div>

          <div className="px-3.5 pt-2.5 flex items-center justify-between text-stone-700">
            <div className="flex items-center gap-3.5">
              <Heart className="w-4 h-4" />
              <MessageCircle className="w-4 h-4" />
              <Share2 className="w-4 h-4" />
            </div>
            <Bookmark className="w-4 h-4" />
          </div>

          <p className="px-3.5 py-2.5 text-[11px] leading-relaxed text-[#141210]">
            <strong className="mr-1.5">{igHandle.replace("@", "")}</strong>
            <span className="text-stone-700 whitespace-pre-wrap">
              {safeCopy}
            </span>
          </p>
        </div>
      )}

      {placement === "lead_form" && (
        <div className="rounded-2xl bg-white border border-orange-200/90 shadow-xs overflow-hidden">
          <div className="bg-[#141210]">
            {renderMediaFrame(fbAspectRatio, { leadFormBanner: true })}
          </div>
          <div className="p-4 sm:p-5 space-y-3.5">
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-[#141210] leading-snug">
                {safeTitle}
              </h4>
              {safeSubtitle && (
                <p className="text-[11px] font-medium text-[#EA580C]">
                  {safeSubtitle}
                </p>
              )}
              {description?.trim() && (
                <p className="text-[11px] text-stone-600 leading-relaxed pt-0.5">
                  {description}
                </p>
              )}
            </div>

            <div className="space-y-2 pt-0.5">
              {(formFields.length > 0
                ? formFields
                : [
                    { key: "full_name", label: "Full Name", required: true },
                    { key: "email", label: "Email Address", required: true },
                    { key: "phone", label: "Phone / WhatsApp", required: true },
                  ]
              ).map((f) => (
                <div
                  key={f.key}
                  className="rounded-xl bg-[#FFFBF7] border border-orange-200/80 px-3 py-2 text-[11px] text-stone-400"
                >
                  {f.label} {f.required ? "*" : ""}
                </div>
              ))}
            </div>

            <div className="w-full rounded-xl bg-gradient-to-r from-[#EA580C] to-[#F97316] text-white text-center py-2.5 text-xs font-semibold shadow-xs">
              {safeCta}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
