// Usuário logado — GET /me.
// Sempre envia Authorization: Bearer TOKEN.

import { auth } from "@/lib/auth";
import { API_BASE_URL } from "@/services/api";

export interface MeRecursos {
  linkOptimus?: boolean;
  analytics?: boolean;
  cupomInteligente?: boolean;
  disparoManual?: boolean;
  campanhas?: boolean;
  mensageiro?: boolean;
  integracoes?: boolean;
  templatePersonalizado?: boolean;
  [k: string]: any;
}

export interface MeLimites {
  sessoes?: number;
  destinos?: number;
  enviosPorDia?: number;
  creditosMensais?: number;
  [k: string]: any;
}

export interface MeInfo {
  username?: string;
  email?: string;
  plano?: string;
  papel?: string;
  creditos?: number;
  consumo?: number;
  status?: string;
  recursos?: MeRecursos;
  limites?: MeLimites;
  marketplaces?: string[];
  raw?: any;
}

function authHeaders(): Record<string, string> {
  const t = auth.getToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

function pick(obj: any, keys: string[]): any {
  for (const k of keys) {
    if (obj?.[k] !== undefined && obj?.[k] !== null) return obj[k];
  }
  return undefined;
}

/** Best-effort GET /me. Retorna null se backend ainda não expõe. */
export async function fetchMe(): Promise<MeInfo | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/me`, {
      headers: authHeaders(),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data) return null;
    const inner = data?.user ?? data?.usuario ?? data;
    const planoObj =
      data?.plano && typeof data.plano === "object"
        ? data.plano
        : inner?.plano && typeof inner.plano === "object"
          ? inner.plano
          : null;
    return {
      username: pick(inner, ["username", "user", "name", "nome"]),
      email: pick(inner, ["email", "mail"]),
      plano:
        typeof inner?.plano === "string"
          ? inner.plano
          : (planoObj?.nome ?? pick(inner, ["plan", "subscription"])),
      papel: pick(inner, ["papel", "role", "perfil", "tipo"]),
      creditos: Number(pick(inner, ["creditos", "credits", "credit"]) ?? NaN),
      consumo: Number(pick(inner, ["consumo", "usage", "consumed"]) ?? NaN),
      status: pick(inner, ["status", "state"]),
      recursos: (planoObj?.recursos ?? inner?.recursos ?? data?.recursos) || {},
      limites: (planoObj?.limites ?? inner?.limites ?? data?.limites) || {},
      marketplaces:
        planoObj?.marketplaces ?? inner?.marketplaces ?? data?.marketplaces ?? undefined,
      raw: data,
    };
  } catch {
    return null;
  }
}
