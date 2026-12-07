-- Cobrança do profissional: Asaas → Stripe (mesmo modelo do pblshr e do m00d).
-- Em 2026-12-07 a tabela professional_subscriptions estava vazia (ninguém tinha
-- assinado), então as colunas do Asaas saem sem migrar dado.
-- Rollback: recriar as colunas asaas_* (ver 20260718_01_billing.sql) e dropar
-- as stripe_* e a tabela billing_events.

-- ── assinatura: ids do Stripe ────────────────────────────────────────────
alter table nutrk.professional_subscriptions
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_subscription_id text;

drop index if exists nutrk.professional_subscriptions_asaas_sub;
alter table nutrk.professional_subscriptions
  drop column if exists asaas_customer_id,
  drop column if exists asaas_subscription_id,
  drop column if exists asaas_last_payment_id;

-- webhook e reconciliação localizam a linha pelo id da assinatura no Stripe
create index if not exists professional_subscriptions_stripe_sub
  on nutrk.professional_subscriptions (stripe_subscription_id);

-- ── eventos do webhook (idempotência) ────────────────────────────────────
-- O Stripe reentrega eventos: o id do evento é a trava. Só service role
-- escreve e lê (RLS ligada, sem policy).
create table if not exists nutrk.billing_events (
  id text primary key,
  type text not null,
  professional_id uuid,
  payload jsonb not null,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table nutrk.billing_events enable row level security;
