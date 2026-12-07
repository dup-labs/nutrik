"use client";

import { useEffect } from "react";
import { getPlatform, postToNative } from "@/lib/native";
import { registerDevice } from "@/lib/push/actions";
import { rememberDeviceToken } from "@/lib/push/device";

const SEEN_KEY = "nutrk.push.seen";
// 1º acesso: espera um tempo antes de pedir (não no primeiro frame);
// nos seguintes, o usuário já conhece o app e pedimos logo.
const FIRST_RUN_DELAY_MS = 45_000;
const RETURNING_DELAY_MS = 4_000;

function readSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // storage bloqueado: sem problema, só perde o "já conhece o app"
  }
}

/**
 * Registra o aparelho pra push dentro do app nativo. Fora do app (web) não
 * faz nada. Montado nos layouts autenticados, então só roda depois do login.
 * A casca (apps/mobile) pede a permissão e devolve o token da Expo no evento
 * `nutrk:push-token`; o toque na notificação é tratado lá também. Quem negou
 * a permissão nunca é incomodado de novo (o sistema não deixa perguntar).
 */
export function PushRegistrar() {
  useEffect(() => {
    const platform = getPlatform();
    if (platform === "web") return;

    const onToken = (e: Event) => {
      const detail = (e as CustomEvent<{ token?: string; platform?: string }>).detail;
      if (!detail?.token || (detail.platform !== "ios" && detail.platform !== "android")) return;
      rememberDeviceToken(detail.token);
      void registerDevice(detail.token, detail.platform);
    };
    window.addEventListener("nutrk:push-token", onToken);

    // já concedida: só renova o token e o last_seen_at
    postToNative({ type: "push", ask: false });

    // ainda não perguntamos: pede num momento razoável, não no primeiro frame
    const delay = readSeen() ? RETURNING_DELAY_MS : FIRST_RUN_DELAY_MS;
    markSeen();
    const timer = setTimeout(() => postToNative({ type: "push", ask: true }), delay);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("nutrk:push-token", onToken);
    };
  }, []);

  return null;
}
