// Server-only helpers for ofertas table
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type OfertaStatus = "rascunho" | "na_fila" | "enviada" | "arquivada" | "agendada";

export interface OfertaInput {
  titulo: string;
  preco?: string;
  precoAntigo?: string;
  imagem?: string;
  link?: string;
  linkAfiliado?: string;
  marketplace?: string;
  cupom?: string;
  categoria?: string;
  gruposDestino?: string[];
  status?: OfertaStatus;
}

function toRow(userId: string, input: OfertaInput) {
  return {
    user_id: userId,
    titulo: input.titulo,
    preco: input.preco ?? null,
    preco_antigo: input.precoAntigo ?? null,
    imagem: input.imagem ?? null,
    link: input.link ?? null,
    link_afiliado: input.linkAfiliado ?? null,
    marketplace: input.marketplace ?? null,
    cupom: input.cupom ?? null,
    categoria: input.categoria ?? null,
    grupos_destino: input.gruposDestino ?? [],
    status: input.status ?? "rascunho",
  };
}

export function fromRow(r: any) {
  return {
    id: r.id,
    titulo: r.titulo,
    preco: r.preco ?? "",
    precoAtual: r.preco ?? "",
    precoAntigo: r.preco_antigo ?? "",
    imagem: r.imagem ?? "",
    link: r.link ?? "",
    linkOriginal: r.link ?? "",
    linkAfiliado: r.link_afiliado ?? "",
    marketplace: r.marketplace ?? "",
    cupom: r.cupom ?? "",
    categoria: r.categoria ?? "",
    gruposDestino: Array.isArray(r.grupos_destino) ? r.grupos_destino : [],
    status: r.status as OfertaStatus,
    enviadoEm: r.enviado_em,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function listOfertas(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("ofertas")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []).map(fromRow);
}

export async function createOferta(userId: string, input: OfertaInput) {
  const { data, error } = await supabaseAdmin
    .from("ofertas")
    .insert(toRow(userId, input))
    .select()
    .single();
  if (error) throw new Error(error.message);
  return fromRow(data);
}

export async function updateOfertaStatus(
  userId: string,
  id: string,
  status: OfertaStatus,
  extra?: { enviadoEm?: string },
) {
  const patch: any = { status, updated_at: new Date().toISOString() };
  if (status === "enviada") patch.enviado_em = extra?.enviadoEm ?? new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from("ofertas")
    .update(patch)
    .eq("user_id", userId)
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return fromRow(data);
}

export async function deleteOferta(userId: string, id: string) {
  const { error } = await supabaseAdmin
    .from("ofertas")
    .delete()
    .eq("user_id", userId)
    .eq("id", id);
  if (error) throw new Error(error.message);
  return { ok: true };
}

/** Return true if same link was already sent (status enviada) today by this user. */
export async function alreadySentToday(userId: string, link: string): Promise<boolean> {
  if (!link) return false;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const { data, error } = await supabaseAdmin
    .from("ofertas")
    .select("id")
    .eq("user_id", userId)
    .eq("link", link)
    .eq("status", "enviada")
    .gte("enviado_em", start.toISOString())
    .limit(1);
  if (error) throw new Error(error.message);
  return (data?.length ?? 0) > 0;
}
