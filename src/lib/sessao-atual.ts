// Sessão WhatsApp atualmente selecionada pelo usuário (preferência de UI).
// Sem default fixo — o id real sempre vem de GET /sessoes.

const STORAGE_KEY = "sessao_atual";
export const DEFAULT_SESSION_ID = "";

export function getSessaoAtual(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function setSessaoAtual(id: string) {
  if (typeof window === "undefined" || !id) return;
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* ignore */
  }
}
