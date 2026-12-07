// Cliente do Stripe e o que depende só dele (preço pela lookup_key, portal).
// A conta do Stripe é compartilhada com o m00d e o pblshr: tudo do nūtrk leva
// metadata.app = 'nutrk'. Produtos, preços, portal e webhook são criados por
// scripts/stripe-setup.mjs. Envs: STRIPE_SECRET_KEY e STRIPE_WEBHOOK_SECRET.
import Stripe from "stripe";
import { STRIPE_APP, stripeLookupKey, type BillingPlan } from "@/lib/billing/config";

export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

let client: Stripe | null = null;
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY não configurada");
  client ??= new Stripe(key, { appInfo: { name: STRIPE_APP } });
  return client;
}

const priceCache = new Map<string, string>();
/** id do preço pela lookup_key (nutrk_pro_month / nutrk_pro_year) */
export async function priceIdFor(plan: BillingPlan): Promise<string> {
  const key = stripeLookupKey(plan);
  const cached = priceCache.get(key);
  if (cached) return cached;
  const { data } = await getStripe().prices.list({ lookup_keys: [key], active: true, limit: 1 });
  const id = data[0]?.id;
  if (!id) throw new Error(`preço ${key} não existe no Stripe — rode scripts/stripe-setup.mjs`);
  priceCache.set(key, id);
  return id;
}

/** configuração do portal criada pelo setup (metadata app=nutrk); a padrão da conta é do m00d */
let portalConfig: string | null | undefined;
export async function portalConfigId(): Promise<string | undefined> {
  if (portalConfig === undefined) {
    const { data } = await getStripe().billingPortal.configurations.list({ active: true, limit: 100 });
    portalConfig = data.find((c) => c.metadata?.app === STRIPE_APP)?.id ?? null;
  }
  return portalConfig ?? undefined;
}
