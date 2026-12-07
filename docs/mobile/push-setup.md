# Push do nūtrk — setup

Desde 2026-12-07 o push sai pela **Expo Push API** (mesmo caminho do pblshr):
a casca pega um token `ExponentPushToken[...]`, o site guarda em
`nutrk.device_tokens` e `lib/push/send.ts` manda pra Expo, que entrega pelo FCM
(Android) e pelo APNs (iOS). As credenciais do FCM e do APNs ficam no projeto
`@obrunodup/nutrk` do EAS; nenhuma chave da Apple ou do Firebase vai pra Vercel.
As envs antigas (`FCM_SERVICE_ACCOUNT_JSON`, `APNS_*`) podem sair da Vercel.

## 1. Android (FCM)

1. Firebase: projeto `nutrk-47430`, app Android `io.nutrk.app` (feito em 2026-10-14).
   O `google-services.json` mora em `~/.nutrk-keys/` e é copiado pra
   `apps/mobile/google-services.json` (fora do git) antes do `expo prebuild`.
2. Firebase → Configurações do projeto → Contas de serviço → **Gerar nova chave
   privada** (JSON).
3. Subir no EAS: `npx eas-cli credentials -p android` → `production` →
   Google Service Account → **Push Notifications (FCM V1)** → apontar o JSON.
   Depois apagar o JSON do disco.

## 2. iOS (APNs)

`npx eas-cli credentials -p ios` → `production` → **Push Notifications** →
deixar o EAS criar a chave APNs no time `MVK7V6WAN4` (pede login da Apple).
O build de loja precisa da capability Push Notifications no App ID
`io.nutrk.app` (a assinatura automática do Xcode liga quando vê o
`aps-environment` que o `expo-notifications` põe nos entitlements).

## 3. Opcional

`EXPO_ACCESS_TOKEN` na Vercel, só se ligar o "enhanced push security" no EAS.

## 5. Testar

1. Build da casca num aparelho real (a Expo não dá token em simulador nem emulador).
2. Logar, esperar o pedido de permissão (1º acesso: ~45s depois; próximos: ~4s).
3. Conferir `select * from nutrk.device_tokens`.
4. Como pro, mandar mensagem pro paciente → push com título "<nome> te mandou uma mensagem"; tocar abre `/chat`.
5. Sem push chegando: log da Vercel com prefixo `[push]`.

## O que dispara push hoje

| Evento | Quem recebe | Abre |
|---|---|---|
| pro publica plano alimentar | paciente | `/refeicoes` |
| pro publica treino | paciente | `/treino` |
| pro pede check-in | paciente | `/notificacoes` |
| pro manda mensagem | paciente | `/chat` |
| paciente manda mensagem | profissional | `/pro/mensagens` |

Fora: notificações de turma (criadas dentro de RPCs SQL — ver "Pedidos" no process log).
