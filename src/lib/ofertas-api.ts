// Client API for ofertas — calls TanStack Start server routes.
import type { Oferta, OfertaStatus, Marketplace } from "./ofertas";

function authHeaders(): HeadersInit {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("token");
    if (token) h.Authorization = `Bearer ${token}`;
  }
  return h;
}

function normalize(raw: any): Oferta {
  return {
    id: raw.id,
    marketplace: (raw.marketplace || "Outro") as Marketplace,
    titulo: raw.titulo || "",
    precoAntigo: raw.precoAntigo || raw.preco_antigo || "",
    precoAtual: raw.precoAtual || raw.preco || "",
    cupom: raw.cupom || "",
    linkOriginal: raw.linkOriginal || raw.link || "",
    linkAfiliado: raw.linkAfiliado || raw.link_afiliado || "",
    imagem: raw.imagem || "",
    categoria: raw.categoria || "",
    status: (raw.status || "rascunho") as OfertaStatus,
    gruposDestino: Array.isArray(raw.gruposDestino) ? raw.gruposDestino : [],
    criadoEm: raw.createdAt ? new Date(raw.createdAt).getTime() : Date.now(),
  };
}

async function jsonOrThrow(res: Response) {
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json();
}

export const ofertasApi = {
  async list(): Promise<Oferta[]> {
    const res = await fetch("/api/ofertas", { headers: authHeaders() });
    const data = await jsonOrThrow(res);
    return (data as any[]).map(normalize);
  },

  async create(input: Omit<Oferta, "id" | "criadoEm">): Promise<Oferta> {
    const res = await fetch("/api/ofertas", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        titulo: input.titulo,
        preco: input.precoAtual,
        precoAntigo: input.precoAntigo,
        imagem: input.imagem,
        link: input.linkOriginal,
        linkAfiliado: input.linkAfiliado,
        marketplace: input.marketplace,
        cupom: input.cupom,
        categoria: input.categoria,
        gruposDestino: input.gruposDestino,
        status: input.status,
      }),
    });
    return normalize(await jsonOrThrow(res));
  },

  async setStatus(id: string, status: OfertaStatus): Promise<Oferta> {
    const res = await fetch(`/api/ofertas/${id}`, {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({ status }),
    });
    return normalize(await jsonOrThrow(res));
  },

  async remove(id: string): Promise<void> {
    const res = await fetch(`/api/ofertas/${id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    await jsonOrThrow(res);
  },

  async wasSentToday(link: string): Promise<boolean> {
    if (!link) return false;
    const res = await fetch("/api/ofertas/duplicada", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ link }),
    });
    const data = await jsonOrThrow(res);
    return data?.duplicada === true;
  },
};
