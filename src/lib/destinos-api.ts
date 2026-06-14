// Destinos por sessão — fonte única é o backend (multiusuário).
// Sempre envia Authorization: Bearer TOKEN.

import { auth } from "@/lib/auth";
import { API_BASE_URL } from "@/services/api";

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const t = auth.getToken();
  return { ...extra, ...(t ? { Authorization: `Bearer ${t}` } : {}) };
}

function extractDestinos(data: any): string[] {
  const arr = Array.isArray(data)
    ? data
    : Array.isArray(data?.destinos)
      ? data.destinos
      : Array.isArray(data?.grupos)
        ? data.grupos
        : Array.isArray(data?.gruposDestino)
          ? data.gruposDestino
          : [];
  return arr
    .map((d: any) =>
      typeof d === "string"
        ? d
        : typeof d?.id === "string"
          ? d.id
          : typeof d?._serialized === "string"
            ? d._serialized
            : String(d ?? ""),
    )
    .filter(Boolean);
}

export const destinosApi = {
  async get(sessaoId: string): Promise<string[]> {
    if (!sessaoId) return [];
    try {
      const res = await fetch(
        `${API_BASE_URL}/destinos/${encodeURIComponent(sessaoId)}`,
        { headers: authHeaders(), cache: "no-store" },
      );
      if (!res.ok) return [];
      const data = await res.json().catch(() => null);
      return extractDestinos(data);
    } catch {
      return [];
    }
  },

  async save(sessaoId: string, destinos: string[]): Promise<boolean> {
    if (!sessaoId) return false;
    try {
      const res = await fetch(
        `${API_BASE_URL}/destinos/${encodeURIComponent(sessaoId)}`,
        {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ destinos }),
        },
      );
      return res.ok;
    } catch {
      return false;
    }
  },
};
