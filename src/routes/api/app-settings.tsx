import { createFileRoute } from "@tanstack/react-router";
import { getUserIdFromToken } from "@/server/integracoes.server";
import {
  getAppSettings,
  saveAppSettings,
  getPublicAppSettings,
  uploadBrandingFile,
  isAdminFromToken,
} from "@/server/app-settings.server";

function getToken(request: Request): string | null {
  return request.headers.get("authorization")?.replace("Bearer ", "") || null;
}

function authUser(request: Request): { userId: string; isAdmin: boolean } | Response {
  const token = getToken(request);
  if (!token) return new Response("Unauthorized", { status: 401 });
  const userId = getUserIdFromToken(token);
  if (!userId) return new Response("Invalid token", { status: 401 });
  return { userId, isAdmin: isAdminFromToken(token) };
}

export const Route = createFileRoute("/api/app-settings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const u = authUser(request);
        if (u instanceof Response) {
          const pub = await getPublicAppSettings();
          return Response.json(pub);
        }
        const data = await getAppSettings(u.userId);
        return Response.json(data);
      },
      PUT: async ({ request }) => {
        const u = authUser(request);
        if (u instanceof Response) return u;
        const contentType = request.headers.get("content-type") || "";

        // Upload de arquivo (multipart) — admin-only.
        if (contentType.includes("multipart/form-data")) {
          if (!u.isAdmin) {
            return new Response("Forbidden: admin only", { status: 403 });
          }
          const form = await request.formData();
          const file = form.get("file");
          const kind = String(form.get("kind") || "");
          if (!(file instanceof File)) {
            return new Response("Missing file", { status: 400 });
          }
          if (kind !== "logo-full" && kind !== "logo-icon" && kind !== "favicon") {
            return new Response("Invalid kind", { status: 400 });
          }
          const { url, field } = await uploadBrandingFile(file, kind);
          return Response.json({ url, field });
        }

        const body = await request.json();
        const data = await saveAppSettings(u.userId, body || {}, u.isAdmin);
        return Response.json(data);
      },
    },
  },
});
