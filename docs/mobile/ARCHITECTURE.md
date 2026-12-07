# nūtrk mobile — arquitetura e contrato

> Desde 2026-12-07 o app das lojas é uma **casca Expo** (mesmo molde do pblshr,
> `~/dup.lab/1-products/pblshr/app-mobile`). A casca Capacitor de outubro foi
> aposentada antes de ir pra loja. Mudou algo aqui, mude as duas pontas
> (`apps/mobile` e `apps/web`).

## Estratégia

O `apps/web` é Next.js 16 com SSR, server actions e sessão em cookie, então não
dá pra fazer export estático. O app é um **WebView que abre
`https://app.nutrk.io`**, com o que o navegador não faz bem por cima (abertura
com a marca, voltar, login social no navegador do sistema, push, tela sem
internet). Deploy na Vercel atualiza o app na hora; build nativo só quando
mudar algo nativo (ícone, permissão, lib nativa, `app.json`).

```
apps/mobile/                casca Expo SDK 58 + Expo Router (Node 22)
  app.json                  fonte da verdade do nativo (ios/ e android/ são gerados)
  src/app/index.tsx         o WebView e a ponte com o site
  src/lib/config.ts         URL, user-agent, scheme
  src/lib/push.ts           token de push da Expo
  plugins/withUploadSigning.js   assinatura Android pela chave em ~/.nutrk-keys
apps/web/                   o app de verdade, "native-aware"
  lib/native.ts             detecção + postToNative (client)
  lib/native-server.ts      plataforma pela requisição (server)
  components/native/        NativeBridge (classes, links externos) e PushRegistrar
```

## Constantes

| Coisa | Valor |
|---|---|
| bundle id / package | `io.nutrk.app` |
| Nome exibido | `nūtrk` |
| Time Apple | `MVK7V6WAN4` (o mesmo do m00d, polr e pblshr) |
| Expo/EAS | `@obrunodup/nutrk` (projectId `868638b9-9ac7-453e-b3f8-c2e8793e9bbe`) |
| Play Console | conta de organização dup.lab |
| URL carregada | `https://app.nutrk.io` (dev: `EXPO_PUBLIC_WEB_URL`) |
| User-agent anexado | `NutrkApp/2 ios` · `NutrkApp/2 android` |
| Scheme | `io.nutrk.app://X?y` abre `/X?y` no webview |
| Callback de OAuth | `io.nutrk.app://auth/callback` → `/auth/callback` |
| Universal links (iOS) | AASA em `/.well-known/apple-app-site-association` (tudo menos `/auth/callback*`, `/api/*`, `/pro/assinatura*`) |
| App links (Android) | `assetlinks.json` (SHA-256 da chave de assinatura do Play) + `android.intentFilters` no `app.json` (só `/auth/confirm`, `/amigos/entrar`, `/refeicoes`, `/treino`, `/consultas`) |

## Ponte site ↔ casca

O site manda mensagens com `postToNative()` (`lib/native.ts`), que usa
`window.ReactNativeWebView.postMessage`. A casca responde com eventos na window.

| Mensagem do site | O que a casca faz |
|---|---|
| `{ type: "haptic", kind }` | vibração (light, medium, success, warning) |
| `{ type: "oauth", url }` | abre a URL do provedor numa sessão de login do sistema; na volta por `io.nutrk.app://auth/callback?code=` navega o webview pra `/auth/callback?code=` (PKCE: o verifier está no cookie do webview) |
| `{ type: "open", url }` | abre link externo no navegador do sistema |
| `{ type: "push", ask }` | pega o token da Expo (com `ask`, pede a permissão) e devolve `nutrk:push-token` `{ token, platform }` |

A casca cuida sozinha de: links que abrem o app (e-mail, notificação, universal
link), botão voltar do Android, abertura e tela sem internet.

Server: `getRequestPlatform()` lê o user-agent. Client: `isNativeApp()` exige o
user-agent **e** `window.ReactNativeWebView`.

## Push

`lib/push/send.ts` manda pela **Expo Push API** (`lib/push/expo.ts`). Os tokens
em `nutrk.device_tokens` são `ExponentPushToken[...]`. A Expo entrega pelo FCM e
pelo APNs com as credenciais guardadas no projeto do EAS (ver `push-setup.md`).
Nenhuma chave da Apple ou do Firebase fica na Vercel.

## Regras de loja que o código cumpre

1. **Nada de compra dentro do app** (Apple 3.1.1, mesma experiência no Android):
   `/pro/assinatura` mostra só o status no app, e as actions de billing recusam
   pedido vindo do app. Assinatura só pelo site, com Stripe.
2. **Login social fora do webview** (Google bloqueia OAuth em webview).
3. **Sign in with Apple**: obrigatório no iOS se houver login com Google
   (guideline 4.8). Enquanto `NEXT_PUBLIC_APPLE_SIGNIN` não estiver ligado, o
   app do iPhone esconde o login social (`.ios-hide`) e fica só com e-mail, como
   o m00d e o polr. Android e web seguem com Google.
4. **Exclusão de conta** dentro do app + página pública `/excluir-conta`.
5. **Denunciar e bloquear** no chat, nas turmas e no painel pro.
