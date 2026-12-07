"use client";

// Login social (Google / Apple) nas duas pontas:
//   web    → signInWithOAuth redireciona a própria aba (fluxo de sempre)
//   nativo → o provider NÃO pode abrir dentro do webview (Google devolve
//            "disallowed_useragent"; a Apple exige o fluxo no navegador do
//            sistema). Então pedimos a URL sem redirecionar
//            (skipBrowserRedirect) e mandamos pra casca (apps/mobile), que abre
//            numa sessão de login do sistema (ASWebAuthenticationSession /
//            Custom Tabs). O provider volta por io.nutrk.app://auth/callback?code=...
//            e a casca navega o webview pra /auth/callback?code=..., que troca o
//            code por sessão.
//
// Por que funciona com PKCE: quem chama signInWithOAuth é o client do
// webview, que grava o code_verifier em cookie de app.nutrk.io. A request do
// /auth/callback sai do MESMO webview, com o mesmo cookie jar — o server acha
// o verifier. O navegador do sistema nunca vê nem precisa desse cookie.

import { createClient } from "@/lib/supabase/client";
import { NATIVE_SCHEME, isNativeApp, postToNative } from "@/lib/native";

export type OAuthProvider = "google" | "apple";

export type OAuthOptions = {
  /** "pro" faz o callback mandar pra /pro/cadastro quando não há papel */
  flow?: "pro";
};

/** query string que o /auth/callback entende (flow) */
function callbackQuery({ flow }: OAuthOptions): string {
  return flow ? `?flow=${flow}` : "";
}

export function oauthRedirectTo(opts: OAuthOptions, native: boolean): string {
  const base = native
    ? `${NATIVE_SCHEME}://auth/callback`
    : `${window.location.origin}/auth/callback`;
  return base + callbackQuery(opts);
}

/**
 * Inicia o login social. Resolve com `{ error }` (mensagem pronta pra UI) ou
 * `{}` — no web a página já está saindo; no nativo o login abriu no navegador do
 * sistema e o retorno chega pelo deep link.
 */
export async function startOAuth(
  provider: OAuthProvider,
  opts: OAuthOptions = {},
): Promise<{ error?: string }> {
  const supabase = createClient();
  const native = isNativeApp();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: oauthRedirectTo(opts, native),
      skipBrowserRedirect: native,
    },
  });
  if (error) return { error: "não conseguimos iniciar o login. tenta de novo?" };

  if (native && data?.url && !postToNative({ type: "oauth", url: data.url })) {
    return { error: "não deu pra abrir o login agora. atualize o app e tente de novo." };
  }
  return {};
}
