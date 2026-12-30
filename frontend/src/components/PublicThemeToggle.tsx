"use client";

import { usePathname } from "next/navigation";
import { ThemeToggle } from "@/components/ThemeToggle";

export function PublicThemeToggle() {
  const pathname = usePathname();
  if (
    pathname === "/" ||
    pathname === "/en" ||
    pathname === "/studio/create" ||
    pathname === "/studio/agent" ||
    pathname === "/studio/edit" ||
    pathname.startsWith("/studio/workspace")
  ) {
    return null;
  }
  return <ThemeToggle />;
}
