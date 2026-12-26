"use client";

import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Clapperboard,
  Coins,
  History,
  Info,
  MonitorPlay,
  Palette,
  Sparkles,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { MeResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

const CREDITS_PER_VIDEO = 24;

type LedgerEntry = {
  id: string;
  entry_type: string;
  amount: number;
  balance_after: number;
  created_at: string;
};

type Plan = {
  id: "basic" | "pro" | "max";
  name: string;
  credits: number;
  creditsLabel: string;
  monthly: boolean;
  featured?: boolean;
  current?: boolean;
  tag?: string;
  cta: string;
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

  const isEn = locale === "en";
  const numberLocale = isEn ? "en-US" : "fr-FR";
  const balance = me?.credits ?? 0;
  const videosInBalance = Math.floor(balance / CREDITS_PER_VIDEO);

  const plans: Plan[] = [
    {
      id: "basic",
      name: "Basic",
      credits: 120,
      creditsLabel: t.planBasicCredits,
      monthly: false,
      current: true,
      tag: t.paywallBasicTag,
      cta: t.planCurrent,
    },
    {
      id: "pro",
      name: "Pro",
      credits: 600,
      creditsLabel: t.planProCredits,
      monthly: true,
      featured: true,
      tag: t.recommended,
      cta: t.paywallSoonCta,
    },
    {
      id: "max",
      name: "Max",
      credits: 1800,
      creditsLabel: t.planMaxCredits,
      monthly: true,
      cta: t.paywallSoonCta,
    },
  ];

  const benefits = [
    {
      icon: Clapperboard,
      title: t.paywallBenefitStudioTitle,
      body: t.paywallBenefitStudioBody,
    },
    {
      icon: Palette,
      title: t.paywallBenefitThemesTitle,
      body: t.paywallBenefitThemesBody,
    },
    {
      icon: MonitorPlay,
      title: t.paywallBenefitExportTitle,
      body: t.paywallBenefitExportBody,
    },
  ];

  return (
    <div className={cn("zy-credits-panel", compact ? "px-4 py-4 sm:px-5 sm:py-5" : "mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8")}>
      {/* Hero: promise + live balance */}
      <section
        className={cn(
          "relative overflow-hidden rounded-3xl bg-[#ffffff] ring-1 ring-[#1c1c19]/[0.07]",
          compact ? "p-4 sm:p-5" : "p-5 sm:p-7 md:p-8",
        )}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-[#f4f9dd] blur-3xl"
        />
        <div
          className={cn(
            "relative flex flex-col gap-5",
            compact ? "" : "lg:flex-row lg:items-end lg:justify-between lg:gap-8",
          )}
        >
          <div className="max-w-xl">
            <p className="text-[11px] font-medium tracking-[0.18em] text-[#6b6c66] uppercase">
              {t.paywallEyebrow}
            </p>
            <h1
              className={cn(
                "hf-display mt-2 font-semibold tracking-tight text-[#1c1c19] uppercase",
                compact
                  ? "text-2xl leading-tight sm:text-3xl"
                  : "text-3xl leading-[1.05] sm:text-4xl md:text-5xl",
              )}
            >
              {t.paywallHeroTitle}
            </h1>
            <p
              className={cn(
                "mt-2.5 text-[#6b6c66]",
                compact ? "text-xs leading-5" : "text-sm leading-6 md:text-base",
              )}
            >
              {t.paywallHeroBody}
            </p>
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1c1c19]/[0.05] px-2.5 py-1 text-[11px] text-[#55564f] ring-1 ring-[#1c1c19]/[0.06]">
                <Sparkles size={12} className="text-[#55750a]" />
                {t.promo}
              </span>
            </div>
          </div>

          <div
            className={cn(
              "shrink-0 rounded-2xl bg-[#ffffff]/85 ring-1 ring-[#1c1c19]/[0.08] backdrop-blur",
              compact ? "p-4" : "p-4 sm:p-5 lg:min-w-[270px]",
            )}
          >
            <div className="flex items-center justify-between gap-4">
              <p className="text-[11px] font-medium tracking-[0.16em] text-[#6b6c66] uppercase">
                {t.paywallBalance}
              </p>
              <span className="grid size-8 place-items-center rounded-lg bg-[#eaf3c4] text-[#55750a] ring-1 ring-[#1c1c19]/14">
                <Coins size={15} />
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              {loading ? (
                <Skeleton className="h-9 w-24 rounded-lg bg-[#1c1c19]/[0.08]" />
              ) : (
                <span
                  className={cn(
                    "hf-display font-semibold leading-none tracking-tight text-[#1c1c19]",
                    compact ? "text-4xl" : "text-5xl",
                  )}
                >
                  {balance.toLocaleString(numberLocale)}
                </span>
              )}
              <span className="text-sm font-medium text-[#6b6c66]">{t.creditsTitle}</span>
            </div>
            <div className="mt-3 border-t border-[#1c1c19]/[0.07] pt-2.5 text-xs text-[#6b6c66]">
              {loading ? (
                <Skeleton className="h-4 w-44 rounded bg-[#1c1c19]/[0.06]" />
              ) : (
                <p>
                  <span className="font-semibold text-[#55750a]">≈ {videosInBalance}</span>{" "}
                  {t.paywallBalanceApprox}
                </p>
              )}
              <p className="mt-1 text-[11px] leading-5 text-[#6b6c66]">{t.creditsCost}</p>
            </div>
          </div>
        </div>
      </section>

      {/* What the balance unlocks */}
      <div className={cn("grid gap-3 sm:grid-cols-3", compact ? "mt-3" : "mt-4")}>
        {benefits.map((benefit) => {
          const Icon = benefit.icon;
          return (
            <div
              key={benefit.title}
              className="rounded-2xl bg-[#ffffff] p-4 ring-1 ring-[#1c1c19]/[0.06]"
            >
              <span className="grid size-9 place-items-center rounded-xl bg-[#eaf3c4] text-[#55750a] ring-1 ring-[#1c1c19]/12">
                <Icon size={16} />
              </span>
              <h2 className="mt-3 text-sm font-semibold text-[#1c1c19]">{benefit.title}</h2>
              <p className="mt-1 text-xs leading-5 text-[#6b6c66]">{benefit.body}</p>
            </div>
          );
        })}
      </div>

      {/* Plans */}
      <div className={compact ? "mt-6" : "mt-9"}>
        <div>
          <p className="text-[11px] font-medium tracking-[0.18em] text-[#6b6c66] uppercase">
            {t.paywallPlansEyebrow}
          </p>
          <h2
            className={cn(
              "hf-display mt-1 font-semibold uppercase tracking-tight text-[#1c1c19]",
              compact ? "text-xl" : "text-2xl md:text-3xl",
            )}
          >
            {t.paywallPlansTitle}
          </h2>
          <p className="mt-1 text-xs text-[#6b6c66] sm:text-sm">{t.paywallPlansLead}</p>
        </div>

        <div className={cn("grid gap-3 sm:grid-cols-3", compact ? "mt-4" : "mt-5")}>
          {plans.map((plan) => {
            const videos = Math.floor(plan.credits / CREDITS_PER_VIDEO);
            return (
              <div
                key={plan.id}
                className={cn(
                  "relative flex flex-col overflow-hidden rounded-2xl p-4 ring-1 sm:p-5",
                  plan.featured
                    ? "bg-[linear-gradient(160deg,#f3fad2,#ffffff_46%)] ring-[#1c1c19]/42"
                    : "bg-[#ffffff] ring-[#1c1c19]/[0.07]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="hf-display text-lg font-semibold tracking-tight text-[#1c1c19] uppercase">
                    {plan.name}
                  </h3>
                  {plan.tag ? (
                    <Badge
                      variant="outline"
                      className={cn(
                        "rounded-md border-transparent px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase",
                        plan.featured
                          ? "bg-[#d1fe17] text-[#1c1c19]"
                          : "bg-[#1c1c19]/[0.06] text-[#6b6c66]",
                      )}
                    >
                      {plan.tag}
                    </Badge>
                  ) : null}
                </div>

                <p className="mt-3 text-base font-semibold text-[#1c1c19]">{plan.creditsLabel}</p>
                <p className="mt-1 text-xs text-[#6b6c66]">
                  ≈ {videos} {plan.monthly ? t.paywallVideosMonth : t.paywallVideos}
                </p>

                <ul className="mt-4 space-y-1.5 text-xs text-[#6b6c66]">
                  <li className="flex items-start gap-2">
                    <Check size={13} className="mt-0.5 shrink-0 text-[#55750a]" />
                    <span>{t.planStudio}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check size={13} className="mt-0.5 shrink-0 text-[#55750a]" />
                    <span>{t.planCategories}</span>
                  </li>
                </ul>

                <div className="mt-auto pt-5">
                  <p className="mb-2 text-[11px] text-[#6b6c66]">
                    {plan.monthly ? t.paywallPricePending : t.paywallBasicNote}
                  </p>
                  <button
                    type="button"
                    disabled
                    className={cn(
                      "flex h-10 w-full cursor-default items-center justify-center rounded-xl text-xs font-semibold",
                      plan.current
                        ? "bg-[#1c1c19]/[0.06] text-[#1c1c19] ring-1 ring-[#1c1c19]/10"
                        : plan.featured
                          ? "bg-[#d1fe17] text-[#1c1c19] opacity-75"
                          : "bg-[#1c1c19]/[0.08] text-[#1c1c19] ring-1 ring-[#1c1c19]/10",
                    )}
                  >
                    {plan.cta}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div
          className={cn(
            "flex items-start gap-2.5 rounded-xl bg-[#ffffff] px-3.5 py-3 text-xs leading-5 text-[#6b6c66] ring-1 ring-[#1c1c19]/[0.06]",
            compact ? "mt-3" : "mt-4",
          )}
        >
          <Info size={14} className="mt-0.5 shrink-0 text-[#55750a]" />
          <p>{t.paywallBillingNote}</p>
        </div>
      </div>

      {/* Ledger history */}
      <div className={compact ? "mt-6" : "mt-9"}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History size={15} className="text-[#6b6c66]" />
            <h2 className="text-sm font-medium text-[#1c1c19]">
              {isEn ? "Credits history" : "Historique des crédits"}
            </h2>
          </div>
          {!loading && ledger.length > 0 ? (
            <span className="text-xs text-[#6b6c66]">
              {ledger.length} {isEn ? "entries" : "mouvements"}
            </span>
          ) : null}
        </div>

        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, idx) => (
              <Skeleton key={idx} className="h-14 rounded-xl bg-[#1c1c19]/[0.05]" />
            ))}
          </div>
        ) : ledger.length === 0 ? (
          <div className="rounded-xl bg-[#ffffff] px-4 py-8 text-center text-xs text-[#6b6c66] ring-1 ring-[#1c1c19]/[0.06]">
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
                  className="flex items-center justify-between gap-3 rounded-xl bg-[#ffffff] px-3.5 py-2.5 ring-1 ring-[#1c1c19]/[0.06]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-lg",
                        positive
                          ? "bg-[#eaf3c4] text-[#55750a]"
                          : negative
                            ? "bg-[#fde8ee] text-[#b5104a]"
                            : "bg-[#1c1c19]/[0.05] text-[#6b6c66]",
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
                      <div className="truncate text-sm font-medium text-[#1c1c19]">
                        {formatLedgerType(entry.entry_type, locale)}
                      </div>
                      <div className="text-[11px] text-[#6b6c66]">
                        {new Date(entry.created_at).toLocaleString(numberLocale)}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right font-mono text-sm">
                    <div
                      className={cn(
                        "font-semibold",
                        positive
                          ? "text-[#55750a]"
                          : negative
                            ? "text-[#b5104a]"
                            : "text-[#6b6c66]",
                      )}
                    >
                      {positive ? `+${entry.amount}` : entry.amount}
                    </div>
                    <div className="text-[11px] text-[#6b6c66]">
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
