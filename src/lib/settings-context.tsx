import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { appSettingsApi, DEFAULT_SETTINGS, type AppSettings } from "@/lib/app-settings-api";

interface Ctx {
  settings: AppSettings;
  loading: boolean;
  reload: () => Promise<void>;
  save: (patch: Partial<AppSettings>) => Promise<void>;
}

const SettingsContext = createContext<Ctx>({
  settings: DEFAULT_SETTINGS,
  loading: true,
  reload: async () => {},
  save: async () => {},
});

function hexToOklch(hex: string): string {
  // Quick conversion: use hex directly; CSS supports hex in custom props.
  return hex;
}

function applySettingsToDom(s: AppSettings) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (s.primaryColor) {
    root.style.setProperty("--primary", hexToOklch(s.primaryColor));
    root.style.setProperty("--ring", hexToOklch(s.primaryColor));
    root.style.setProperty("--sidebar-primary", hexToOklch(s.primaryColor));
  }
  if (s.secondaryColor) {
    root.style.setProperty("--accent", hexToOklch(s.secondaryColor));
  }
  // Favicon
  if (s.faviconUrl) {
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    link.href = s.faviconUrl;
  }
  // Title
  if (s.projectName) document.title = s.projectName;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const reload = async () => {
    setLoading(true);
    const s = await appSettingsApi.get();
    setSettings(s);
    applySettingsToDom(s);
    setLoading(false);
  };

  const save = async (patch: Partial<AppSettings>) => {
    const s = await appSettingsApi.save(patch);
    setSettings(s);
    applySettingsToDom(s);
  };

  useEffect(() => {
    reload();
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, loading, reload, save }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
