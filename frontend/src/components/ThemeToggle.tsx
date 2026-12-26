"use client";

import { Moon, Sun } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { useTheme } from "@/components/ThemeProvider";

export function ThemeToggle({ placement = "floating" }: { placement?: "floating" | "sidebar" }) {
  const { mode, toggleMode } = useTheme();
  const { locale } = useLanguage();
  const nextMode = mode === "dark" ? "light" : "dark";
  const label =
    locale === "fr"
      ? `Activer le thème ${nextMode === "light" ? "clair" : "sombre"}`
      : `Switch to ${nextMode} theme`;

  return (
    <button
      type="button"
      onClick={toggleMode}
      aria-label={label}
      title={label}
      className={`zy-theme-toggle${placement === "sidebar" ? " zy-theme-toggle-sidebar" : ""}`}
    >
      {mode === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
      {placement === "floating" ? (
        <span>{locale === "fr" ? (mode === "dark" ? "Clair" : "Sombre") : mode === "dark" ? "Light" : "Dark"}</span>
      ) : null}
    </button>
  );
}
