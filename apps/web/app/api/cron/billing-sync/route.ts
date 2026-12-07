import { NextResponse } from "next/server";
import { stripeConfigured } from "@/lib/billing/stripe";
import { reconcileAll } from "@/lib/billing/service";

export const runtime = "nodejs";

// Reconciliação diária (vercel.json → crons): rede de segurança pra webhook
// perdido. Sincroniza com o Stripe toda assinatura que não está
// comprovadamente em dia. Protegida por Authorization: Bearer CRON_SECRET.
export async function GET(request: Request) {
  const auth = request.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!stripeConfigured()) {
    return NextResponse.json({ ok: false, reason: "stripe não configurado" });
  }
  try {
    return NextResponse.json({ ok: true, ...(await reconcileAll()) });
  } catch (err) {
    console.error("[billing-sync]", err);
    return NextResponse.json({ ok: false, error: "erro_interno" }, { status: 500 });
  }
}
