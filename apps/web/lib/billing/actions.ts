"use server";

// Actions de assinatura do profissional. Não usam o requirePro de lib/pro
// (que bloqueia sem acesso vigente) — quem está bloqueado precisa justamente
// conseguir assinar. A lógica mora em lib/billing/service.ts.

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getRequestPlatform } from "@/lib/native-server";
import type { BillingPlan } from "@/lib/billing/config";
import { cancelAtPeriodEnd, openPortal, resumeSubscription, startCheckout } from "@/lib/billing/service";

// regra 3.1.1 da Apple: no app não se inicia compra fora do IAP (Android
// segue a mesma experiência do iOS)
const NATIVE_BLOCKED = "a gestão da assinatura é feita pelo navegador.";

async function requireProNoGate() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: pro } = await supabase
    .from("professionals")
    .select("id, name, email, trial_ends_at, billing_exempt")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!pro) return null;
  return { user, pro };
}

/** origem do site da requisição (produção ou dev local), pra volta do Stripe */
async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "app.nutrk.io";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function startSubscription(input: {
  plan: BillingPlan;
}): Promise<{ ok: boolean; error?: string; url?: string }> {
  const ctx = await requireProNoGate();
  if (!ctx) return { ok: false, error: "sessão expirada. entra de novo?" };
  if ((await getRequestPlatform()) !== "web") return { ok: false, error: NATIVE_BLOCKED };

  const res = await startCheckout({
    professionalId: ctx.pro.id,
    name: ctx.pro.name ?? "",
    email: ctx.pro.email ?? ctx.user.email ?? "",
    trialEndsAt: ctx.pro.trial_ends_at,
    billingExempt: Boolean(ctx.pro.billing_exempt),
    plan: input.plan,
    origin: await requestOrigin(),
  });
  return res.ok ? { ok: true, url: res.url } : { ok: false, error: res.error };
}

/** portal do Stripe: trocar cartão, ver faturas, cancelar */
export async function openBillingPortal(): Promise<{ ok: boolean; error?: string; url?: string }> {
  const ctx = await requireProNoGate();
  if (!ctx) return { ok: false, error: "sessão expirada. entra de novo?" };
  if ((await getRequestPlatform()) !== "web") return { ok: false, error: NATIVE_BLOCKED };
  const res = await openPortal(ctx.pro.id, await requestOrigin());
  return res.ok ? { ok: true, url: res.url } : { ok: false, error: res.error };
}

export async function cancelSubscription(): Promise<{ ok: boolean; error?: string }> {
  const ctx = await requireProNoGate();
  if (!ctx) return { ok: false, error: "sessão expirada. entra de novo?" };
  const res = await cancelAtPeriodEnd(ctx.pro.id);
  if (res.ok) revalidatePath("/pro", "layout");
  return res.ok ? { ok: true } : { ok: false, error: res.error };
}

export async function reactivateSubscription(): Promise<{ ok: boolean; error?: string }> {
  const ctx = await requireProNoGate();
  if (!ctx) return { ok: false, error: "sessão expirada. entra de novo?" };
  if ((await getRequestPlatform()) !== "web") return { ok: false, error: NATIVE_BLOCKED };
  const res = await resumeSubscription(ctx.pro.id);
  if (res.ok) revalidatePath("/pro", "layout");
  return res.ok ? { ok: true } : { ok: false, error: res.error };
}
