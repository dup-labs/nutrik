import { postToNative } from "./native";

export type HapticKind = "light" | "medium" | "success" | "warning";

// Feedback tátil pela casca nativa. No-op na web e em qualquer falha (nunca quebra o fluxo).
export function haptic(kind: HapticKind = "light"): void {
  postToNative({ type: "haptic", kind });
}
