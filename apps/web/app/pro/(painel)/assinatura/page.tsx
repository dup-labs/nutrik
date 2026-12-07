import { redirect } from "next/navigation";
import { getProBillingState } from "@/lib/billing/queries";
import { BILLING, yearlySavingsPct } from "@/lib/billing/config";
import { syncCheckoutSession } from "@/lib/billing/service";
import { getRequestPlatform } from "@/lib/native-server";
import { AssinaturaClient } from "./AssinaturaClient";
import { AssinaturaNeutra } from "./AssinaturaNeutra";

export const dynamic = "force-dynamic";

// única tela do painel acessível sem acesso vigente (é aqui que se assina)
export default async function AssinaturaPage({
  searchParams,
}: {
  searchParams: Promise<{ sessao?: string; ok?: string }>;
}) {
  const { sessao, ok } = await searchParams;

  const billing = await getProBillingState();
  if (!billing) redirect("/pro/cadastro");

  // volta do Checkout do Stripe: aplica a assinatura sem esperar o webhook e
  // limpa a URL (recarregar não repete a chamada)
  if (sessao) {
    await syncCheckoutSession(billing.pro.id, sessao);
    redirect("/pro/assinatura?ok=1");
  }

  const { subscription, entitlement } = billing;

  // Apple 3.1.1: no app (iOS e Android, mesma experiência) nada de preço/CTA
  // de compra — só o status.
  // Decidido no server, então preços nem chegam ao client.
  if ((await getRequestPlatform()) !== "web") {
    return (
      <AssinaturaNeutra
        state={entitlement.state}
        trialDaysLeft={entitlement.trialDaysLeft}
        periodEnd={entitlement.periodEnd}
      />
    );
  }

  return (
    <AssinaturaClient
      state={entitlement.state}
      trialDaysLeft={entitlement.trialDaysLeft}
      periodEnd={entitlement.periodEnd}
      currentPlan={subscription?.stripe_subscription_id ? subscription.plan : null}
      hasCustomer={Boolean(subscription?.stripe_customer_id && subscription.stripe_subscription_id)}
      prices={{
        monthly: BILLING.plans.monthly.value,
        yearly: BILLING.plans.yearly.value,
      }}
      savingsPct={yearlySavingsPct()}
      justSubscribed={ok === "1"}
    />
  );
}
