"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

type ColorMode = "light" | "dark";

type ThemeContextValue = {
  mode: ColorMode;
  toggleMode: () => void;
};

const STORAGE_KEY = "zyliad-color-mode";
const CHANGE_EVENT = "zyliad-color-mode-change";
const ThemeContext = createContext<ThemeContextValue | null>(null);

function readMode(): ColorMode {
  return window.localStorage.getItem(STORAGE_KEY) === "light" ? "light" : "dark";
}

function readServerMode(): ColorMode {
  return "dark";
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function applyMode(mode: ColorMode) {
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.classList.toggle("dark", mode === "dark");
  root.style.colorScheme = mode;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const mode = useSyncExternalStore(subscribe, readMode, readServerMode);

  useEffect(() => {
    applyMode(mode);
  }, [mode]);

  const toggleMode = useCallback(() => {
    const next = readMode() === "dark" ? "light" : "dark";
    window.localStorage.setItem(STORAGE_KEY, next);
    applyMode(next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  const value = useMemo(() => ({ mode, toggleMode }), [mode, toggleMode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider");
  return context;
}

const subscribeHydration = () => () => {};

/**
 * Color mode that is safe to render during SSR/hydration: always starts as the
 * server default ("dark") and switches to the stored mode right after mount.
 */
export function useResolvedColorMode(): ColorMode {
  const { mode } = useTheme();
  const hydrated = useSyncExternalStore(subscribeHydration, () => true, () => false);
  return hydrated ? mode : "dark";
}
