// Helper para detectar plano do usuário e Admin Master a partir do JWT.
// Não altera lógica de backend — só interpreta o token e expõe defaults.

import { auth } from "@/lib/auth";
import { STATUS_API_BASE } from "@/services/status";

export type Plano = "free" | "pro" | "premium" | "admin";

export interface UsuarioInfo {
  isAdminMaster: boolean;
  plano: Plano;
  marketplacesLiberados: string[];
  username?: string;
}

// Plano padrão por marketplace — usado quando o backend não devolve um mapa.
// Admin Master sempre vê tudo.
export const PLANO_MARKETPLACES: Record<Plano, string[]> = {
  free: ["shopee", "magalu"],
  pro: ["shopee", "magalu", "amazon", "mercadolivre"],
  premium: ["shopee", "magalu", "amazon", "mercadolivre", "aliexpress", "awin", "kabum"],
  admin: ["shopee", "magalu", "amazon", "mercadolivre", "aliexpress", "awin", "kabum"],
};

export const PLANO_LABEL: Record<Plano, string> = {
  free: "Free",
  pro: "Pro",
  premium: "Premium",
  admin: "Admin Master",
};

function decodeToken(): any | null {
  const token = auth.getToken();
  if (!token) return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    return JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return null;
  }
}

function detectAdmin(payload: any): boolean {
  if (!payload) return false;
  const flags = [
    payload.isAdmin,
    payload.adminMaster,
    payload.admin_master,
    payload.admin,
    payload.isMaster,
    payload.master,
  ];
  if (flags.some((v) => v === true)) return true;
  const role = String(
    payload.role || payload.perfil || payload.tipo || payload.papel || payload.nivel || "",
  ).toLowerCase();
  if (/admin|master/.test(role)) return true;
  const roles = Array.isArray(payload.roles) ? payload.roles : [];
  if (roles.some((r: any) => /admin|master/i.test(String(r)))) return true;
  // Fallback: username/email indica admin
  const ident = String(
    payload.user || payload.username || payload.email || payload.sub || payload.name || "",
  ).toLowerCase();
  if (/^(admin|master|adminmaster|admin_master|root)$/.test(ident)) return true;
  if (/admin/.test(ident) && /master|root|super/.test(ident)) return true;
  return false;
}

function detectPlano(payload: any): Plano {
  if (!payload) return "free";
  if (detectAdmin(payload)) return "admin";
  const raw = String(payload.plano || payload.plan || payload.subscription || "").toLowerCase();
  if (raw.includes("premium")) return "premium";
  if (raw.includes("pro")) return "pro";
  return "free";
}

/** Retorna info síncrona baseada apenas no JWT. */
export function getUsuarioInfoSync(): UsuarioInfo {
  const payload = decodeToken();
  let isAdminMaster = detectAdmin(payload);
  // Override manual: localStorage.setItem('admin_master','1')
  if (!isAdminMaster && typeof window !== "undefined") {
    if (localStorage.getItem("admin_master") === "1") isAdminMaster = true;
  }
  const plano: Plano = isAdminMaster ? "admin" : detectPlano(payload);
  return {
    isAdminMaster,
    plano,
    marketplacesLiberados: PLANO_MARKETPLACES[plano],
    username: payload?.user || payload?.username || payload?.email,
  };
}

/** GET /admin/planos — só para Admin Master, best-effort. */
export async function fetchPlanos(): Promise<{ ok: boolean; data: any }> {
  const token = auth.getToken();
  if (!token) return { ok: false, data: null };
  try {
    const res = await fetch(`${STATUS_API_BASE}/admin/planos`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: null };
  }
}
