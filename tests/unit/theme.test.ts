import { describe, expect, it } from "vitest";
import { runInNewContext } from "node:vm";
import { themeInitScript } from "@/components/theme-provider";

function bootTheme(stored: string | null, systemPrefersDark: boolean) {
  let dark = false;
  const context = {
    localStorage: { getItem: () => stored },
    matchMedia: () => ({ matches: systemPrefersDark }),
    document: {
      documentElement: {
        classList: { toggle: (_name: string, enabled: boolean) => { dark = enabled; } },
        style: { colorScheme: "light" },
      },
    },
  };
  runInNewContext(themeInitScript, context);
  return { dark, colorScheme: context.document.documentElement.style.colorScheme };
}

describe("theme pre-hydration initialization", () => {
  it("restores an explicit dark preference before rendering", () => {
    expect(bootTheme("dark", false)).toEqual({ dark: true, colorScheme: "dark" });
  });

  it("respects an explicit light choice when the OS is dark", () => {
    expect(bootTheme("light", true)).toEqual({ dark: false, colorScheme: "light" });
  });

  it("uses the current OS preference for System mode", () => {
    expect(bootTheme("system", true)).toEqual({ dark: true, colorScheme: "dark" });
    expect(bootTheme("system", false)).toEqual({ dark: false, colorScheme: "light" });
  });
});
