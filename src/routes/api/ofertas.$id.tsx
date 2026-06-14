import { createFileRoute } from "@tanstack/react-router";
import { getUserIdFromToken } from "@/server/integracoes.server";
import {
  deleteOferta,
  updateOfertaStatus,
  type OfertaStatus,
} from "@/server/ofertas.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

function authUser(request: Request): string | Response {
  const token = request.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return new Response("Unauthorized", { status: 401 });
  const userId = getUserIdFromToken(token);
  if (!userId) return new Response("Invalid token", { status: 401 });
  return userId;
}

export const Route = createFileRoute("/api/ofertas/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const u = authUser(request);
        if (u instanceof Response) return u;
        const { data, error } = await supabaseAdmin
          .from("ofertas")
          .select("*")
          .eq("user_id", u)
          .eq("id", params.id)
          .maybeSingle();
        if (error) return new Response(error.message, { status: 500 });
        if (!data) return new Response("Not found", { status: 404 });
        return Response.json(data);
      },
      DELETE: async ({ request, params }) => {
        const u = authUser(request);
        if (u instanceof Response) return u;
        await deleteOferta(u, params.id);
        return Response.json({ ok: true });
      },
      PATCH: async ({ request, params }) => {
        const u = authUser(request);
        if (u instanceof Response) return u;
        const body = (await request.json()) as Record<string, any>;
        if (body.status && Object.keys(body).length === 1) {
          const data = await updateOfertaStatus(u, params.id, body.status as OfertaStatus);
          return Response.json(data);
        }
        const patch: Record<string, any> = { updated_at: new Date().toISOString() };
        const map: Record<string, string> = {
          titulo: "titulo",
          preco: "preco",
          precoAtual: "preco",
          precoAntigo: "preco_antigo",
          imagem: "imagem",
          link: "link",
          linkOriginal: "link",
          linkAfiliado: "link_afiliado",
          marketplace: "marketplace",
          cupom: "cupom",
          categoria: "categoria",
          gruposDestino: "grupos_destino",
          status: "status",
        };
        for (const [k, v] of Object.entries(body)) {
          if (map[k]) patch[map[k]] = v;
        }
        const { data, error } = await supabaseAdmin
          .from("ofertas")
          .update(patch as any)
          .eq("user_id", u)
          .eq("id", params.id)
          .select()
          .single();
        if (error) return new Response(error.message, { status: 500 });
        return Response.json(data);
      },
    },
  },
});
