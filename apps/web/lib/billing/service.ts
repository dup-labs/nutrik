// Cobrança do profissional pelo Stripe: checkout, volta do checkout, portal,
// cancelamento, webhook e reconciliação. Molde do pblshr
// (pblshr/app/src/server/billing/service.ts), simplificado: um plano, dois
// ciclos, só real.
//
// Regras:
// - Status só muda pelo que o Stripe diz (webhook, volta do checkout, cron).
//   Escrita em professional_subscriptions só com service role.
// - Trial de 14 dias sem cartão (professionals.trial_ends_at). Quem assina no
//   meio do trial não perde os dias: o que sobra vira trial da assinatura no
//   Stripe (cartão na hora, 1ª cobrança quando o trial acaba).
// - Conta do Stripe compartilhada com m00d e pblshr: tudo que não tiver
//   metadata.app = 'nutrk' é ignorado sem tocar em nada.

import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { STRIPE_APP, parseLookupKey, type BillingPlan } from "@/lib/billing/config";
import { getStripe, portalConfigId, priceIdFor, stripeConfigured } from "@/lib/billing/stripe";
import type { ProfessionalSubscription } from "@/lib/types";

export type BillingResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const GENERIC_ERROR = "não conseguimos falar com o sistema de pagamento. tenta de novo?";
const NOT_CONFIGURED = "pagamento ainda não está configurado neste ambiente.";
/** o Stripe exige trial terminando pelo menos 48 h depois de criar o checkout */
const MIN_TRIAL_MS = 49 * 60 * 60 * 1000;
const LIVE: ProfessionalSubscription["status"][] = ["pending", "active", "past_due"];

const STATUS: Record<Stripe.Subscription.Status, ProfessionalSubscription["status"]> = {
  active: "active",
  trialing: "active",
  past_due: "past_due",
  unpaid: "past_due",
  canceled: "canceled",
  incomplete_expired: "canceled",
  incomplete: "pending",
  paused: "pending",
};

// ─── banco ───────────────────────────────────────────────────────────────────

type Admin = ReturnType<typeof createAdminClient>;

async function getSubscriptionRow(admin: Admin, professionalId: string) {
  const { data, error } = await admin
    .from("professional_subscriptions")
    .select("*")
    .eq("professional_id", professionalId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as ProfessionalSubscription | null) ?? null;
}

async function upsertSubscriptionRow(
  admin: Admin,
  row: Partial<ProfessionalSubscription> & { professional_id: string },
) {
  const { error } = await admin
    .from("professional_subscriptions")
    .upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "professional_id" });
  if (error) throw new Error(error.message);
}

function unixToIso(s: number | null | undefined): string | null {
  return s ? new Date(s * 1000).toISOString() : null;
}

// ─── Stripe → linha do banco ─────────────────────────────────────────────────

/** plano lido do item da assinatura (pela lookup_key do preço) */
function readPlan(sub: Stripe.Subscription): BillingPlan | null {
  for (const item of sub.items.data) {
    const plan = parseLookupKey(item.price.lookup_key);
    if (plan) return plan;
  }
  return null;
}

/**
 * Linha espelhando o Stripe. Cancelamento agendado (fim do período) já vira
 * 'canceled': o entitlement libera até current_period_end.
 */
function rowFromStripe(sub: Stripe.Subscription, professionalId: string) {
  const plan = readPlan(sub);
  if (!plan) return null;
  let status = STATUS[sub.status];
  if (sub.cancel_at_period_end && (status === "active" || status === "past_due")) status = "canceled";
  // versões novas da API moveram o fim do período pro item; a 2025-02 deixa na assinatura
  const item = sub.items.data[0] as (Stripe.SubscriptionItem & { current_period_end?: number }) | undefined;
  const periodEnd =
    (sub as unknown as { current_period_end?: number }).current_period_end ?? item?.current_period_end ?? null;
  return {
    professional_id: professionalId,
    stripe_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    stripe_subscription_id: sub.id,
    plan,
    status,
    current_period_end: unixToIso(sub.status === "trialing" ? sub.trial_end : periodEnd),
  } satisfies Partial<ProfessionalSubscription>;
}

/**
 * Aplica uma assinatura do Stripe no banco. Troca de plano: a nova ativa
 * cancela a anterior na hora (não cobra em dobro). Evento atrasado de uma
 * assinatura velha não derruba a que vale. Devolve o professional_id aplicado.
 */
