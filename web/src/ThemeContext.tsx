import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { defaultTheme, themeCssVariables, type Theme } from "../../api/src/theme/presets.js";

interface ThemeContextValue {
  theme: Theme;
  refresh: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue>({ theme: defaultTheme, refresh: async () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(defaultTheme);

  async function refresh() {
    try {
      const response = await fetch("/api/theme");
      if (!response.ok) return;
      const body = await response.json() as { ok: boolean; data: Theme };
      if (body.ok) {
        setTheme(body.data);
        Object.entries(themeCssVariables(body.data)).forEach(([key, value]) => document.documentElement.style.setProperty(key, value));
      }
    } catch {
      // 首屏脚本已应用主题；网络异常时保留当前配色。
    }
  }

  useEffect(() => { void refresh(); }, []);

  return <ThemeContext.Provider value={{ theme, refresh }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
