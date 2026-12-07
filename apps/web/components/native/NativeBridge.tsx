"use client";

import { useEffect } from "react";
import { getPlatform, isNativeApp, postToNative } from "@/lib/native";

// Hosts que ficam dentro do app (o site, dev, auth). O resto abre no navegador
// do sistema. Deep links, botão voltar, status bar e abertura ficam na casca
// (apps/mobile/src/app/index.tsx).
const INTERNAL_HOSTS = ["app.nutrk.io", "localhost", "127.0.0.1", "10.0.2.2"];

function isInternalHost(host: string): boolean {
  return (
    host === window.location.host ||
    INTERNAL_HOSTS.includes(host.split(":")[0]) ||
    host.endsWith(".supabase.co")
  );
}

// Classes de CSS do app e links externos. Não renderiza nada; no-op na web.
export function NativeBridge() {
  useEffect(() => {
    if (!isNativeApp()) return;

    const platform = getPlatform();
    document.documentElement.classList.add("is-native", `is-${platform}`);

    // links externos e target=_blank
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href) return;
      let url: URL;
      try {
        url = new URL(a.href, window.location.href);
      } catch {
        return;
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") return; // mailto:, tel:
      const external = !isInternalHost(url.host);
      if (!external && a.target !== "_blank") return;
      e.preventDefault();
      if (external) postToNative({ type: "open", url: url.href });
      else window.location.assign(url.href); // _blank interno: mesma janela
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return null;
}
