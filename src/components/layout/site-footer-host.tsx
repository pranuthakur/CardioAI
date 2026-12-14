"use client";

import { usePathname } from "next/navigation";
import { SiteFooter } from "@/components/layout/site-footer";

const APP_SHELL_PATHS = [
  "/dashboard",
  "/assessment",
  "/results",
  "/history",
  "/account",
  "/about",
];

export function SiteFooterHost() {
  const pathname = usePathname() ?? "/";
  const hasDesktopSidebar = APP_SHELL_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );

  return <SiteFooter className={hasDesktopSidebar ? "pb-32 lg:pb-10 lg:pl-64" : ""} />;
}
