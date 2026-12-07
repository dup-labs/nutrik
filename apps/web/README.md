# nūtrk — app do paciente

App mobile-first (PWA) do paciente. Next.js 16 + Supabase (schema `nutrk` no projeto brunodup.com) + design system do handoff Claude Design.

## Rodando

```bash
npm install
npm run dev
```

Env necessária (`.env.local`):

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

Env do billing de profissionais (opcional em dev — sem elas o checkout avisa
"pagamento não configurado" e o resto do app funciona normal):

```
STRIPE_SECRET_KEY=        # chave restrita "nutrk site" (sk_test_/rk_test_ no dev e preview; live só em produção)
STRIPE_WEBHOOK_SECRET=    # whsec_ do webhook criado por scripts/stripe-setup.mjs (dev: `stripe listen`)
SUPABASE_SERVICE_ROLE_KEY= # só server-side: webhook/cron escrevem status de assinatura
CRON_SECRET=              # protege /api/cron/billing-sync (Vercel manda como Bearer)
RESEND_API_KEY=           # emails transacionais (já usada pelo app)
```

## Arquitetura

- `app/(auth)` — entrada, login, cadastro, recuperar/redefinir senha, anamnese
- `app/(app)` — telas logadas (home, refeições, treino, água, mente, progresso, perfil, chat, consultas, notificações)
- `lib/actions.ts` — server actions (todas as escritas)
- `lib/queries.ts` — leituras server-side
- `lib/supabase` — clients browser/server (schema `nutrk`)
- Dados sensíveis: kcal/macros existem no banco mas NUNCA aparecem pro paciente (regra de marca)

## Contas de teste (modo vinculado)

Códigos de convite seed: `NUTRK-CR28` (nutri Dra. Camila) · `NUTRK-RN91` (personal Rafa)
