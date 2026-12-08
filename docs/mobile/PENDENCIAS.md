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

- Redirect URLs: `io.nutrk.app://auth/callback` e `io.nutrk.app://auth/callback**` (**ainda falta**; precisa login no painel do Supabase).
  Enquanto isso, desde 2026-12-08 o login social fica escondido dentro do app (iOS e Android), só e-mail.
  Depois de liberar: voltar `SOCIAL_CLASS` em `apps/web/components/auth/fields.tsx` pra `ios-hide`.
- Templates de email → `/auth/confirm` com `token_hash` (`auth-setup.md`).

## Lojas

- **Google Play**: app criado em 2026-12-07 no Console da dup.lab (conta Google hi@, `u/1`;
  app id `4974441831357392641`). AAB enviado; SHA-256 da chave do Play já está no
  `assetlinks.json` (falta o deploy). Conteúdo do app em 2026-12-07: classificação enviada
  (Livre / PEGI 3), Apps de saúde salvo, Segurança dos dados em rascunho (só envia depois do
  público-alvo). Em 2026-12-08: 6 screenshots de telefone (1080×1920) na ficha, rascunho salvo; Detalhes do
  login com nome, usuário e instruções preenchidos, falta a senha. Detalhes do login, Público-alvo
  (18+) e Segurança dos dados concluídos. Status de comerciante (sim, termos em
  app.nutrk.io/termos) feito; Conteúdo do app sem pendências. Em 2026-12-08: site publicado (main 9d73fa1) e versão 1 (1.0.0) **enviada pra revisão** na produção, só Brasil.
- **App Store**: app criado em 2026-12-07 ("nūtrk: nutrição e treino", Apple ID
  `6844283236`, SKU `nutrk-ios`, pt-BR). Feito na noite de 2026-12-07: build 1 na versão 1.0,
  textos da página, subtítulo, categorias (Saúde e fitness / Estilo de vida), direitos de
  conteúdo, classificação **18+** (a Apple exige alinhar com a idade mínima dos termos),
  preço grátis, 174 países (sem China continental), sem Mac e sem Vision Pro, rótulos de
  privacidade preenchidos. Em 2026-12-08: copyright salvo e 6 screenshots de iPhone 6,3" (1206×2622) enviados. Seção de
  revisão salva (contato, login, nota). Privacidade publicada e declarado "não é dispositivo médico"
  em 2026-12-08. Versão 1.0 **enviada pra revisão** em 2026-12-08 (Waiting for Review).
- ~~Bloqueio antes de enviar pra revisão~~ resolvido com o deploy de 2026-12-08: o site no ar (main) ainda tem a ponte
  do Capacitor. Com a casca Expo, push, login social e a ponte nativa só funcionam depois do deploy
  de `feat/stripe` + `feat/expo`. O revisor veria um app sem os recursos descritos na nota.
- **Rascunhos de screenshots** em `brand/store-screenshots-rascunho/` (6 por loja; enviados: Play
  1080×1920 e iOS 1206×2622), montados com os prints de julho da landing. Mostram "oi, Dup." e podem estar
  desatualizados: usar só se o app ainda estiver igual; senão capturar com a conta demo.
- Contas de revisão criadas em 2026-12-07: `review@nutrk.io` (paciente) e
  `review-pro@nutrk.io` (profissional isento de cobrança), com dados de exemplo.
  Desde 2026-12-08 as duas usam a mesma senha (`~/.nutrk-keys/review.pass`), pra nota do
  revisor não precisar levar senha.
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
