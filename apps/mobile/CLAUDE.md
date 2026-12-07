# nūtrk — app (iOS + Android)

Expo SDK 58 + Expo Router, Node 22 (`.nvmrc`; `~/.nvm/versions/node/v22*`). O `apps/web` segue no Node 20.
Molde: `~/dup.lab/1-products/pblshr/app-mobile`. Contrato das duas pontas: `docs/mobile/ARCHITECTURE.md`.

## O que o app é

Uma casca nativa em volta do próprio nūtrk (`https://app.nutrk.io`). O site já tem cara de app no
celular, então o app não duplica tela: abre o site num WebView e cuida do que o navegador não faz bem.
Mudou tela no site = mudou no app, sem loja. Tudo mora em `src/app/index.tsx`.

- **User-Agent** leva `NutrkApp/2 ios|android`. O site lê isso (`apps/web/lib/native.ts`) e, dentro do
  app, esconde preço e assinatura. **Regra das lojas: nunca compra, preço ou link de pagamento no app.**
- **Ponte**: o site manda `postToNative({ type })` (`haptic`, `oauth`, `open`, `push`); a casca responde com
  eventos `nutrk:*` na window. Tabela em `ARCHITECTURE.md`.
- **Login com Google/Apple** não funciona dentro de WebView: a casca abre numa sessão de login do sistema
  e volta por `io.nutrk.app://auth/callback`. No iPhone, sem `NEXT_PUBLIC_APPLE_SIGNIN=1`, o site esconde
  o login social (guideline 4.8) e fica só e-mail.
- **Links de fora** abrem no navegador; `INLINE_HOSTS` (`src/lib/config.ts`) diz o que abre dentro.
- **Margens seguras**: no iOS a página usa `env(safe-area-inset-*)`; no Android a casca reserva o espaço.
- **Push**: token da Expo; quem decide quando pedir é o site (`components/native/PushRegistrar.tsx`).
  Envio pela Expo Push API (`apps/web/lib/push/expo.ts`). Credenciais FCM/APNs no EAS (`docs/mobile/push-setup.md`).

## Rodar

```
EXPO_PUBLIC_WEB_URL=http://localhost:3000 npx expo run:ios       # simulador contra o site local
EXPO_PUBLIC_WEB_URL=http://10.0.2.2:3000 npx expo run:android    # emulador (Medium_Phone_API_37.0)
npx expo run:ios                                                  # contra app.nutrk.io
```

`ios/` e `android/` são gerados por `npx expo prebuild` e não vão pro git: a fonte da verdade é o `app.json`.
Antes do prebuild: `cp ~/.nutrk-keys/google-services.json .` (fora do git). Ícones em `assets/images/`
(gerados a partir do ícone de marca; o glifo branco vira ícone de notificação e monocromático).
Instalar dependências: `npm ci` (o `.npmrc` liga `legacy-peer-deps`, igual o lock do pblshr pede).

## Lojas (mesmo caminho do m00d e do pblshr)

Bundle/package `io.nutrk.app`, time Apple `MVK7V6WAN4`, Expo `@obrunodup/nutrk`, Play Console da dup.lab.

- **Android**: chave de upload em `~/.nutrk-keys/` (fora do lab, que sincroniza com nuvem), aplicada pelo
  `plugins/withUploadSigning.js`. Em `android/`:
  `ANDROID_HOME=$HOME/Library/Android/sdk JAVA_HOME=/opt/homebrew/opt/openjdk@21 NUTRK_UPLOAD_STORE=$HOME/.nutrk-keys/upload.jks NUTRK_UPLOAD_PASS="$(cat $HOME/.nutrk-keys/upload.pass)" ./gradlew bundleRelease`
  → `app/build/outputs/bundle/release/app-release.aab`. O Google guarda a chave final (Play App Signing);
  o SHA-256 dela vai em `apps/web/app/.well-known/assetlinks.json/route.ts`. Perdeu a de upload: reset no Console.
- **iOS** (em `ios/`, depois de `pod install`):
  1. `xcodebuild -workspace nutrk.xcworkspace -scheme nutrk -configuration Release
     -destination 'generic/platform=iOS' -archivePath build/nutrk.xcarchive archive CODE_SIGNING_ALLOWED=NO`
  2. **Obrigatório**: assinar o app do archive com os entitlements, senão o .ipa sai sem push e sem
     universal links (o archive sem assinatura não embute o `.entitlements`; aconteceu em 2026-12-07):
     `codesign --force --sign - --entitlements <cópia de nutrk/nutrk.entitlements com aps-environment=production>
     --generate-entitlement-der build/nutrk.xcarchive/Products/Applications/nutrk.app`
  3. `xcodebuild -exportArchive` com `method app-store-connect`, `teamID MVK7V6WAN4`, `signingStyle automatic`,
     `-allowProvisioningUpdates` (a Apple assina na nuvem; a máquina não tem certificado de distribuição).
     `destination export` pra conferir, `destination upload` envia. Se der "expected results but none
     were found", é instabilidade da assinatura na nuvem: rode o export de novo.
  4. Conferir no .ipa: `codesign -d --entitlements :- Payload/nutrk.app` precisa mostrar
     `aps-environment` e `com.apple.developer.associated-domains`.
  Archive assinado direto não funciona: sem aparelho cadastrado não há perfil de desenvolvimento, e o
  Xcode 27 não aceita ad-hoc no build.
- Build nova pra loja: subir `ios.buildNumber` e `android.versionCode` no `app.json`.
- Contas de revisão: `review@nutrk.io` (paciente) e `review-pro@nutrk.io` (profissional), senhas em
  `~/.nutrk-keys/review.pass` e `review-pro.pass`.
- "Apagar conta" dentro do app (exigência das lojas): Perfil › Configurações (site) e `/excluir-conta`.
