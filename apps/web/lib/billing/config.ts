// Configuração do billing de profissionais. ÚNICO lugar com preço, trial e
// carência (tela de assinatura, checkout e scripts/stripe-setup.mjs leem daqui
// ou espelham daqui). Cobrança pelo Stripe, em real.

export type BillingPlan = "monthly" | "yearly";

export const BILLING = {
  /** trial sem cartão, contado do cadastro do profissional */
  trialDays: 14,
  /** dias de carência após vencer antes de bloquear o painel */
  graceDays: 5,
  plans: {
    monthly: { value: 97, label: "mensal", per: "/mês" },
    // anual = 10x o mensal (2 meses grátis), mesma regra do pblshr e do m00d
    yearly: { value: 970, label: "anual", per: "/ano" },
  },
} as const;

export function planValue(plan: BillingPlan): number {
  return BILLING.plans[plan].value;
}

/** "R$ 97" */
export function formatBRL(value: number): string {
  return `R$ ${value.toLocaleString("pt-BR")}`;
}

/** economia do anual vs 12x mensal, em % inteiro (0 se não compensa) */
export function yearlySavingsPct(): number {
  const full = BILLING.plans.monthly.value * 12;
  return Math.max(0, Math.round((1 - BILLING.plans.yearly.value / full) * 100));
}

/**
 * A conta do Stripe é compartilhada com o m00d e o pblshr: tudo do nūtrk leva
 * metadata.app = 'nutrk' e é por ela que o webhook filtra.
 */
export const STRIPE_APP = "nutrk";

/** lookup_key dos preços no Stripe (criados por scripts/stripe-setup.mjs) */
export function stripeLookupKey(plan: BillingPlan): string {
  return `nutrk_pro_${plan === "yearly" ? "year" : "month"}`;
}

export function parseLookupKey(key: string | null | undefined): BillingPlan | null {
  const m = /^nutrk_pro_(month|year)$/.exec(key ?? "");
  if (!m) return null;
  return m[1] === "year" ? "yearly" : "monthly";
}
