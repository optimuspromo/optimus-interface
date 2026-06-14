import { createFileRoute } from "@tanstack/react-router";
import { getUserIdFromToken } from "@/server/integracoes.server";
import {
  listOfertas,
  createOferta,
  type OfertaInput,
} from "@/server/ofertas.server";

function authUser(request: Request): string | Response {
  const token = request.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return new Response("Unauthorized", { status: 401 });
  const userId = getUserIdFromToken(token);
  if (!userId) return new Response("Invalid token", { status: 401 });
  return userId;
}

export const Route = createFileRoute("/api/ofertas/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const u = authUser(request);
        if (u instanceof Response) return u;
        const data = await listOfertas(u);
        return Response.json(data);
      },
      POST: async ({ request }) => {
        const u = authUser(request);
        if (u instanceof Response) return u;
        const body = (await request.json()) as OfertaInput;
        if (!body?.titulo) return new Response("titulo required", { status: 400 });
        const data = await createOferta(u, body);
        return Response.json(data);
      },
    },
  },
});
