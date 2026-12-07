# nūtrk mobile — o que falta

> Atualizado em 2026-12-07: casca trocada pra Expo (molde do pblshr) e cobrança
> trocada pra Stripe (molde do pblshr/m00d). Decisão do Dup: **sem teste
> interno**, vai direto pra produção nas duas lojas e ajusta depois.
> Contas: Apple `MVK7V6WAN4` (já publica m00d, polr, pblshr), Play Console da
> dup.lab (organização, isenta do teste fechado de 14 dias), Expo `@obrunodup/nutrk`.

## Stripe (cobrança do profissional)

1. **Migration** `apps/web/supabase/migrations/20261207_01_stripe.sql` no Supabase
   brunodup.com (SQL Editor). Tabela de assinaturas estava vazia; só mexe no schema `nutrk`.
2. **Chave restrita "nutrk site"** no Stripe (conta compartilhada com m00d e pblshr), modo
   teste e modo live. Guardar em `~/.nutrk-keys/stripe-test.key` e `stripe-live.key`.
   Permissões: Products, Prices, Customers, Checkout Sessions, Subscriptions,
   Customer portal, Webhook Endpoints (escrita).
3. ~~Teste e live~~ feitos em 2026-12-07 (`SKIP_WEBHOOK=1` no teste; webhook de teste vai com
   `WEBHOOK_URL` = Preview). Segredo do webhook live em `~/.nutrk-keys/stripe-live-webhook.secret`.
4. Vercel (`nutrk-web`): `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET` (live em
   Production, teste em Preview); apagar `ASAAS_API_KEY`, `ASAAS_BASE_URL`,
   `ASAAS_WEBHOOK_TOKEN`, `FCM_SERVICE_ACCOUNT_JSON`.
5. Teste ponta a ponta no Preview com cartão 4242: assinar no trial (cobra no fim),
   assinar bloqueado (cobra na hora), portal, cancelar, reativar, excluir conta.

## Push

- FCM V1 e APNs no EAS (`docs/mobile/push-setup.md`, um comando cada).

## Supabase Auth (rápido, no painel)

- Redirect URLs: `io.nutrk.app://auth/callback` e `io.nutrk.app://auth/callback**`.
- Templates de email → `/auth/confirm` com `token_hash` (`auth-setup.md`).

## Lojas

- **Google Play**: app criado em 2026-12-07 no Console da dup.lab (conta Google hi@, `u/1`;
  app id `4974441831357392641`). AAB enviado; SHA-256 da chave do Play já está no
  `assetlinks.json` (falta o deploy). Conteúdo do app em 2026-12-07: classificação enviada
  (Livre / PEGI 3), Apps de saúde salvo, Segurança dos dados em rascunho (só envia depois do
  público-alvo). Faltam: **Detalhes do login** (Dup digita a conta de revisão) → Público-alvo
  (18+) → enviar Segurança dos dados → Status de comerciante → screenshots → release.
- **App Store**: app criado em 2026-12-07 ("nūtrk: nutrição e treino", Apple ID
  `6844283236`, SKU `nutrk-ios`, pt-BR) → archive +
  upload (`apps/mobile/CLAUDE.md`) → enviar pra revisão.
- Contas de revisão criadas em 2026-12-07: `review@nutrk.io` (paciente) e
  `review-pro@nutrk.io` (profissional isento de cobrança), com dados de exemplo.
  Senhas em `~/.nutrk-keys/review.pass` e `review-pro.pass`.
- Screenshots (`store/screenshots-spec.md`), textos (`store/listing-ptbr.md`),
  formulários de privacidade (`store/app-store-privacy.md`, `store/play-data-safety.md`,
  `store/play-health-declaration.md`), notas do revisor (`store/review-notes.md`).
- Atualizar a landing com os botões das lojas quando sair.

## Jurídico e dados da empresa

- Placeholders em `/privacidade` e `/termos` (endereço, encarregado, data de publicação).
- Revisão por advogado.
- Criar `privacidade@nutrk.io` e confirmar que `app@nutrk.io` recebe (moderação em até 24h).
- Copy da landing fala em "composição corporal", mas o app não coleta peso nem medidas.
- Telefone público no Play é o celular pessoal do Dup.

## Depois (não bloqueia)

- Sign in with Apple (Services ID + chave no Supabase, `NEXT_PUBLIC_APPLE_SIGNIN=1`):
  devolve o login social no iPhone. A chave expira a cada 6 meses.
- Push das turmas (hoje nasce em RPC SQL e não dispara push).
- Tela de "usuários bloqueados" nas configurações.
- Bloqueado ainda consegue convidar o bloqueador pra uma turma.
- Separar o projeto Supabase do nūtrk quando houver usuários.
- `middleware.ts` → `proxy.ts` (convenção do Next 16).
- O `five-web` ainda cobra pelo Asaas.
