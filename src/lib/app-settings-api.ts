// Cliente HTTP para configurações da interface (branding global + preferências do usuário).

export interface AppSettings {
  projectName: string;
  logoFullUrl: string;
  logoIconUrl: string;
  faviconUrl: string;
  primaryColor: string;
  secondaryColor: string;
  primaryButtonText: string;
  footerText: string;
  topBanner: string;
  showTitleOnLogin: boolean;
  menus: Record<string, boolean>;
  buttons: Record<string, boolean>;
}

export const DEFAULT_SETTINGS: AppSettings = {
  projectName: "Optimus Promo",
  logoFullUrl: "",
  logoIconUrl: "",
  faviconUrl: "",
  primaryColor: "#3b82f6",
  secondaryColor: "#ef4444",
  primaryButtonText: "Entrar",
  footerText: "Automação que vende. Resultados que ficam.",
  topBanner: "",
  showTitleOnLogin: false,
  menus: {
    dashboard: true,
    sessoes: true,
    qrcode: true,
    grupos: true,
    automacao: true,
    campanhas: true,
    ofertas: true,
    "ofertas-nova": true,
    "fila-envio": true,
    integracoes: true,
    configuracoes: true,
  },
  buttons: {
    novaOferta: true,
    enviar: true,
    fila: true,
    editar: true,
    excluir: true,
    testarConexao: true,
    deletarIntegracao: true,
  },
};

function authHeaders(): HeadersInit {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("token");
    if (token) h.Authorization = `Bearer ${token}`;
  }
  return h;
}

export const appSettingsApi = {
  async get(): Promise<AppSettings> {
    try {
      const res = await fetch("/api/app-settings", { headers: authHeaders() });
      if (!res.ok) return DEFAULT_SETTINGS;
      const data = await res.json();
      return { ...DEFAULT_SETTINGS, ...data };
    } catch {
      return DEFAULT_SETTINGS;
    }
  },
  async save(patch: Partial<AppSettings>): Promise<AppSettings> {
    const res = await fetch("/api/app-settings", {
      method: "PUT",
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error(await res.text().catch(() => "Erro ao salvar"));
    return res.json();
  },
  async uploadFile(file: File, kind: "logo-full" | "logo-icon" | "favicon"): Promise<string> {
    // Upload vai pelo servidor (service role) — bypassa RLS e valida admin.
    const form = new FormData();
    form.append("file", file);
    form.append("kind", kind);
    const headers: Record<string, string> = {};
    if (typeof window !== "undefined") {
      const token = localStorage.getItem("token");
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch("/api/app-settings", {
      method: "PUT",
      headers,
      body: form,
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => "Erro no upload");
      throw new Error(msg || "Erro no upload");
    }
    const data = (await res.json()) as { url: string };
    return data.url;
  },
};
