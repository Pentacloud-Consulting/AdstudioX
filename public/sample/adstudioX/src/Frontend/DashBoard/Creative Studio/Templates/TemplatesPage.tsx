"use client";

import React, { useCallback, useEffect, useState } from "react";
import ChannelTabBar, {
  type ActiveChannelFilter,
  type ChannelConnectionFlags,
} from "@/Frontend/DashBoard/Components/ChannelTabBar";
import TemplatesHeader from "./sections/TemplatesHeader";
import TemplateBuilderForm, {
  type AspectPresetItem,
} from "./sections/TemplateBuilderForm";
import TemplatesList, { type TemplateViewItem } from "./sections/TemplatesList";

interface TemplatesPageProps {
  connected?: ChannelConnectionFlags;
}

export default function TemplatesPage({ connected }: TemplatesPageProps) {
  const [channel, setChannel] = useState<ActiveChannelFilter>("all");
  const [presets, setPresets] = useState<AspectPresetItem[]>([]);
  const [templates, setTemplates] = useState<TemplateViewItem[]>([]);
  const [storageConnected, setStorageConnected] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [formChannel, setFormChannel] = useState<
    "facebook" | "instagram" | "linkedin"
  >("instagram");
  const [presetId, setPresetId] = useState("ig-square");
  const [headline, setHeadline] = useState("");
  const [bodyCopy, setBodyCopy] = useState("");
  const [ctaLabel, setCtaLabel] = useState("Learn More");

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/creative/templates?channel=${channel}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        storageConnected?: boolean;
        presets?: AspectPresetItem[];
        templates?: TemplateViewItem[];
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not load templates.");
      }
      setStorageConnected(data.storageConnected !== false);
      setPresets(data.presets ?? []);
      setTemplates(data.templates ?? []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not load templates."
      );
    } finally {
      setLoading(false);
    }
  }, [channel]);

  useEffect(() => {
    let active = true;
    fetch(`/api/creative/templates?channel=${channel}`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then(
        (data: {
          ok?: boolean;
          error?: string;
          storageConnected?: boolean;
          presets?: AspectPresetItem[];
          templates?: TemplateViewItem[];
        }) => {
          if (!active) return;
          if (!data.ok) {
            setErrorMsg(data.error || "Could not load templates.");
            return;
          }
          setErrorMsg(null);
          setStorageConnected(data.storageConnected !== false);
          setPresets(data.presets ?? []);
          setTemplates(data.templates ?? []);
        }
      )
      .catch((err) => {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : "Could not load templates."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [channel]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/creative/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          channel: formChannel,
          presetId,
          headline,
          bodyCopy,
          ctaLabel,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not save template.");
      }
      setName("");
      setHeadline("");
      setBodyCopy("");
      await loadTemplates();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save template."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(
        `/api/creative/templates?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        await loadTemplates();
      }
    } catch {
      // keep UI responsive
    }
  };

  return (
    <section className="rounded-[24px] bg-white border border-orange-200/80 p-6 sm:p-8 shadow-[0_12px_36px_-18px_rgba(234,88,12,0.16)] space-y-6">
      <TemplatesHeader />

      <ChannelTabBar
        value={channel}
        onChange={setChannel}
        connected={connected}
      />

      {!loading && !storageConnected && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          MongoDB Storage is disconnected. Connect your MongoDB database under{" "}
          <strong>Storage → MongoDB</strong> to view or save Templates.
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMsg}
        </div>
      )}

      <TemplateBuilderForm
        presets={presets}
        name={name}
        formChannel={formChannel}
        presetId={presetId}
        headline={headline}
        bodyCopy={bodyCopy}
        ctaLabel={ctaLabel}
        saving={saving}
        onNameChange={setName}
        onChannelChange={setFormChannel}
        onPresetChange={setPresetId}
        onHeadlineChange={setHeadline}
        onBodyCopyChange={setBodyCopy}
        onCtaChange={setCtaLabel}
        onSubmit={handleSave}
      />

      <TemplatesList
        loading={loading}
        templates={templates}
        onDelete={(id) => void handleDelete(id)}
      />
    </section>
  );
}

