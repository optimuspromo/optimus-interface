// Fila de envio — fonte única é o backend (multiusuário).
// Sempre envia Authorization: Bearer TOKEN. Não usar localStorage.

import { auth } from "@/lib/auth";
import { API_BASE_URL } from "@/services/api";

export type FilaStatus = "pendente" | "enviado" | "erro" | string;

export interface FilaItem {
  id: string;
  ofertaId?: string;
  titulo: string;
  marketplace: string;
  precoAtual: string;
  precoAntigo?: string;
  imagem: string;
  linkAfiliado?: string;
  cupom?: string;
  gruposDestino?: string[];
  status: FilaStatus;
  erro?: string;
  criadoEm?: number;
  enviadoEm?: number;
  [k: string]: any;
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const t = auth.getToken();
  return { ...extra, ...(t ? { Authorization: `Bearer ${t}` } : {}) };
}

function parseTimestamp(value: any): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 0 && value < 1_000_000_000_000 ? value * 1000 : value;
  }
  if (typeof value !== "string" || !value.trim()) return undefined;
  const s = value.trim();
  const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (br) {
    const [, dd, mm, yyRaw, hh = "0", mi = "0", ss = "0"] = br;
    const yy = yyRaw.length === 2 ? `20${yyRaw}` : yyRaw;
    const t = new Date(Number(yy), Number(mm) - 1, Number(dd), Number(hh), Number(mi), Number(ss)).getTime();
    return Number.isFinite(t) ? t : undefined;
  }
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : undefined;
}

function normalize(raw: any, idx: number, fallbackStatus = "pendente"): FilaItem {
  const status = String(raw?.status ?? raw?.situacao ?? fallbackStatus).toLowerCase();
  const sentLike = ["enviado", "enviada", "sent", "done", "success", "sucesso"].includes(status);
  const ts =
    parseTimestamp(raw?.enviadoEm) ??
    parseTimestamp(raw?.enviado_em) ??
    parseTimestamp(raw?.enviadoAt) ??
    parseTimestamp(raw?.sentAt) ??
    parseTimestamp(raw?.sent_at) ??
    parseTimestamp(raw?.dataEnvio) ??
    (sentLike ? parseTimestamp(raw?.updated_at) ?? parseTimestamp(raw?.created_at) ?? parseTimestamp(raw?.criadoEm) : undefined);
  return {
    ...raw,
    id: String(raw?.id ?? raw?._id ?? idx),
    titulo: raw?.titulo ?? raw?.nome ?? "",
    marketplace: raw?.marketplace ?? raw?.loja ?? "",
    precoAtual: raw?.precoAtual ?? raw?.preco ?? "",
    precoAntigo: raw?.precoAntigo ?? "",
    imagem: raw?.imagem ?? raw?.image ?? "",
    linkAfiliado: raw?.linkAfiliado ?? raw?.link ?? "",
    cupom: raw?.cupom ?? "",
    gruposDestino:
      raw?.gruposDestino ?? raw?.grupos ?? raw?.destinos ?? raw?.grupoDestino ?? [],
    status,
    enviadoEm: ts,
  };
}

export const filaApi = {
  async list(): Promise<FilaItem[]> {
    try {
      const res = await fetch(`${API_BASE_URL}/fila`, {
        headers: authHeaders(),
        cache: "no-store",
      });
      if (!res.ok) return [];
      const data = await res.json().catch(() => null);
      // Mesma lógica da tela "Fila de Envio": uma única lista vinda do backend.
      const raw: any[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.fila)
          ? data.fila
          : Array.isArray(data?.itens)
            ? data.itens
            : Array.isArray(data?.items)
              ? data.items
              : Array.isArray(data?.data)
                ? data.data
                : [];

      const normalized = raw.map((item, idx) => normalize(item, idx));

      // Dedup defensivo: por id quando existir, senão por titulo+link+status+criadoEm.
      const seen = new Set<string>();
      const out: FilaItem[] = [];
      for (const it of normalized) {
        const idKey = it.id ? `id:${it.id}` : "";
        const titulo = String(it.titulo || "").trim().toLowerCase();
        const link = String(it.linkAfiliado || (it as any).link || "").trim().toLowerCase();
        const status = String(it.status || "").trim().toLowerCase();
        const criado = String(
          (it as any).criadoEm ?? (it as any).dataEntradaFila ?? it.enviadoEm ?? "",
        ).trim().toLowerCase();
        const comboKey =
          titulo || link || criado
            ? `c:${titulo}|${link}|${status}|${criado}`
            : "";
        const key = idKey || comboKey;
        if (key && seen.has(key)) continue;
        if (key) seen.add(key);
        out.push(it);
      }
      return out;
    } catch {
      return [];
    }
  },

  async add(payload: Record<string, any>): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/fila`, {
        method: "POST",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async enviarAgora(id: number | string): Promise<boolean> {
    try {
      const res = await fetch(
        `${API_BASE_URL}/fila/${encodeURIComponent(String(id))}/enviar-agora`,
        { method: "POST", headers: authHeaders() },
      );
      return res.ok;
    } catch {
      return false;
    }
  },

  async remove(id: number | string): Promise<boolean> {
    try {
      const res = await fetch(
        `${API_BASE_URL}/fila/item/${encodeURIComponent(String(id))}`,
        { method: "DELETE", headers: authHeaders() },
      );
      return res.ok;
    } catch {
      return false;
    }
  },

  async limpar(): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/fila/limpar`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      return res.ok;
    } catch {
      return false;
    }
  },
};
