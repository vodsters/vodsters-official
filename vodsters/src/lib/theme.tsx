import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { useEffect, type ReactNode } from "react";

export const THEME_STORAGE_KEY = "vodsters.white-mode";
const WHITE_MODE_CLASS = "white";

type ThemeValue = {
  whiteMode: boolean;
  setWhiteMode: (enabled: boolean) => void;
};

const ThemeContext = createContext<ThemeValue>({
  whiteMode: false,
  setWhiteMode: () => {},
});

function applyWhiteMode(enabled: boolean) {
  document.documentElement.classList.toggle(WHITE_MODE_CLASS, enabled);
  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  themeColor?.setAttribute("content", enabled ? "#ffffff" : "#1a1a1c");
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [whiteMode, setWhiteModeState] = useState(false);

  useEffect(() => {
    let storedWhiteMode = false;
    try {
      storedWhiteMode = localStorage.getItem(THEME_STORAGE_KEY) === "on";
    } catch {
      /* storage unavailable */
    }
    setWhiteModeState(storedWhiteMode);
    applyWhiteMode(storedWhiteMode);
  }, []);

  const setWhiteMode = useCallback((enabled: boolean) => {
    setWhiteModeState(enabled);
    applyWhiteMode(enabled);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, enabled ? "on" : "off");
    } catch {
      /* storage unavailable */
    }
  }, []);

  const value = useMemo(() => ({ whiteMode, setWhiteMode }), [whiteMode, setWhiteMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  return useContext(ThemeContext);
}