export async function applyStripeSubscription(sub: Stripe.Subscription): Promise<string | null> {
  if (sub.metadata?.app !== STRIPE_APP) return null;
  const professionalId = sub.metadata.professional_id;
  if (!professionalId) return null;

  const admin = createAdminClient();
  const { data: pro } = await admin
    .from("professionals")
    .select("id, name, email")
    .eq("id", professionalId)
    .maybeSingle();
  if (!pro) return null;

  const prev = await getSubscriptionRow(admin, professionalId);
  const row = rowFromStripe(sub, professionalId);
  if (!row) return null;

  if (prev?.stripe_subscription_id && prev.stripe_subscription_id !== sub.id) {
    if (row.status === "canceled" || row.status === "pending") {
      // assinatura antiga (ou checkout abandonado) não sobrescreve a que vale
      if (LIVE.includes(prev.status) || prev.status === "canceled") return professionalId;
    } else if (
      prev.status !== "canceled" ||
      (prev.current_period_end && new Date(prev.current_period_end) > new Date())
    ) {
      await getStripe()
        .subscriptions.cancel(prev.stripe_subscription_id)
        .catch((e) => console.error("[billing] não cancelou a assinatura anterior", prev.stripe_subscription_id, e));
    }
  }

  await upsertSubscriptionRow(admin, row);

  const wasActive = prev?.stripe_subscription_id === sub.id && prev.status === "active";
  if (row.status === "active" && !wasActive && pro.email) {
    await sendEmail({
      to: pro.email,
      subject: "assinatura ativa — bem-vindo ao nūtrk pro",
      heading: `tudo certo, ${pro.name?.split(" ")[0] ?? "profissional"}!`,
      body:
        sub.status === "trialing"
          ? "sua assinatura está confirmada. a primeira cobrança só sai quando o seu período de teste acabar. bom trabalho com seus pacientes 💪"
          : "seu pagamento foi confirmado e seu painel está liberado. bom trabalho com seus pacientes 💪",
      ctaLabel: "abrir o painel",
      ctaUrl: "https://app.nutrk.io/pro",
    }).catch((e) => console.error("[billing] e-mail de boas-vindas:", e));
  }
  return professionalId;
}

// ─── checkout ────────────────────────────────────────────────────────────────

export interface CheckoutInput {
  professionalId: string;
  name: string;
  email: string;
  trialEndsAt: string | null;
  billingExempt: boolean;
  plan: BillingPlan;
  /** origem do site (https://app.nutrk.io ou o dev local), pra volta do checkout */
  origin: string;
}

/** Abre o Checkout do Stripe pra assinar (ou trocar de ciclo). O status só muda pelo Stripe. */
export async function startCheckout(input: CheckoutInput): Promise<BillingResult<{ url: string }>> {
  if (input.plan !== "monthly" && input.plan !== "yearly") return { ok: false, error: "plano inválido" };
  if (input.billingExempt) return { ok: false, error: "sua conta tem acesso livre, sem cobrança." };
  if (!stripeConfigured()) return { ok: false, error: NOT_CONFIGURED };

  try {
    const admin = createAdminClient();
    const current = await getSubscriptionRow(admin, input.professionalId);
    if (current?.status === "active" && current.plan === input.plan) {
      return { ok: false, error: "sua assinatura já está ativa 🎉" };
    }

    const stripe = getStripe();
    const customer =
      current?.stripe_customer_id ??
      (
        await stripe.customers.create({
          email: input.email || undefined,
          name: input.name || undefined,
          metadata: { app: STRIPE_APP, professional_id: input.professionalId },
        })
      ).id;

    // o que sobra do trial vira trial da assinatura (só na 1ª assinatura)
    const trialEnd = input.trialEndsAt ? new Date(input.trialEndsAt).getTime() : 0;
    const withTrial = !current?.stripe_subscription_id && trialEnd - Date.now() > MIN_TRIAL_MS;

    const back = `${input.origin}/pro/assinatura`;
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer,
      currency: "brl",
      locale: "pt-BR",
      line_items: [{ price: await priceIdFor(input.plan), quantity: 1 }],
      client_reference_id: input.professionalId,
      metadata: { app: STRIPE_APP, professional_id: input.professionalId },
      subscription_data: {
        metadata: { app: STRIPE_APP, professional_id: input.professionalId },
        ...(withTrial ? { trial_end: Math.floor(trialEnd / 1000) } : {}),
      },
      success_url: `${back}?sessao={CHECKOUT_SESSION_ID}`,
      cancel_url: back,
    });
    if (!session.url) return { ok: false, error: GENERIC_ERROR };

    // guarda o customer pra próxima tentativa não criar outro
    if (!current) {
      await upsertSubscriptionRow(admin, {
        professional_id: input.professionalId,
        stripe_customer_id: customer,
        plan: input.plan,
        status: "pending",
      });
    } else if (!current.stripe_customer_id) {
      await upsertSubscriptionRow(admin, { professional_id: input.professionalId, stripe_customer_id: customer });
    }
    return { ok: true, url: session.url };
  } catch (err) {
    console.error("[billing] startCheckout:", err);
    return { ok: false, error: GENERIC_ERROR };
  }
}

