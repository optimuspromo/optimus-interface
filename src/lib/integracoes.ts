// Integrações por usuário — fonte da verdade é a API Railway.
// Todas as operações CRUD vão direto para o backend externo.

import { STATUS_API_BASE } from "@/services/status";

export type MarketplaceId = "shopee" | "amazon" | "mercadolivre" | "aliexpress" | "awin" | "magalu";

export type AmazonModo = "api" | "cookies";

export type IntegracaoStatus = "nao_configurado" | "conectado" | "erro";

export interface MarketplaceCampo {
  key: string;
  label: string;
  type?: "text" | "password";
  placeholder?: string;
  secret?: boolean;
  help?: string;
}

export interface MarketplaceMeta {
  id: MarketplaceId;
  nome: string;
  campos: MarketplaceCampo[];
}

export const AMAZON_CAMPOS: Record<AmazonModo, MarketplaceCampo[]> = {
  api: [
    { key: "appId", label: "App ID", placeholder: "Amazon App ID" },
    { key: "accessKey", label: "Access Key", placeholder: "AKIA..." },
    { key: "secretKey", label: "Secret Key", type: "password", secret: true },
  ],
  cookies: [
    { key: "cookies", label: "Cookies", type: "password", placeholder: "Cole aqui os cookies da sessão", secret: true },
    { key: "tag", label: "Tag", placeholder: "ex.: sua-tag-20" },
  ],
};

export const MARKETPLACES_META: MarketplaceMeta[] = [
  {
    id: "shopee",
    nome: "Shopee",
    campos: [
      { key: "appId", label: "App ID", placeholder: "Shopee Affiliate App ID" },
      { key: "secret", label: "Secret", type: "password", placeholder: "Shopee Secret", secret: true },
    ],
  },
  {
    id: "amazon",
    nome: "Amazon",
    campos: AMAZON_CAMPOS.api,
  },
  {
    id: "mercadolivre",
    nome: "Mercado Livre",
    campos: [
      { key: "cookies", label: "Cookies", type: "password", placeholder: "Cole aqui os cookies da sessão", secret: true },
      { key: "tag", label: "Tag", placeholder: "ex.: sua-tag" },
    ],
  },
  {
    id: "aliexpress",
    nome: "AliExpress",
    campos: [
      { key: "appKey", label: "App Key" },
      { key: "secret", label: "Secret", type: "password", secret: true },
      { key: "trackingId", label: "Tracking ID", placeholder: "default" },
    ],
  },
  {
    id: "magalu",
    nome: "Magalu",
    campos: [
      { key: "promoterId", label: "Promoter ID", placeholder: "ex.: d1egopc" },
    ],
  },
  {
    id: "awin",
    nome: "Awin",
    campos: [
      { key: "publisherId", label: "Publisher ID", placeholder: "ex.: 2649374" },
      { key: "apiToken", label: "API Token", type: "password", placeholder: "Token Awin", secret: true },
      { key: "loja", label: "Loja/Anunciante", placeholder: "ex.: kabum" },
      { key: "advertiserId", label: "Advertiser ID (opcional)", placeholder: "ex.: 12345", help: "ID do anunciante/programa da Awin usado para gerar links afiliados automáticos." },
    ],
  },
];

/** Campos obrigatórios por marketplace para validar status "Incompleto". */
export const REQUIRED_FIELDS: Record<MarketplaceId, string[]> = {
  shopee: ["appId", "secret"],
  amazon: ["appId"], // accessKey/secretKey ou cookies dependem do modo
  mercadolivre: ["cookies", "tag"],
  aliexpress: ["appKey", "secret", "trackingId"],
  awin: ["publisherId", "apiToken"],
  magalu: ["promoterId"],
};

export interface IntegracaoEstado {
  marketplace: MarketplaceId;
  status: IntegracaoStatus;
  campos?: Record<string, string>;
  configurados?: string[];
  modo?: AmazonModo | string;
  ultimoErro?: string;
  atualizadoEm?: string | number;
}

