"use client";

import * as React from "react";

type Theme = "light" | "dark" | "system";
type ThemeContextValue = { theme: Theme; setTheme: (theme: Theme) => void };
const ThemeContext = React.createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<Theme>("system");

  React.useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const stored = window.localStorage.getItem("cardioai-theme");
    const active: Theme = stored === "light" || stored === "dark" || stored === "system" ? stored : theme;
    // The browser bootstrap applies this persisted choice before hydration;
    // syncing React state here keeps the switcher's selected button in step.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (active !== theme) setThemeState(active);
    const apply = () => {
      const resolved = active === "system" ? media.matches : active === "dark";
      document.documentElement.classList.toggle("dark", resolved);
      document.documentElement.style.colorScheme = resolved ? "dark" : "light";
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);

  const setTheme = React.useCallback((next: Theme) => {
    window.localStorage.setItem("cardioai-theme", next);
    setThemeState(next);
  }, []);
  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = React.useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used inside ThemeProvider");
  return value;
}

export const themeInitScript = `(()=>{try{const t=localStorage.getItem('cardioai-theme')||'system';const d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.style.colorScheme=d?'dark':'light'}catch{}})()`;
