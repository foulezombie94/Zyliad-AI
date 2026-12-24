"use client";

import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Check, Coins, History } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { MeResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

type LedgerEntry = {
  id: string;
  entry_type: string;
  amount: number;
  balance_after: number;
  created_at: string;
};

function formatLedgerType(entryType: string, locale: string) {
  const key = entryType.toLowerCase();
  if (locale === "en") {
    if (key.includes("signup")) return "Welcome credits";
    if (key.includes("reserve")) return "Generation reserved";
    if (key.includes("capture")) return "Generation confirmed";
    if (key.includes("refund")) return "Generation refund";
    if (key.includes("purchase") || key.includes("topup")) return "Credits purchase";
    return entryType.replace(/_/g, " ");
  }
  if (key.includes("signup")) return "Crédits de bienvenue";
  if (key.includes("reserve")) return "Réservation génération";
  if (key.includes("capture")) return "Validation génération";
  if (key.includes("refund")) return "Remboursement";
  if (key.includes("purchase") || key.includes("topup")) return "Achat de crédits";
  return entryType.replace(/_/g, " ");
}

export function CreditsPanel({ compact = false }: { compact?: boolean }) {
  const { locale, t } = useLanguage();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      api<MeResponse>("/v1/me").catch(() => null),
      api<LedgerEntry[]>("/v1/credits").catch(() => []),
    ])
      .then(([meData, ledgerData]) => {
        if (!active) return;
        if (meData) setMe(meData);
        setLedger(ledgerData);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const plans = [
    {
      name: "Basic",
      credits: t.planBasicCredits,
      surface: "bg-[#23262a] text-white",
      badgeClass: "",
      buttonClass:
        "border border-white/15 bg-white/10 text-white",
      cta: t.planCurrent,
      current: true,
    },
    {
      name: "Pro",
      credits: t.planProCredits,
      surface: "bg-gradient-to-br from-[#d1fe17] to-[#8db116] text-[#111316]",
      badgeClass: "border-transparent bg-[#111316] text-[#d1fe17]",
      buttonClass:
        "bg-[#111316] text-white opacity-90",
      cta: t.planSoon,
      current: false,
    },
    {
      name: "Max",
      credits: t.planMaxCredits,
      surface: "bg-gradient-to-br from-[#ff005b] to-[#7c1de8] text-white",
      badgeClass: "",
      buttonClass:
        "bg-white text-[#111316] opacity-90",
      cta: t.planSoon,
      current: false,
    },
  ];

  const isEn = locale === "en";

  return (
    <div className={compact ? "px-4 py-4 sm:px-5 sm:py-5" : "mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-8"}>
      {/* Header balance card */}
      <div
        className={cn(
          "flex items-center justify-between gap-3 rounded-2xl bg-[#101114] ring-1 ring-white/[0.07]",
          compact ? "p-4" : "p-5 md:p-6",
        )}
      >
        <div className="min-w-0">
          <p className="text-[11px] font-medium tracking-[0.18em] text-[#828282] uppercase">
            {t.billing}
          </p>
          <div className="mt-1.5 flex items-baseline gap-2.5">
            {loading ? (
              <Skeleton className="h-9 w-24 rounded-lg bg-white/[0.08]" />
            ) : (
              <h1
                className={cn(
                  "hf-display font-semibold tracking-tight text-white",
                  compact ? "text-3xl" : "text-4xl",
                )}
              >
                {me?.credits ?? 0}
              </h1>
            )}
            <span className="text-sm font-medium text-[#9a9a9a]">{t.creditsTitle}</span>
          </div>
          <p className="mt-1.5 text-xs text-[#828282] sm:text-sm">{t.creditsCost}</p>
        </div>

        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#d1fe17]/10 text-[#d1fe17] ring-1 ring-[#d1fe17]/25">
          <Coins size={22} />
        </span>
      </div>

      {/* Plans grid */}
      <div
        className={cn(
          "grid gap-3 sm:grid-cols-3",
          compact ? "mt-4" : "mt-6",
        )}
      >
        {plans.map((plan) => (
          <Card
            key={plan.name}
            className="flex flex-col overflow-hidden rounded-2xl border-0 bg-[#1a1c20] py-0 ring-1 ring-white/[0.07]"
          >
            <div className={cn("p-4", plan.surface)}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold tracking-tight">{plan.name}</h2>
                {plan.name === "Pro" ? (
                  <Badge variant="outline" className={cn("rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider", plan.badgeClass)}>
                    {t.recommended}
                  </Badge>
                ) : null}
              </div>
              <p className="mt-1 text-xs font-medium opacity-85">{plan.credits}</p>
              <button
                type="button"
                disabled
                className={cn(
                  "mt-3.5 flex h-9 w-full cursor-default items-center justify-center rounded-xl text-xs font-semibold transition-opacity",
                  plan.buttonClass,
                )}
              >
                {plan.cta}
              </button>
            </div>
            <CardContent className="space-y-1.5 p-4 text-xs text-[#a0a0a0]">
              <p className="flex items-center gap-2">
                <Check size={13} className="shrink-0 text-[#d1fe17]" />
                <span>{t.planStudio}</span>
              </p>
              <p className="flex items-center gap-2">
                <Check size={13} className="shrink-0 text-[#d1fe17]" />
                <span>{t.planCategories}</span>
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Ledger history */}
      <div className={compact ? "mt-5" : "mt-8"}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History size={15} className="text-[#828282]" />
            <h2 className="text-sm font-medium text-white">
              {isEn ? "Credits history" : "Historique des crédits"}
            </h2>
          </div>
          {!loading && ledger.length > 0 ? (
            <span className="text-xs text-[#828282]">
              {ledger.length} {isEn ? "entries" : "mouvements"}
            </span>
          ) : null}
        </div>

        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Skeleton key={idx} className="h-14 rounded-xl bg-white/[0.05]" />
            ))}
          </div>
        ) : ledger.length === 0 ? (
          <div className="rounded-xl bg-[#101114] px-4 py-8 text-center text-xs text-[#828282] ring-1 ring-white/[0.06]">
            {isEn ? "No credit activity yet." : "Aucun mouvement de crédits pour le moment."}
          </div>
        ) : (
          <div className="space-y-2">
            {ledger.map((entry) => {
              const positive = entry.amount > 0;
              const negative = entry.amount < 0;
              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-[#101114] px-3.5 py-2.5 ring-1 ring-white/[0.06]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-lg",
                        positive
                          ? "bg-[#d1fe17]/10 text-[#d1fe17]"
                          : negative
                            ? "bg-[#ff005b]/10 text-[#ff6b8f]"
                            : "bg-white/[0.05] text-[#828282]",
                      )}
                    >
                      {positive ? (
                        <ArrowDownLeft size={14} />
                      ) : negative ? (
                        <ArrowUpRight size={14} />
                      ) : (
                        <Check size={14} />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-white">
                        {formatLedgerType(entry.entry_type, locale)}
                      </div>
                      <div className="text-[11px] text-[#828282]">
                        {new Date(entry.created_at).toLocaleString(
                          isEn ? "en-US" : "fr-FR",
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono text-sm">
                    <div
                      className={cn(
                        "font-semibold",
                        positive
                          ? "text-[#d1fe17]"
                          : negative
                            ? "text-[#ff6b8f]"
                            : "text-[#9a9a9a]",
                      )}
                    >
                      {positive ? `+${entry.amount}` : entry.amount}
                    </div>
                    <div className="text-[11px] text-[#828282]">
                      {t.ledgerBalance} {entry.balance_after}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
