"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  ClipboardList,
  History,
  Info,
  LayoutDashboard,
  Menu,
  ShieldCheck,
  X,
} from "lucide-react";
import { Logo } from "@/components/brand";
import { NAV_ITEMS } from "@/lib/constants";
import { SITE } from "@/config/site";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { AuthNav } from "@/components/auth/auth-nav";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  ClipboardList,
  Activity,
  History,
  Info,
  ShieldCheck,
};

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Primary" className="flex flex-1 flex-col gap-1 px-3">
      {NAV_ITEMS.map((item) => {
        const Icon = ICONS[item.icon] ?? LayoutDashboard;
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex min-h-12 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
              active
                ? "bg-brand-800 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 hover:text-brand-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            )}
          >
            <Icon
              className={cn(
                "size-5 shrink-0 transition-colors",
                active ? "text-teal-300" : "text-slate-400 group-hover:text-brand-600"
              )}
              aria-hidden="true"
            />
            <span className="flex min-w-0 flex-col">
              <span>{item.label}</span>
              <span className={cn("text-[11px] font-normal", active ? "text-brand-100" : "text-slate-500 dark:text-slate-400")}>
                {item.description}
              </span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

function MobilePrimaryNav({ pathname }: { pathname: string }) {
  const items = [
    { href: "/dashboard", label: "Home", Icon: LayoutDashboard },
    { href: "/assessment", label: "Assess", Icon: ClipboardList },
    { href: "/results", label: "Results", Icon: Activity },
    { href: "/history", label: "History", Icon: History },
  ];

  return (
    <nav
      aria-label="Quick navigation"
      className="safe-area-bottom fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-slate-200 bg-white/95 px-2 pt-1.5 shadow-[0_-6px_20px_-18px_rgba(15,23,42,0.55)] backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 lg:hidden"
    >
      {items.map(({ href, label, Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
              active ? "text-brand-800 dark:text-teal-200" : "text-slate-500 dark:text-slate-400"
            )}
          >
            <Icon className={cn("size-5", active && "stroke-[2.5px]")} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarFooter() {
  return (
    <div className="border-t border-slate-200 p-4 dark:border-slate-800">
      <Badge variant="secondary" className="mb-2">{SITE.phase}</Badge>
      <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
        Educational project — not a medical service. v{SITE.version}
      </p>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [prevPathname, setPrevPathname] = React.useState(pathname);
  const menuButtonRef = React.useRef<HTMLButtonElement>(null);
  const closeButtonRef = React.useRef<HTMLButtonElement>(null);
  const dialogRef = React.useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();

  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setMobileOpen(false);
  }

  React.useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mobileOpen]);

  React.useEffect(() => {
    if (!mobileOpen) return;
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const controls = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter((element) => element.offsetParent !== null);
      if (!controls.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <a className="skip-link" href="#main-content">Skip to main content</a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex">
        <div className="border-b border-slate-100 px-5 py-5 dark:border-slate-800">
          <Link href="/dashboard"><Logo /></Link>
        </div>
        <div className="flex flex-1 flex-col py-4">
          <NavList pathname={pathname} />
          <AuthNav stacked />
          <ThemeSwitcher className="mx-3 my-3" />
        </div>
        <SidebarFooter />
      </aside>

      <header className="sticky top-0 z-30 flex min-h-14 items-center gap-3 border-b border-slate-200 bg-white/95 px-3 py-2 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 sm:px-4 lg:hidden">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={mobileOpen}
          aria-haspopup="dialog"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
        <Link href="/dashboard" className="min-w-0 flex-1"><Logo /></Link>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.button
              type="button"
              tabIndex={-1}
              aria-label="Close navigation menu"
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.15 }}
              className="fixed inset-0 z-40 cursor-default bg-brand-950/45 lg:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              ref={dialogRef}
              initial={reduceMotion ? false : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "tween", duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
              className="fixed inset-y-0 left-0 z-50 flex w-80 max-w-[88vw] flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:hidden"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
            >
              <div className="flex min-h-16 items-center justify-between border-b border-slate-100 px-5 py-3 dark:border-slate-800">
                <Logo />
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={() => { setMobileOpen(false); menuButtonRef.current?.focus(); }}
                  aria-label="Close navigation menu"
                  className="inline-flex size-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </div>
              <div className="flex flex-1 flex-col overflow-y-auto py-4">
                <NavList pathname={pathname} onNavigate={() => setMobileOpen(false)} />
                <AuthNav stacked />
                <ThemeSwitcher className="mx-3 my-3" />
              </div>
              <SidebarFooter />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="lg:pl-64">
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:py-10 lg:pb-10">
          {children}
        </main>
      </div>
      <MobilePrimaryNav pathname={pathname} />
    </div>
  );
}