/** volta do Checkout (?sessao=): aplica a assinatura sem esperar o webhook */
export async function syncCheckoutSession(professionalId: string, sessionId: string): Promise<boolean> {
  if (!stripeConfigured() || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return false;
  try {
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.metadata?.app !== STRIPE_APP || session.metadata.professional_id !== professionalId) return false;
    const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
    if (!subId) return false;
    return (await applyStripeSubscription(await stripe.subscriptions.retrieve(subId))) === professionalId;
  } catch (err) {
    console.error("[billing] syncCheckoutSession:", err);
    return false;
  }
}

// ─── portal e cancelamento ───────────────────────────────────────────────────

/** portal do Stripe: cartão, faturas, cancelar */
export async function openPortal(professionalId: string, origin: string): Promise<BillingResult<{ url: string }>> {
  if (!stripeConfigured()) return { ok: false, error: NOT_CONFIGURED };
  try {
    const sub = await getSubscriptionRow(createAdminClient(), professionalId);
    if (!sub?.stripe_customer_id) return { ok: false, error: "nenhuma assinatura pra gerenciar" };
    const session = await getStripe().billingPortal.sessions.create({
      customer: sub.stripe_customer_id,
      return_url: `${origin}/pro/assinatura`,
      configuration: await portalConfigId(),
    });
    return { ok: true, url: session.url };
  } catch (err) {
    console.error("[billing] openPortal:", err);
    return { ok: false, error: GENERIC_ERROR };
  }
}

/** cancela no fim do período pago: o acesso segue até lá */
export async function cancelAtPeriodEnd(professionalId: string): Promise<BillingResult> {
  try {
    const sub = await getSubscriptionRow(createAdminClient(), professionalId);
    if (!sub?.stripe_subscription_id || sub.status === "canceled") {
      return { ok: false, error: "nenhuma assinatura pra cancelar" };
    }
    if (!stripeConfigured()) return { ok: false, error: NOT_CONFIGURED };
    const updated = await getStripe().subscriptions.update(sub.stripe_subscription_id, {
      cancel_at_period_end: true,
    });
    await applyStripeSubscription(updated);
    return { ok: true };
  } catch (err) {
    console.error("[billing] cancelAtPeriodEnd:", err);
    return { ok: false, error: GENERIC_ERROR };
  }
}

/** desfaz o cancelamento agendado (enquanto o período pago ainda corre) */
export async function resumeSubscription(professionalId: string): Promise<BillingResult> {
  try {
    const sub = await getSubscriptionRow(createAdminClient(), professionalId);
    if (!sub?.stripe_subscription_id) return { ok: false, error: "nenhuma assinatura pra reativar" };
    if (!stripeConfigured()) return { ok: false, error: NOT_CONFIGURED };
    const current = await getStripe().subscriptions.retrieve(sub.stripe_subscription_id);
    if (!current.cancel_at_period_end || current.status === "canceled") {
      return { ok: false, error: "essa assinatura já terminou. assine de novo abaixo." };
    }
    const updated = await getStripe().subscriptions.update(current.id, { cancel_at_period_end: false });
    await applyStripeSubscription(updated);
    return { ok: true };
  } catch (err) {
    console.error("[billing] resumeSubscription:", err);
    return { ok: false, error: GENERIC_ERROR };
  }
}

/**
 * Exclusão de conta: cancela na hora (sem novas cobranças pra quem foi embora).
 * Lança erro se não conseguir — quem chama interrompe a exclusão.
 * Assinatura que já não existe no Stripe conta como cancelada.
 */
