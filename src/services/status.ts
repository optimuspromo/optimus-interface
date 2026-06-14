// Serviço único de status — verdade única para QR Code e Disparos.
// Sempre faz fetch em tempo real, sem cache, sem mock, sem estado antigo.

import { DEFAULT_SESSION_ID } from "@/lib/sessao-atual";
import {
  fetchWhatsappSessions,
  fetchWhatsappSessionStatus,
  getPreferredWhatsappSessionId,
  isWhatsappSessionOnline,
} from "@/lib/whatsapp-sessions";

export const STATUS_API_BASE =
  "https://automacao-promocoes-production.up.railway.app";
export const STATUS_SESSION_ID = DEFAULT_SESSION_ID;

export interface SessionStatus {
  status: string | null;
  conectado: boolean;
  raw: any;
  httpStatus: number;
}

export async function fetchSessionStatus(sessionId?: string): Promise<SessionStatus> {
  const id = sessionId || (await getPreferredWhatsappSessionId());
  const sessionFromList = (await fetchWhatsappSessions().catch(() => [])).find((s) => s.id === id);
  const result = await fetchWhatsappSessionStatus(id);
  const data = result.raw;
  const status = result.status;
  return {
    status,
    conectado:
      isWhatsappSessionOnline(sessionFromList) ||
      result.conectado ||
      isWhatsappSessionOnline(data),
    raw: data,
    httpStatus: result.httpStatus,
  };
}

export function statusMessage(status?: string | null): string {
  switch (status) {
    case "open":
      return "WhatsApp conectado ✅";
    case "reconnecting":
      return "Reconectando WhatsApp...";
    case "loggedOut":
      return "Sessão expirada. Clique em resetar e escaneie o QR novamente.";
    case "offline":
      return "WhatsApp offline";
    default:
      return `Status: ${status ?? "desconhecido"}`;
  }
}
