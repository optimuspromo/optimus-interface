// Server-only helpers for user_integrations table
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type MarketplaceId = "shopee" | "amazon" | "mercadolivre" | "aliexpress" | "awin";

/** Decode JWT payload (no verification — the Railway backend already verified it). */
export function getUserIdFromToken(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1]));
    // Try common claims for user id
    return payload.sub || payload.id || payload.clienteId || payload.user || payload.userId || null;
  } catch {
    return null;
  }
}

export async function listIntegrations(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("user_integrations")
    .select("*")
    .eq("user_id", userId);

  if (error) throw new Error(error.message);
  return data || [];
}

export async function saveIntegration(
  userId: string,
  marketplace: string,
  credenciais: Record<string, string>,
  modo?: string,
) {
  // Upsert: if exists, merge credentials
  const { data: existing } = await supabaseAdmin
    .from("user_integrations")
    .select("credenciais")
    .eq("user_id", userId)
    .eq("marketplace", marketplace)
    .maybeSingle();

  const merged = { ...(existing?.credenciais as Record<string, string> || {}), ...credenciais };

  const { data, error } = await supabaseAdmin
    .from("user_integrations")
    .upsert(
      {
        user_id: userId,
        marketplace,
        credenciais: merged,
        status: "conectado",
        modo: modo || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,marketplace" },
    )
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function deleteIntegration(userId: string, marketplace: string) {
  const { error } = await supabaseAdmin
    .from("user_integrations")
    .delete()
    .eq("user_id", userId)
    .eq("marketplace", marketplace);

  if (error) throw new Error(error.message);
  return { ok: true };
}
