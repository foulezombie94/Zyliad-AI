"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Coins, FolderOpen, Menu, Search, X } from "lucide-react";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { useLanguage } from "@/components/LanguageProvider";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { createClient } from "@/lib/supabase/client";
import { categoryNavLabel, mainCategories } from "@/lib/categories";
import { cn } from "@/lib/utils";

export function TopBar({
  credits,
  signedIn = false,
}: {
  credits?: number;
  signedIn?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { locale, t } = useLanguage();
  const [promoOpen, setPromoOpen] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  const navItems = [
    { href: signedIn ? "/studio" : "/", label: t.explore, match: signedIn ? "/studio" : "/" },
    ...mainCategories.map((item) => ({
      href: signedIn ? item.href : "/login",
      label: categoryNavLabel(item, locale),
      match: item.href,
    })),
  ];

  return (
    <header className="sticky top-0 z-40">
      {promoOpen && (
        <div className="relative flex h-9 items-center justify-center gap-3 bg-[#d1fe17] px-4 text-[12px] font-semibold text-[#1a1a1a]">
          <span className="truncate">
            {t.promo}
          </span>
          <Link
            href={signedIn ? "/studio/production" : "/signup"}
            className="hidden rounded-full bg-[#1a1a1a] px-2.5 py-0.5 text-[11px] text-white sm:inline"
          >
            {t.getStarted}
          </Link>
          <button
            type="button"
            aria-label={t.closeBanner}
            onClick={() => setPromoOpen(false)}
            className="absolute right-3 grid h-6 w-6 place-items-center"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="border-b border-white/[0.06] bg-[#0f1113]/90 backdrop-blur-md">
        <div className="flex h-14 items-center gap-3 px-3 md:px-5">
          <Link href={signedIn ? "/studio" : "/"} className="shrink-0">
            <Logo />
          </Link>

          <nav className="mx-auto hidden min-w-0 items-center gap-0.5 overflow-x-auto lg:flex">
            {navItems.map((item) => {
              const active =
                item.match === "/studio"
                  ? pathname === "/studio"
                  : item.match === "/"
                    ? pathname === "/"
                    : pathname === item.match || pathname.startsWith(`${item.match}/`);
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={cn(
                    "rounded-md px-2.5 py-1.5 text-[13px] transition-colors",
                    active ? "text-[#d1fe17]" : "text-[#828282] hover:text-white",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitch className="hidden sm:inline-flex" />
            <button
              type="button"
              className="hidden h-8 w-8 place-items-center rounded-lg text-[#828282] hover:bg-[#23262a] hover:text-white md:grid"
              aria-label={t.search}
            >
              <Search size={15} strokeWidth={1.9} />
            </button>

            {signedIn ? (
              <>
                <Link
                  href="/studio/credits"
                  className="hidden items-center gap-1 rounded-lg border border-white/[0.06] bg-[#23262a] px-2.5 py-1.5 font-mono text-[12px] text-white sm:inline-flex"
                >
                  <Coins size={12} strokeWidth={1.9} className="text-[#d1fe17]" />
                  {credits ?? "—"}
                </Link>
                <Link
                  href="/studio"
                  className="grid h-8 w-8 place-items-center rounded-lg text-[#828282] hover:bg-[#23262a] hover:text-white"
                >
                  <FolderOpen size={15} strokeWidth={1.9} />
                </Link>
                <Button variant="brand" size="sm" className="h-8 rounded-lg px-3" onClick={logout}>
                  {t.accountShort}
                </Button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden px-2 text-[13px] text-[#828282] hover:text-white sm:inline"
                >
                  {t.login}
                </Link>
                <Button asChild variant="brand" size="sm" className="h-8 rounded-full px-3.5">
                  <Link href="/signup">{t.getStarted}</Link>
                </Button>
              </>
            )}

            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="lg:hidden"
                  aria-label={t.openMenu}
                >
                  <Menu size={18} />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="border-white/10 bg-[#131416] text-white">
                <SheetHeader>
                  <SheetTitle className="text-white">Zyliad AI</SheetTitle>
                </SheetHeader>
                <div className="mt-4 flex flex-col gap-1 px-4">
                  {navItems.map((item) => (
                    <Link
                      key={item.label}
                      href={item.href}
                      onClick={() => setMenuOpen(false)}
                      className="rounded-lg px-3 py-2 text-sm text-[#828282] hover:bg-[#23262a] hover:text-white"
                    >
                      {item.label}
                    </Link>
                  ))}
                  <div className="px-3 py-2">
                    <LanguageSwitch />
                  </div>
                  {!signedIn && (
                    <Link
                      href="/login"
                      onClick={() => setMenuOpen(false)}
                      className="rounded-lg px-3 py-2 text-sm text-[#828282] hover:bg-[#23262a] hover:text-white"
                    >
                      {t.login}
                    </Link>
                  )}
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </header>
  );
}
