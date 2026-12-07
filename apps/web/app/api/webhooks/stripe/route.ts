import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/billing/stripe";
import { processStripeEvent } from "@/lib/billing/service";

export const runtime = "nodejs";

// Webhook do Stripe: única fonte de escrita automática do status de assinatura.
// Assinatura do Stripe conferida com STRIPE_WEBHOOK_SECRET. Idempotente
// (nutrk.billing_events) e restrito ao nūtrk (conta compartilhada com m00d e
// pblshr). 200 pro que ignora; 500 só em erro nosso (o Stripe reenvia).
// Endpoint criado por scripts/stripe-setup.mjs.
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !signature) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: "assinatura_invalida" }, { status: 400 });
  }

  try {
    const result = await processStripeEvent(event);
    return NextResponse.json({ received: true, ...result });
  } catch (err) {
    console.error("[webhook stripe]", event.type, err);
    return NextResponse.json({ error: "erro_interno" }, { status: 500 });
  }
}