export async function cancelNowForDeletion(professionalId: string): Promise<void> {
  const sub = await getSubscriptionRow(createAdminClient(), professionalId);
  if (!sub?.stripe_subscription_id) return;
  // 'canceled' pode ser só agendado pro fim do período: cancela de vez também
  if (!stripeConfigured()) throw new Error("stripe não configurado com assinatura existente");
  try {
    const current = await getStripe().subscriptions.retrieve(sub.stripe_subscription_id);
    if (current.status === "canceled" || current.status === "incomplete_expired") return;
    await getStripe().subscriptions.cancel(sub.stripe_subscription_id);
  } catch (err) {
    if ((err as { code?: string })?.code === "resource_missing") return;
    throw err;
  }
}

// ─── reconciliação (cron diário) ─────────────────────────────────────────────

/** rede de segurança pra webhook perdido */
export async function reconcileAll() {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("professional_subscriptions")
    .select("*")
    .in("status", ["pending", "past_due", "active", "canceled"])
    .not("stripe_subscription_id", "is", null);
  if (error) throw new Error(error.message);

  const subs = (data ?? []) as ProfessionalSubscription[];
  const now = Date.now();
  let checked = 0;
  let updated = 0;
  for (const row of subs) {
    const periodOk = row.current_period_end && new Date(row.current_period_end).getTime() > now;
    // ativa com período vigente e cancelada já vencida não precisam de chamada ao Stripe
    if (row.status === "active" && periodOk) continue;
    if (row.status === "canceled" && !periodOk) continue;
    checked++;
    try {
      const sub = await getStripe().subscriptions.retrieve(row.stripe_subscription_id!);
      if (await applyStripeSubscription(sub)) updated++;
    } catch (err) {
      console.error("[billing-sync]", row.professional_id, err);
    }
  }
  return { total: subs.length, checked, updated };
}

// ─── webhook ─────────────────────────────────────────────────────────────────

export type WebhookResult =
  | { result: "ignored"; reason: string }
  | { result: "duplicate" }
  | { result: "processed"; professionalId: string };

const SUB_EVENTS = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
]);

/** trava de idempotência: 'duplicate' se o evento já foi processado */
async function claimEvent(admin: Admin, event: Stripe.Event, professionalId: string) {
  const { error } = await admin.from("billing_events").insert({
    id: event.id,
    type: event.type,
    professional_id: professionalId,
    payload: event as unknown as Record<string, unknown>,
  });
  if (!error) return "claimed" as const;
  if (error.code !== "23505") throw new Error(error.message);
  // já existe: só é duplicado se terminou (falhou no meio = o Stripe reenvia e a gente refaz)
  const { data } = await admin.from("billing_events").select("processed_at").eq("id", event.id).maybeSingle();
  return data?.processed_at ? ("duplicate" as const) : ("claimed" as const);
}

/** única fonte de escrita automática de status; idempotente e restrita ao nūtrk */
export async function processStripeEvent(event: Stripe.Event): Promise<WebhookResult> {
  const stripe = getStripe();

  let sub: Stripe.Subscription;
  if (SUB_EVENTS.has(event.type)) {
    sub = event.data.object as Stripe.Subscription;
  } else if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.metadata?.app !== STRIPE_APP) return { result: "ignored", reason: "nao_e_do_nutrk" };
    const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
    if (!subId) return { result: "ignored", reason: "sem_assinatura" };
    sub = await stripe.subscriptions.retrieve(subId);
  } else {
    return { result: "ignored", reason: "evento_nao_tratado" };
  }

  if (sub.metadata?.app !== STRIPE_APP) return { result: "ignored", reason: "nao_e_do_nutrk" };
  const professionalId = sub.metadata.professional_id;
  if (!professionalId) return { result: "ignored", reason: "sem_profissional" };

  const admin = createAdminClient();
  if ((await claimEvent(admin, event, professionalId)) === "duplicate") return { result: "duplicate" };

  // o objeto do evento pode estar velho (eventos chegam fora de ordem): lê o estado atual
  const fresh =
    event.type === "customer.subscription.deleted"
      ? sub
      : await stripe.subscriptions.retrieve(sub.id).catch(() => sub);
  const applied = await applyStripeSubscription(fresh);
  await admin.from("billing_events").update({ processed_at: new Date().toISOString() }).eq("id", event.id);
  return applied
    ? { result: "processed", professionalId: applied }
    : { result: "ignored", reason: "profissional_desconhecido" };
}
