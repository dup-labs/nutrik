"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, PrimaryButton } from "@/components/ui";
import {
  cancelSubscription,
  openBillingPortal,
  reactivateSubscription,
  startSubscription,
} from "@/lib/billing/actions";
import { haptic } from "@/lib/haptics";
import { formatBRL } from "@/lib/billing/config";
import type { BillingPlan } from "@/lib/billing/config";
import type { EntitlementState } from "@/lib/billing/entitlement";

const HEADLINE: Record<EntitlementState, { title: string; sub: string }> = {
  exempt: { title: "conta liberada", sub: "sua conta tem acesso livre, sem cobrança. aproveita 💚" },
  active: { title: "assinatura ativa", sub: "seu painel está liberado. obrigado por fazer parte!" },
  trial: { title: "período de teste", sub: "teste tudo à vontade, sem cartão." },
  past_due: { title: "pagamento pendente", sub: "não conseguimos cobrar seu cartão. atualiza pra manter o acesso." },
  canceled: { title: "assinatura cancelada", sub: "seu acesso segue até o fim do período já pago." },
  blocked: { title: "seu teste acabou", sub: "assina pra continuar cuidando dos seus pacientes." },
};

type Busy = "start" | "portal" | "cancel" | "resume" | null;

const ghostButton = {
  height: 38,
  padding: "0 16px",
  borderRadius: "var(--radius-pill)",
  border: "1px solid var(--color-border-strong)",
  background: "transparent",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
  color: "var(--color-text-secondary)",
} as const;

const linkButton = {
  height: 38,
  padding: "0 16px",
  borderRadius: "var(--radius-pill)",
  border: "none",
  background: "transparent",
  fontSize: 13,
  cursor: "pointer",
  color: "var(--color-text-muted)",
  textDecoration: "underline",
  textUnderlineOffset: 3,
} as const;

