"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/components/theme-provider";
const choices = [{ id:"light", name:"Light", Icon:Sun }, { id:"dark", name:"Dark", Icon:Moon }, { id:"system", name:"System", Icon:Monitor }] as const;
export function ThemeSwitcher({ className, compactLabels = false }: { className?: string; compactLabels?: boolean }) {
  const { theme, setTheme } = useTheme();
  return <div aria-label="Color theme" role="group" className={cn("flex w-fit rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-900", className)}>
    {choices.map(({id,name,Icon}) => <button key={id} type="button" aria-label={`${name} theme`} aria-pressed={theme===id} onClick={()=>setTheme(id)} className={`flex min-h-11 flex-none items-center justify-center gap-1 rounded-lg ${compactLabels ? "px-2" : "px-2.5"} text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${theme===id ? "bg-white text-brand-800 shadow-sm dark:bg-slate-700 dark:text-white" : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"}`}><Icon className="size-4" aria-hidden="true"/><span className={compactLabels ? "hidden sm:inline" : undefined}>{name}</span></button>)}
  </div>;
}
