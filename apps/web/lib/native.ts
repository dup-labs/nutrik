// Ponte com o app nativo. O app nas lojas é uma casca Expo (apps/mobile) que
// abre app.nutrk.io num WebView — mesmo molde do pblshr. O site manda mensagens
// pela window.ReactNativeWebView.postMessage e recebe eventos `nutrk:*` na
// window (ver apps/mobile/src/app/index.tsx). Sem dependência de pacote nativo aqui.
// Só para client components. No server, use lib/native-server.ts.

export type Platform = "ios" | "android" | "web";

// Marca adicionada ao user-agent pela casca (apps/mobile/src/lib/config.ts →
// APP_UA_MARK): "NutrkApp/2 ios" | "NutrkApp/2 android".
export const NATIVE_UA = "NutrkApp";

// Scheme do deep link: io.nutrk.app://<path> abre /<path> dentro do app.
export const NATIVE_SCHEME = "io.nutrk.app";

/** mensagens que a casca entende */
export type NativeMessage =
  | { type: "haptic"; kind: "light" | "medium" | "success" | "warning" }
  | { type: "oauth"; url: string }
  | { type: "open"; url: string }
  | { type: "push"; ask: boolean };

type RNWebViewGlobal = { postMessage: (data: string) => void };

function rnWebView(): RNWebViewGlobal | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { ReactNativeWebView?: RNWebViewGlobal }).ReactNativeWebView;
}

export function getPlatform(): Platform {
  if (typeof navigator === "undefined" || !rnWebView()) return "web";
  const m = navigator.userAgent.match(new RegExp(`${NATIVE_UA}/\\d+ (ios|android)`));
  return (m?.[1] as Platform | undefined) ?? "web";
}

export function isNativeApp(): boolean {
  return getPlatform() !== "web";
}

export function isNativeIOS(): boolean {
  return getPlatform() === "ios";
}

/** manda uma mensagem pra casca; false fora do app */
export function postToNative(msg: NativeMessage): boolean {
  const rn = rnWebView();
  if (!rn || !isNativeApp()) return false;
  try {
    rn.postMessage(JSON.stringify(msg));
    return true;
  } catch {
    return false;
  }
}
