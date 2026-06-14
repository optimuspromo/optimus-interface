// Server-only helpers for app_settings table
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export interface AppSettings {
  // Identidade visual (GLOBAL — gerenciado apenas por admin)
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
  // Recursos (menus)
  menus: Record<string, boolean>;
  // Botões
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
    disparos: true,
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

// Chave fixa para a configuração GLOBAL (branding compartilhado para todos).
export const GLOBAL_USER_ID = "__global__";

// Campos de branding que vivem no registro global e são compartilhados.
export const BRANDING_KEYS: (keyof AppSettings)[] = [
  "projectName",
  "logoFullUrl",
  "logoIconUrl",
  "faviconUrl",
  "primaryColor",
  "secondaryColor",
  "primaryButtonText",
  "footerText",
  "topBanner",
  "showTitleOnLogin",
];

function pickBranding(s: Partial<AppSettings>): Partial<AppSettings> {
  const out: Partial<AppSettings> = {};
  for (const k of BRANDING_KEYS) if (k in s) (out as any)[k] = (s as any)[k];
  return out;
}

function omitBranding(s: Partial<AppSettings>): Partial<AppSettings> {
  const out: Partial<AppSettings> = { ...s };
  for (const k of BRANDING_KEYS) delete (out as any)[k];
  return out;
}

/** Decodifica JWT sem validar (já validado upstream). */
export function decodeJwt(token: string): any | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    return JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return null;
  }
}

export function isAdminFromToken(token: string): boolean {
  const p = decodeJwt(token);
  if (!p) return false;
  if (p.isAdmin || p.adminMaster || p.admin_master || p.admin || p.isMaster || p.master) return true;
  const role = String(p.role || p.perfil || p.tipo || p.papel || p.nivel || "").toLowerCase();
  if (/admin|master/.test(role)) return true;
  const roles = Array.isArray(p.roles) ? p.roles : [];
  if (roles.some((r: any) => /admin|master/i.test(String(r)))) return true;
  const ident = String(p.user || p.username || p.email || p.sub || p.name || "").toLowerCase();
  if (/^(admin|master|adminmaster|admin_master|root)$/.test(ident)) return true;
  if (/admin/.test(ident) && /master|root|super/.test(ident)) return true;
  return false;
}

async function readRow(userId: string): Promise<Partial<AppSettings>> {
  const { data, error } = await supabaseAdmin
    .from("app_settings")
    .select("settings")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.settings as Partial<AppSettings>) || {};
}

async function writeRow(userId: string, next: Partial<AppSettings>) {
  const { error } = await supabaseAdmin
    .from("app_settings")
    .upsert(
      [{ user_id: userId, settings: next as any, updated_at: new Date().toISOString() }],
      { onConflict: "user_id" },
    );
  if (error) throw new Error(error.message);
}

function mergeAll(...parts: Partial<AppSettings>[]): AppSettings {
  const out: any = { ...DEFAULT_SETTINGS };
  for (const p of parts) {
    Object.assign(out, p);
    if (p.menus) out.menus = { ...out.menus, ...p.menus };
    if (p.buttons) out.buttons = { ...out.buttons, ...p.buttons };
  }
  return out;
}

export async function getAppSettings(userId: string): Promise<AppSettings> {
  const [globalRow, userRow] = await Promise.all([
    readRow(GLOBAL_USER_ID),
    readRow(userId),
  ]);
  // Branding global sobrescreve sempre; preferências do usuário só para non-branding.
  return mergeAll(omitBranding(userRow), pickBranding(globalRow));
}

export async function getPublicAppSettings(): Promise<AppSettings> {
  const globalRow = await readRow(GLOBAL_USER_ID);
  return mergeAll(pickBranding(globalRow));
}

export async function saveAppSettings(
  userId: string,
  patch: Partial<AppSettings>,
  isAdmin: boolean,
): Promise<AppSettings> {
  const brandingPatch = pickBranding(patch);
  const userPatch = omitBranding(patch);

  // Branding só pode ser alterado por admin — silenciosamente ignorado caso contrário.
  if (isAdmin && Object.keys(brandingPatch).length > 0) {
    const currentGlobal = await readRow(GLOBAL_USER_ID);
    await writeRow(GLOBAL_USER_ID, { ...currentGlobal, ...brandingPatch });
  }

  if (Object.keys(userPatch).length > 0) {
    const currentUser = await readRow(userId);
    const nextUser: Partial<AppSettings> = {
      ...currentUser,
      ...userPatch,
      menus: { ...(currentUser.menus || {}), ...(userPatch.menus || {}) },
      buttons: { ...(currentUser.buttons || {}), ...(userPatch.buttons || {}) },
    };
    await writeRow(userId, nextUser);
  }

  return getAppSettings(userId);
}

/** Faz upload de imagem de branding via service role (bypassa RLS) e grava URL no global. */
export async function uploadBrandingFile(
  file: File,
  kind: "logo-full" | "logo-icon" | "favicon",
): Promise<{ url: string; field: keyof AppSettings }> {
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
  const path = `${kind}/${Date.now()}.${ext}`;
  const arrayBuf = await file.arrayBuffer();
  const { error: upErr } = await supabaseAdmin.storage
    .from("branding")
    .upload(path, new Uint8Array(arrayBuf), {
      upsert: true,
      contentType: file.type || "application/octet-stream",
    });
  if (upErr) throw new Error(upErr.message);

  const { data } = supabaseAdmin.storage.from("branding").getPublicUrl(path);
  const url = data.publicUrl;

  const field: keyof AppSettings =
    kind === "logo-full" ? "logoFullUrl" : kind === "logo-icon" ? "logoIconUrl" : "faviconUrl";

  const currentGlobal = await readRow(GLOBAL_USER_ID);
  await writeRow(GLOBAL_USER_ID, { ...currentGlobal, [field]: url });

  return { url, field };
}
