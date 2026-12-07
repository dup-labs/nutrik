// Cria no Stripe o produto, os preços, o portal e o webhook do nūtrk. Pode rodar de novo: o que
// já existe é reaproveitado. A conta do Stripe é compartilhada com o m00d e o pblshr: tudo daqui
// leva metadata.app = 'nutrk'. Molde: pblshr/app/scripts/stripe-setup.mjs.
//
//   STRIPE_SECRET_KEY=sk_test_... SITE_URL=https://app.nutrk.io WEBHOOK_SECRET_OUT=/caminho/arquivo npm run stripe-setup
//
// Use a chave de TESTE primeiro. Os valores espelham BILLING em lib/billing/config.ts.
// Mudou preço: preço novo aqui + no config, e no Stripe criar o novo com transfer_lookup_key e
// arquivar o antigo (assinaturas existentes seguem no preço antigo).
import Stripe from 'stripe';

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error('Defina STRIPE_SECRET_KEY (comece pela chave de teste).');
  process.exit(1);
}
const site = (process.env.SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const stripe = new Stripe(key);
const APP = 'nutrk';

// Mensal em centavos. Anual = 10x o mensal (2 meses grátis).
const PRODUCT = { name: 'nūtrk pro', desc: 'Painel do nutricionista e do personal trainer', brl: 9700 };
const YEARLY_MONTHS = 10;

const mode = /^(sk|rk)_live_/.test(key) ? 'PRODUÇÃO' : 'teste';
console.log(`Stripe em modo ${mode}. Site: ${site}\n`);

const existing = [];
for await (const p of stripe.products.list({ limit: 100, active: true })) existing.push(p);

let product = existing.find((p) => p.metadata?.app === APP && p.metadata?.nutrk_kind === 'pro');
if (!product) {
  product = await stripe.products.create({
    name: PRODUCT.name,
    description: PRODUCT.desc,
    metadata: { app: APP, nutrk_kind: 'pro' },
  });
  console.log(`+ produto ${PRODUCT.name}`);
} else console.log(`= produto ${PRODUCT.name}`);

for (const interval of ['month', 'year']) {
  const lookup = `nutrk_pro_${interval}`;
  const amount = PRODUCT.brl * (interval === 'year' ? YEARLY_MONTHS : 1);
  const { data } = await stripe.prices.list({ lookup_keys: [lookup], active: true, limit: 1 });
  if (data[0]) {
    console.log(`  = preço ${lookup}`);
    continue;
  }
  await stripe.prices.create({
    product: product.id,
    currency: 'brl',
    unit_amount: amount,
    recurring: { interval },
    lookup_key: lookup,
    metadata: { app: APP, nutrk_kind: 'pro' },
  });
  console.log(`  + preço ${lookup}: R$ ${amount / 100}`);
}

// Portal: cartão, faturas e cancelar no fim do período. Troca de ciclo fica no nūtrk.
const features = {
  customer_update: { enabled: true, allowed_updates: ['email', 'tax_id', 'address', 'name'] },
  invoice_history: { enabled: true },
  payment_method_update: { enabled: true },
  subscription_cancel: { enabled: true, mode: 'at_period_end' },
  subscription_update: { enabled: false },
};
const business_profile = { privacy_policy_url: `${site}/privacidade`, terms_of_service_url: `${site}/termos` };
const default_return_url = `${site}/pro/assinatura`;
const configs = await stripe.billingPortal.configurations.list({ limit: 100, active: true });
const mine = configs.data.find((c) => c.metadata?.app === APP);
if (mine) {
  await stripe.billingPortal.configurations.update(mine.id, { features, business_profile, default_return_url });
  console.log(`\n= portal atualizado (${mine.id})`);
} else {
  const c = await stripe.billingPortal.configurations.create({
    features,
    business_profile,
    default_return_url,
    metadata: { app: APP },
  });
  console.log(`\n+ portal criado (${c.id})`);
}

// Webhook (só com site público em https; local usa `stripe listen`).
// O segredo (whsec_) só aparece na criação: vai pro arquivo WEBHOOK_SECRET_OUT (nunca pro terminal).
const events = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
];
// WEBHOOK_URL troca só o destino do webhook (ex.: URL de Preview no modo teste); SKIP_WEBHOOK=1 pula.
if (process.env.SKIP_WEBHOOK === '1') console.log('\n(webhook pulado)');
else if (site.startsWith('https://')) {
  const url = process.env.WEBHOOK_URL ?? `${site}/api/webhooks/stripe`;
  const hooks = await stripe.webhookEndpoints.list({ limit: 100 });
  const hook = hooks.data.find((h) => h.metadata?.app === APP && h.url === url);
  if (hook) {
    await stripe.webhookEndpoints.update(hook.id, { enabled_events: events });
    console.log(`\n= webhook atualizado (${hook.id}) → ${url}`);
  } else {
    const out = process.env.WEBHOOK_SECRET_OUT;
    if (!out) {
      console.error('\nDefina WEBHOOK_SECRET_OUT=/caminho/arquivo pra receber o segredo do webhook novo.');
      process.exit(1);
    }
    const created = await stripe.webhookEndpoints.create({ url, enabled_events: events, metadata: { app: APP } });
    const fs = await import('node:fs');
    fs.writeFileSync(out, created.secret, { mode: 0o600 });
    console.log(`\n+ webhook criado (${created.id}) → ${url}\n  segredo gravado em ${out} (não exibido)`);
  }
}
