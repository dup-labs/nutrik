import { EXPO_PUSH_URL } from "./config";
import type { PushMessage, SendResult } from "./types";

// A Expo aceita até 100 mensagens por chamada.
const CHUNK = 100;

interface Ticket {
  status: "ok" | "error";
  details?: { error?: string };
}

/** Envia pra tokens da Expo. Token que a Expo recusa de vez volta em `invalid`. */
export async function sendExpo(tokens: string[], msg: PushMessage): Promise<SendResult> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;

  let sent = 0;
  const invalid: string[] = [];
  for (let i = 0; i < tokens.length; i += CHUNK) {
    const batch = tokens.slice(i, i + CHUNK);
    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(
        batch.map((to) => ({
          to,
          title: msg.title,
          body: msg.body.slice(0, 180),
          data: { url: msg.url },
          sound: "default",
        })),
      ),
    });
    if (!res.ok) {
      console.error("[push] expo respondeu", res.status, await res.text().catch(() => ""));
      continue;
    }
    const json = (await res.json().catch(() => null)) as { data?: Ticket[] } | null;
    (json?.data ?? []).forEach((t, idx) => {
      if (t.status === "ok") sent++;
      else if (t.details?.error === "DeviceNotRegistered") invalid.push(batch[idx]);
    });
  }
  return { sent, invalid };
}