export function AssinaturaClient({
  state,
  trialDaysLeft,
  periodEnd,
  currentPlan,
  hasCustomer,
  prices,
  savingsPct,
  justSubscribed,
}: {
  state: EntitlementState;
  trialDaysLeft: number;
  periodEnd: string | null;
  currentPlan: BillingPlan | null;
  hasCustomer: boolean;
  prices: { monthly: number; yearly: number };
  savingsPct: number;
  justSubscribed: boolean;
}) {
  const router = useRouter();
  const [plan, setPlan] = useState<BillingPlan>(currentPlan ?? "monthly");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    justSubscribed && (state === "active" || state === "trial")
      ? state === "active"
        ? "assinatura confirmada! seu painel está liberado 🎉"
        : "recebemos sua assinatura. a confirmação chega em instantes."
      : null,
  );
  const [confirmCancel, setConfirmCancel] = useState(false);

  const showSubscribe = state === "trial" || state === "blocked" || (state === "canceled" && !hasCustomer);
  const periodEndLabel = periodEnd ? new Date(periodEnd).toLocaleDateString("pt-BR") : null;

  async function run<T extends { ok: boolean; error?: string }>(kind: Busy, fn: () => Promise<T>) {
    if (busy) return null;
    setError(null);
    setNotice(null);
    setBusy(kind);
    const res = await fn();
    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? "algo deu errado. tenta de novo?");
      return null;
    }
    return res;
  }

  async function handleSubscribe() {
    const res = await run("start", () => startSubscription({ plan }));
    if (res?.url) window.location.href = res.url;
  }

  async function handlePortal() {
    const res = await run("portal", openBillingPortal);
    if (res?.url) window.location.href = res.url;
  }

  async function handleCancel() {
    const res = await run("cancel", cancelSubscription);
    setConfirmCancel(false);
    if (!res) return;
    setNotice("assinatura cancelada. seu acesso segue até o fim do período pago.");
    router.refresh();
  }

  async function handleResume() {
    const res = await run("resume", reactivateSubscription);
    if (!res) return;
    haptic("success");
    setNotice("assinatura reativada 🎉");
    router.refresh();
  }

  const h = HEADLINE[state];

  const planCard = (p: BillingPlan) => {
    const selected = plan === p;
    const price = p === "monthly" ? prices.monthly : prices.yearly;
    return (
      <button
        key={p}
        onClick={() => setPlan(p)}
        style={{
          flex: 1,
          textAlign: "left",
          padding: "16px 18px",
          borderRadius: 14,
          cursor: "pointer",
          border: selected
            ? "2px solid var(--color-orange)"
            : "1px solid var(--color-border-strong)",
          background: selected ? "var(--color-orange-subtle)" : "var(--color-surface-elevated)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: selected ? "var(--color-orange)" : "var(--color-text-secondary)" }}>
            {p === "monthly" ? "mensal" : "anual"}
          </span>
          {p === "yearly" && savingsPct > 0 && (
            <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 20, background: "var(--color-orange)", color: "#fff" }}>
              -{savingsPct}%
            </span>
          )}
        </div>
        <div style={{ marginTop: 6, fontFamily: "var(--font-data)", fontWeight: 700, fontSize: 24 }}>
          {formatBRL(price)}
          <span style={{ fontSize: 13, fontWeight: 500, color: "var(--color-text-muted)" }}>
            {p === "monthly" ? "/mês" : "/ano"}
          </span>
        </div>
      </button>
    );
  };

  return (
    <div style={{ padding: "28px 24px", maxWidth: 640, margin: "0 auto" }}>
      <div style={{ fontFamily: "var(--font-display)", fontWeight: 900, fontSize: 26, letterSpacing: "-0.03em" }}>
        {h.title}
      </div>
      <div style={{ marginTop: 6, fontSize: 14, color: "var(--color-text-secondary)", marginBottom: 24 }}>
        {state === "trial" && trialDaysLeft > 0
          ? `${h.sub} faltam ${trialDaysLeft} ${trialDaysLeft === 1 ? "dia" : "dias"} de teste.`
          : h.sub}
        {state === "canceled" && periodEndLabel ? ` acesso até ${periodEndLabel}.` : ""}
      </div>

      {state === "active" && (
        <Card style={{ padding: "18px 20px", marginBottom: 20 }}>
          <div style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>
            plano <b>{currentPlan === "yearly" ? "anual" : "mensal"}</b>
            {periodEndLabel ? ` · próxima cobrança em ${periodEndLabel}` : ""}
          </div>
          <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button onClick={handlePortal} disabled={busy !== null} style={ghostButton}>
              {busy === "portal" ? "abrindo…" : "cartão e faturas"}
            </button>
            {confirmCancel ? (
              <>
                <button
                  onClick={handleCancel}
                  disabled={busy !== null}
                  style={{ ...ghostButton, border: "none", background: "#c03418", color: "#fff", fontWeight: 700 }}
                >
                  {busy === "cancel" ? "cancelando…" : "confirmar cancelamento"}
                </button>
                <button onClick={() => setConfirmCancel(false)} style={{ ...linkButton, textDecoration: "none" }}>
                  voltar
                </button>
              </>
            ) : (
              <button onClick={() => setConfirmCancel(true)} style={linkButton}>
                cancelar assinatura
              </button>
            )}
          </div>
        </Card>
      )}

      {state === "canceled" && hasCustomer && (
        <Card style={{ padding: "18px 20px", marginBottom: 20 }}>
          <div style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>
            mudou de ideia? reativa e segue no mesmo plano, sem cobrança agora.
          </div>
          <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap" }}>
            <PrimaryButton onClick={handleResume} disabled={busy !== null}>
              {busy === "resume" ? "reativando…" : "reativar assinatura"}
            </PrimaryButton>
          </div>
        </Card>
      )}

      {state === "past_due" && (
        <Card style={{ padding: "18px 20px", marginBottom: 20, border: "1px solid var(--color-orange)" }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>cobrança em aberto</div>
          <div style={{ marginTop: 4, fontSize: 13, color: "var(--color-text-secondary)" }}>
            atualiza o cartão que a gente tenta de novo automaticamente.
          </div>
          <div style={{ marginTop: 14 }}>
            <button
              onClick={handlePortal}
              disabled={busy !== null}
              style={{ ...ghostButton, height: 40, border: "none", background: "var(--color-orange)", color: "#fff", fontWeight: 700 }}
            >
              {busy === "portal" ? "abrindo…" : "atualizar cartão"}
            </button>
          </div>
        </Card>
      )}

      {showSubscribe && (
        <>
          <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
            {planCard("monthly")}
            {planCard("yearly")}
          </div>

          <PrimaryButton onClick={handleSubscribe} disabled={busy !== null}>
            {busy === "start" ? "abrindo pagamento…" : `assinar plano ${plan === "monthly" ? "mensal" : "anual"}`}
          </PrimaryButton>
          <div style={{ marginTop: 10, fontSize: 12, color: "var(--color-text-muted)", textAlign: "center" }}>
            {state === "trial" && trialDaysLeft > 2
              ? "você só é cobrado quando o teste acabar. "
              : ""}
            pagamento seguro pelo Stripe, no cartão de crédito. cancela quando quiser.
          </div>
        </>
      )}

      {error && (
        <div style={{ marginTop: 16, padding: "12px 14px", borderRadius: 10, background: "rgba(192,52,24,0.08)", border: "1px solid rgba(192,52,24,0.3)", fontSize: 13, color: "#c03418" }}>
          {error}
        </div>
      )}
      {notice && (
        <div style={{ marginTop: 16, padding: "12px 14px", borderRadius: 10, background: "var(--color-orange-subtle)", border: "1px solid var(--color-border)", fontSize: 13, color: "var(--color-text-secondary)" }}>
          {notice}
        </div>
      )}
    </div>
  );
}
