import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import {
  getUserIdFromToken,
  listIntegrations,
  saveIntegration,
  deleteIntegration,
} from "./integracoes.server";

function requireAuth(): { userId: string } {
  const authHeader = getRequestHeader("Authorization");
  const token = authHeader?.replace("Bearer ", "");
  if (!token) throw new Response("Unauthorized", { status: 401 });
  const userId = getUserIdFromToken(token);
  if (!userId) throw new Response("Invalid token", { status: 401 });
  return { userId };
}

export const getIntegracoes = createServerFn({ method: "GET" }).handler(
  async () => {
    const { userId } = requireAuth();
    const rows = await listIntegrations(userId);

    // Transform to map format expected by frontend
    const result: Record<string, any> = {};
    for (const row of rows) {
      const creds = (row.credenciais || {}) as Record<string, string>;
      // Build configurados list (keys that have values)
      const configurados = Object.keys(creds).filter((k) => creds[k]);
      // Build campos without secrets (only non-sensitive fields)
      const SENSITIVE_KEYS = ["cookies", "cookie", "secret", "secretKey", "apiToken"];
      const campos: Record<string, string> = {};
      for (const [k, v] of Object.entries(creds)) {
        if (!SENSITIVE_KEYS.includes(k) && v) {
          campos[k] = v;
        }
      }

      result[row.marketplace] = {
        marketplace: row.marketplace,
        status: row.status || "conectado",
        campos,
        configurados,
        modo: row.modo,
        atualizadoEm: row.updated_at,
      };
    }
    return result;
  },
);

export const postIntegracao = createServerFn({ method: "POST" })
  .inputValidator(
    (data: { marketplace: string; credenciais: Record<string, string>; modo?: string }) => data,
  )
  .handler(async ({ data }) => {
    const { userId } = requireAuth();
    const row = await saveIntegration(userId, data.marketplace, data.credenciais, data.modo);
    return { ok: true, marketplace: data.marketplace, status: row.status };
  });

export const deleteIntegracao = createServerFn({ method: "POST" })
  .inputValidator((data: { marketplace: string }) => data)
  .handler(async ({ data }) => {
    const { userId } = requireAuth();
    await deleteIntegration(userId, data.marketplace);
    return { ok: true, marketplace: data.marketplace };
  });
