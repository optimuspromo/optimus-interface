import { createFileRoute } from "@tanstack/react-router";
import { getUserIdFromToken } from "@/server/integracoes.server";
import { alreadySentToday } from "@/server/ofertas.server";

export const Route = createFileRoute("/api/ofertas/duplicada")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = request.headers.get("authorization")?.replace("Bearer ", "");
        if (!token) return new Response("Unauthorized", { status: 401 });
        const userId = getUserIdFromToken(token);
        if (!userId) return new Response("Invalid token", { status: 401 });
        const body = (await request.json().catch(() => ({}))) as { link?: string };
        const duplicada = await alreadySentToday(userId, body.link || "");
        return Response.json({ duplicada });
      },
    },
  },
});
