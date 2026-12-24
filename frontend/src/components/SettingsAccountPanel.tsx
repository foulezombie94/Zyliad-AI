"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/LanguageProvider";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";
import type { MeResponse } from "@/lib/types";

export function SettingsAccountPanel({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const { t } = useLanguage();
  const [me, setMe] = useState<MeResponse | null>(null);

  useEffect(() => {
    api<MeResponse>("/v1/me").then(setMe).catch(() => undefined);
  }, []);

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  const rows = [
    { label: t.email, value: me?.email ?? "—" },
    { label: t.displayName, value: me?.display_name ?? "—" },
    { label: t.workspace, value: me?.workspace_id ?? "—" },
    { label: t.creditsBalance, value: me?.credits ?? "—" },
  ];

  return (
    <div className={compact ? "px-5 py-5" : "mx-auto max-w-2xl px-4 py-8 md:px-8"}>
      <p className="text-[11px] font-medium tracking-[0.16em] text-[#6f6f6f] uppercase">
        {t.settings}
      </p>
      <h1 className="mt-2 text-2xl font-semibold text-white">
        {t.settingsAccountTitle}
      </h1>
      <p className="mt-2 max-w-xl text-sm leading-6 text-[#8a8a8a]">
        {t.settingsAccountBody}
      </p>

      <div className="mt-6 overflow-hidden rounded-2xl ring-1 ring-white/[0.06]">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-4 border-b border-white/[0.06] bg-[#1c1e21] px-4 py-3 last:border-b-0"
          >
            <span className="text-[13px] text-[#8a8a8a]">{row.label}</span>
            <span className="truncate font-mono text-[13px] text-white">{row.value}</span>
          </div>
        ))}
      </div>

      <Button
        variant="secondary"
        className="mt-6 h-10 rounded-xl"
        onClick={logout}
      >
        {t.signOut}
      </Button>
    </div>
  );
}
