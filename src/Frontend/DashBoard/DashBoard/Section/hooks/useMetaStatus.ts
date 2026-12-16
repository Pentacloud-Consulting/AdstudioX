"use client";

import { useCallback, useEffect, useState } from "react";
import type { MetaConnectionState } from "../types";

export function useMetaStatus(enabled: boolean) {
  const [metaState, setMetaState] = useState<MetaConnectionState>({
    metaConnected: false,
    facebookConnected: false,
    instagramConnected: false,
  });

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    const loadStatus = () => {
      fetch("/api/integrations/meta/status", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              metaConnected?: boolean;
              facebookCount?: number;
              instagramCount?: number;
            } | null
          ) => {
            if (active && data) {
              const isMeta = Boolean(data.metaConnected);
              setMetaState({
                metaConnected: isMeta,
                facebookConnected: isMeta && (data.facebookCount ?? 0) > 0,
                instagramConnected: isMeta && (data.instagramCount ?? 0) > 0,
              });
            }
          }
        )
        .catch(() => {});
    };

    loadStatus();
    window.addEventListener("adstudiox:meta-status-changed", loadStatus);
    return () => {
      active = false;
      window.removeEventListener("adstudiox:meta-status-changed", loadStatus);
    };
  }, [enabled]);

  const handleMetaConnectionChange = useCallback((connected: boolean) => {
    setMetaState((prev) => {
      const nextFb = connected ? prev.facebookConnected : false;
      const nextIg = connected ? prev.instagramConnected : false;
      if (
        prev.metaConnected === connected &&
        prev.facebookConnected === nextFb &&
        prev.instagramConnected === nextIg
      ) {
        return prev;
      }
      return {
        ...prev,
        metaConnected: connected,
        facebookConnected: nextFb,
        instagramConnected: nextIg,
      };
    });
  }, []);

  return { metaState, handleMetaConnectionChange };
}

