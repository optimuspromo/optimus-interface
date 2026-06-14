import { API_BASE_URL } from "@/services/api";
import { getSessaoAtual, setSessaoAtual } from "@/lib/sessao-atual";

export type WhatsappSession = {
  id: string;
  nome?: string;
  tipo?: string;
  status?: string | null;
  state?: string | null;
  conectado?: boolean;
  connected?: boolean;
  isConnected?: boolean;
  [key: string]: any;
};

export type WhatsappSessionStatus = {
  sessionId: string;
  status: string | null;
  conectado: boolean;
  raw: any;
  httpStatus: number;
};

export function whatsappAuthHeaders(extra: Record<string, string> = {}) {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function resolveSessaoId(s: any): string {
  if (!s || typeof s !== "object") return "";
  const candidates = [
    s.id,
    s.sessionId,
    s.session_id,
    s.sessao,
    s.sessionName,
    s.session,
    s._id,
    s.name,
    s.nome,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
  }
  return "";
}

export function normalizeWhatsappSession(raw: any): WhatsappSession {
  const id = resolveSessaoId(raw);
  return { ...raw, id };
}

export function isWhatsappSessionOnline(value: any): boolean {
  const status = String(value?.status ?? value?.state ?? value?.connection ?? "").toLowerCase();
  return (
    value?.conectado === true ||
    value?.connected === true ||
    value?.isConnected === true ||
    status === "open" ||
    status === "online" ||
    status === "ready" ||
    status.includes("connected")
  );
}

export function extractWhatsappSessions(data: any): WhatsappSession[] {
  const list: any[] = Array.isArray(data)
    ? data
    : Array.isArray(data?.sessoes)
      ? data.sessoes
      : Array.isArray(data?.sessions)
        ? data.sessions
        : Array.isArray(data?.data)
          ? data.data
          : [];

  return list.map(normalizeWhatsappSession).filter((s) => Boolean(s.id));
}

export async function fetchWhatsappSessionStatus(sessionId: string): Promise<WhatsappSessionStatus> {
  const res = await fetch(`${API_BASE_URL}/status/${encodeURIComponent(sessionId)}?_=${Date.now()}`, {
    method: "GET",
    cache: "no-store",
    headers: whatsappAuthHeaders({
      "Cache-Control": "no-cache",
      Pragma: "no-cache",
    }),
  });

  const raw = await res.json().catch(() => null);
  const status = raw?.status ?? raw?.state ?? null;
  return {
    sessionId,
    status,
    conectado: isWhatsappSessionOnline(raw),
    raw,
    httpStatus: res.status,
  };
}

export async function fetchWhatsappSessions(): Promise<WhatsappSession[]> {
  const res = await fetch(`${API_BASE_URL}/sessoes`, {
    headers: whatsappAuthHeaders(),
    cache: "no-store",
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => null);
  return extractWhatsappSessions(data);
}

export async function getPreferredWhatsappSessionId(): Promise<string> {
  const stored = getSessaoAtual();
  const sessions = await fetchWhatsappSessions().catch(() => []);
  const selected =
    sessions.find((s) => s.id === stored) ||
    sessions.find(isWhatsappSessionOnline) ||
    sessions[0];

  if (selected?.id) {
    setSessaoAtual(selected.id);
    return selected.id;
  }
  return stored;
}