function getToken(): string | null {
  return typeof window !== "undefined" ? localStorage.getItem("token") : null;
}

function authHeaders(): Record<string, string> {
  const token = getToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function canonicalCredentialKey(key: string): string {
  const normalized = key.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  const aliases: Record<string, string> = {
    appid: "appId",
    secret: "secret",
    tag: "tag",
    cookies: "cookies",
    appkey: "appKey",
    trackingid: "trackingId",
    publisherid: "publisherId",
    apitoken: "apiToken",
    promoterid: "promoterId",
    accesskey: "accessKey",
    secretkey: "secretKey",
    advertiserid: "advertiserId",
    loja: "loja",
  };
  return aliases[normalized] || key;
}

function addCredentialFields(target: Record<string, string>, raw: any) {
  if (!raw || typeof raw !== "object") return;
  for (const [k, v] of Object.entries(raw)) {
    if ((typeof v === "string" || typeof v === "number") && String(v).trim()) {
      target[canonicalCredentialKey(k)] = String(v);
    }
  }
}

/** Regex to detect masked placeholder values that should never be sent. */
const MASKED_PATTERN = /^(cookies|token|secret|•+)\s*configurado[s]?$/i;

/** GET /integracoes — lista integrações salvas no Railway. */
export async function listarIntegracoes(): Promise<{
  ok: boolean;
  status: number;
  data: Record<MarketplaceId, IntegracaoEstado> | any;
}> {
  const token = getToken();
  if (!token) {
    return { ok: false, status: 401, data: { erro: "Usuário não autenticado." } };
  }
  try {
    const res = await fetch(`${STATUS_API_BASE}/integracoes`, {
      method: "GET",
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } catch (err: any) {
    return { ok: false, status: 0, data: { erro: err?.message || "falha de rede" } };
  }
}

/** POST /integracoes/:marketplace — salva integração no Railway. */
export async function salvarIntegracao(
  marketplace: MarketplaceId,
  credenciais: Record<string, string>,
  extra?: Record<string, any>,
): Promise<{ ok: boolean; status: number; data: any }> {
  const token = getToken();
  if (!token) {
    return { ok: false, status: 401, data: { erro: "Usuário não autenticado. Faça login novamente." } };
  }

  // Filter out masked values
  const cleanCreds: Record<string, string> = {};
  for (const [k, v] of Object.entries(credenciais)) {
    if (typeof v === "string" && !MASKED_PATTERN.test(v.trim()) && v.trim() !== "") {
      cleanCreds[k] = v;
    }
  }

  if (Object.keys(cleanCreds).length === 0) {
    return { ok: false, status: 400, data: { erro: "Nenhum dado válido para salvar." } };
  }

  const body: Record<string, any> = { credenciais: cleanCreds };
  if (extra?.modo) body.modo = extra.modo;

  try {
    const res = await fetch(`${STATUS_API_BASE}/integracoes/${marketplace}`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } catch (err: any) {
    return { ok: false, status: 0, data: { erro: err?.message || "falha de rede" } };
  }
}

/** DELETE /integracoes/:marketplace — remove integração no Railway. */
export async function excluirIntegracao(
  marketplace: MarketplaceId,
): Promise<{ ok: boolean; status: number; data: any }> {
  const token = getToken();
  if (!token) {
    return { ok: false, status: 401, data: { erro: "Usuário não autenticado." } };
  }
  try {
    const res = await fetch(`${STATUS_API_BASE}/integracoes/${marketplace}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } catch (err: any) {
    return { ok: false, status: 0, data: { erro: err?.message || "falha de rede" } };
  }
}

/** GET /integracoes?reveal=1 — busca valores reais salvos do usuário autenticado.
 *  O backend retorna todas as integrações do dono do JWT com credenciais reais.
 *  Mantemos fallback para GET /integracoes/:marketplace?reveal=1 (rota legada). */
export async function revelarIntegracao(
  marketplace: MarketplaceId,
): Promise<{ ok: boolean; status: number; campos: Record<string, string> }> {
  const token = getToken();
  if (!token) return { ok: false, status: 401, campos: {} };

  const SKIP = new Set([
    "marketplace", "configurado", "status", "modo", "ultimoErro",
    "atualizadoEm", "campos", "credenciais", "credentials", "configurados",
    "ok", "integracao", "data", "integracoes",
  ]);
  const extractCampos = (raw: any): Record<string, string> => {
    if (!raw || typeof raw !== "object") return {};
    const out: Record<string, string> = {};
    addCredentialFields(out, raw.campos);
    addCredentialFields(out, raw.credenciais);
    addCredentialFields(out, raw.credentials);
    for (const [k, v] of Object.entries(raw)) {
      if (!SKIP.has(k) && (typeof v === "string" || typeof v === "number") && String(v).trim()) {
        out[canonicalCredentialKey(k)] = String(v);
      }
    }
    return out;
  };

  const findEntry = (payload: any): any => {
    const source = payload?.integracoes ?? payload?.data?.integracoes ?? payload?.data ?? payload;
    if (Array.isArray(source)) return source.find((i: any) => i?.marketplace === marketplace);
    if (source && typeof source === "object") {
      if (source[marketplace]) return source[marketplace];
      if (Array.isArray(source.integracoes)) return source.integracoes.find((i: any) => i?.marketplace === marketplace);
      if (source.marketplace === marketplace) return source;
    }
    return null;
  };

  try {
    // Novo endpoint: lista plural com reveal=1
    const res = await fetch(`${STATUS_API_BASE}/integracoes?reveal=1`, {
      method: "GET",
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data) {
      const entry = findEntry(data);
      const campos = extractCampos(entry);
      if (Object.keys(campos).length > 0) {
        return { ok: true, status: res.status, campos };
      }
    }
    // Fallback: rota legada por marketplace
    const res2 = await fetch(`${STATUS_API_BASE}/integracoes/${marketplace}?reveal=1`, {
      method: "GET",
      headers: authHeaders(),
    });
    const data2 = await res2.json().catch(() => null);
    const raw2 = data2?.integracao ?? data2?.data ?? data2 ?? {};
    return { ok: res2.ok, status: res2.status, campos: extractCampos(raw2) };
  } catch (err: any) {
    return { ok: false, status: 0, campos: {} };
  }
}

/** POST /integracoes/:marketplace/test — testa conexão. */
export async function testarConexao(
  marketplace: MarketplaceId,
): Promise<{ ok: boolean; status: number; data: any }> {
  try {
    const res = await fetch(`${STATUS_API_BASE}/integracoes/${marketplace}/test`, {
      method: "POST",
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } catch (err: any) {
    return { ok: false, status: 0, data: { erro: err?.message || "falha de rede" } };
  }
}

/** POST /awin/gerar-link — gera link afiliado Awin a partir da URL original. */
export async function gerarLinkAwin(
  url: string,
): Promise<{ ok: boolean; status: number; data: { ok?: boolean; urlOriginal?: string; linkAfiliado?: string; erro?: string } }> {
  try {
    const res = await fetch(`${STATUS_API_BASE}/awin/gerar-link`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ url }),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok && data?.ok !== false, status: res.status, data: data || {} };
  } catch (err: any) {
    return { ok: false, status: 0, data: { erro: err?.message || "falha de rede" } };
  }
}

export interface ProdutoImportado {
  marketplace?: string;
  titulo?: string;
  precoAntigo?: string;
  precoAtual?: string;
  cupom?: string;
  linkOriginal?: string;
  linkAfiliado?: string;
  imagem?: string;
  categoria?: string;
}

/** POST /importar-produto — backend usa as credenciais salvas do usuário. */
export async function importarProduto(
  marketplace: MarketplaceId,
  url: string,
): Promise<{ ok: boolean; status: number; data: ProdutoImportado | any }> {
  try {
    const res = await fetch(`${STATUS_API_BASE}/importar-produto`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ marketplace, url }),
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
  } catch (err: any) {
    return { ok: false, status: 0, data: { erro: err?.message || "falha de rede" } };
  }
}
