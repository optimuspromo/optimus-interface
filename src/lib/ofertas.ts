// Store local de ofertas (persistência via localStorage).
// Pode ser substituído por chamada ao backend posteriormente.

export type Marketplace = "Shopee" | "Amazon" | "Mercado Livre" | "AliExpress" | "Magalu" | "Awin" | "KaBuM" | "Outro";
export type OfertaStatus = "rascunho" | "na_fila" | "enviada" | "agendada" | "arquivada";

export interface Oferta {
  id: string;
  marketplace: Marketplace;
  titulo: string;
  precoAntigo: string;
  precoAtual: string;
  cupom: string;
  linkOriginal: string;
  linkAfiliado: string;
  imagem: string;
  categoria: string;
  status: OfertaStatus;
  gruposDestino: string[];
  criadoEm: number;
}

// Ofertas vivem no backend (ofertasApi). Este módulo só expõe tipos e
// helpers de formatação/mensagem — nada de localStorage como fonte de dados.

export type MarketplaceId = "shopee" | "amazon" | "mercadolivre" | "aliexpress" | "magalu" | "awin" | "kabum" | "outro";

export function detectMarketplace(link: string): Marketplace {
  const url = (link || "").toLowerCase();
  if (url.includes("kabum")) return "KaBuM";
  if (url.includes("aliexpress") || url.includes("aliexpre.ss") || url.includes("s.click.aliexpress")) return "AliExpress";
  if (url.includes("shopee")) return "Shopee";
  if (url.includes("amazon") || url.includes("amzn")) return "Amazon";
  if (url.includes("mercadolivre") || url.includes("mercadolivr") || url.includes("meli.la") || url.includes("mlb")) return "Mercado Livre";
  if (url.includes("magalu") || url.includes("magazineluiza") || url.includes("magazinevoce")) return "Magalu";
  return "Outro";
}

export function detectMarketplaceId(link: string): MarketplaceId {
  return toMarketplaceId(detectMarketplace(link));
}

export function toMarketplaceId(m: Marketplace | string | undefined | null): MarketplaceId {
  const s = String(m || "").toLowerCase().trim();
  if (s.includes("kabum")) return "kabum";
  if (s.includes("aliexpress") || s === "ali") return "aliexpress";
  if (s.includes("shopee")) return "shopee";
  if (s.includes("amazon")) return "amazon";
  if (s.includes("mercado") || s === "mercadolivre" || s === "ml" || s === "meli") return "mercadolivre";
  if (s.includes("magalu") || s.includes("magazine")) return "magalu";
  if (s.includes("awin")) return "awin";
  return "outro";
}

/**
 * Converte com segurança o valor recebido do backend (string/number) em Number.
 * NUNCA extrai preço de URL, link, pdp_npi ou texto da página.
 * NUNCA usa slice(1)/substring(1)/replace(/^./,"") — preserva o primeiro dígito.
 * Suporta tanto formato BR ("R$ 1.291,40") quanto formato com ponto decimal ("1291.40" / "1253.77").
 */
export function parsePrecoSeguro(valor: unknown): number {
  if (valor === null || valor === undefined || valor === "") return NaN;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : NaN;
  const texto = String(valor).trim();
  const semMoeda = texto.replace("R$", "").replace(/\s/g, "");
  const limpo = semMoeda.includes(",")
    ? semMoeda.replace(/\./g, "").replace(",", ".")
    : semMoeda;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : NaN;
}

export function formatarPrecoSeguro(valor: unknown): string {
  if (valor === null || valor === undefined || valor === "") return "";
  if (typeof valor === "number") {
    if (!Number.isFinite(valor)) return "";
    return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }
  const n = parsePrecoSeguro(valor);
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/**
 * Formata preço para exibição aceitando string, número ou faixa ("X a Y").
 * - Mantém "R$" sem duplicar.
 * - Preserva faixas ("38,97 a 64,90" → "R$ 38,97 a R$ 64,90").
 * - Não retorna vazio quando há valor textual válido.
 */
export function formatarPrecoExibicao(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "number") return formatarPrecoSeguro(valor);
  const texto = String(valor).trim();
  if (!texto || texto === "—") return "";
  // Faixa: "X a Y" / "X - Y" / "X até Y"
  const faixa = texto.split(/\s+(?:a|até|-)\s+/i);
  if (faixa.length === 2) {
    const a = formatarPrecoExibicao(faixa[0]);
    const b = formatarPrecoExibicao(faixa[1]);
    if (a && b) return `${a} a ${b}`;
  }
  // Já tem R$
  if (/r\$/i.test(texto)) {
    return texto.replace(/\s+/g, " ").replace(/r\$\s*/i, "R$ ").trim();
  }
  // Número puro → formata como BRL
  const n = parsePrecoSeguro(texto);
  if (Number.isFinite(n)) {
    return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }
  // Fallback: prefixa R$
  return `R$ ${texto}`;
}

export function gerarMensagem(
  oferta: Pick<Oferta, "titulo" | "precoAntigo" | "precoAtual" | "cupom" | "linkAfiliado"> & { marketplace?: string; avisoCupom?: string; parcelamento?: string; preco?: unknown; priceMin?: unknown; priceMax?: unknown },
): string {
  const anyO = oferta as any;
  // Regra global: precoAtual → preco → priceMin (+ priceMax vira faixa)
  let precoAtualPreview: unknown = oferta.precoAtual;
  if (!precoAtualPreview) precoAtualPreview = anyO.preco;
  if (!precoAtualPreview && anyO.priceMin != null && anyO.priceMin !== "") {
    if (anyO.priceMax != null && anyO.priceMax !== "" && String(anyO.priceMax) !== String(anyO.priceMin)) {
      precoAtualPreview = `${anyO.priceMin} a ${anyO.priceMax}`;
    } else {
      precoAtualPreview = anyO.priceMin;
    }
  }
  const precoAntigoPreview = oferta.precoAntigo;
  const pn = parsePrecoSeguro(precoAtualPreview);
  const pa = parsePrecoSeguro(precoAntigoPreview);
  const fmtPA = formatarPrecoExibicao(precoAntigoPreview);
  const fmtPN = formatarPrecoExibicao(precoAtualPreview);
  // Só exibe "De" se houver desconto real numérico simples (não aplica a faixas).
  const mostrarDe =
    Number.isFinite(pa) && Number.isFinite(pn) && pa > pn && pn > 0;
  const linhas = [
    "🔥 OFERTA ENCONTRADA!",
    "",
    oferta.titulo || "(sem título)",
    "",
  ];
  if (mostrarDe) linhas.push(`❌ De: ${fmtPA}`);
  linhas.push(`✅ Por: ${fmtPN || "—"}`);
  if (mostrarDe) {
    const economia = pa - pn;
    const pct = Math.round((economia / pa) * 100);
    linhas.push(
      `💥 Economia: ${formatarPrecoSeguro(economia)}`,
      `🔥 ${pct}% OFF`,
    );
  }
  const cupom = oferta.cupom?.trim();
  const mp = (oferta.marketplace || "").toString().toLowerCase();
  const aviso = oferta.avisoCupom?.trim();
  const parcelamento = oferta.parcelamento?.trim();
  if (cupom) {
    linhas.push("", `🎟️ Cupom: ${cupom}`, `🎫 Use o cupom ${cupom} para chegar neste valor.`);
    if (parcelamento) linhas.push(parcelamento);
  } else if (aviso || parcelamento) {
    linhas.push("");
    if (aviso) linhas.push(aviso);
    if (parcelamento) linhas.push(parcelamento);
  } else if (mp.includes("shopee")) {
    linhas.push("", "🎟️ Verifique se há cupons disponíveis na página");
  }
  if (mp.includes("aliexpress") || mp.includes("ali express")) {
    linhas.push("", "⚠️ Preço pode variar por moedas, cupom, variação ou impostos. Confira o valor final.");
  }
  linhas.push("", "🛒 Comprar:", oferta.linkAfiliado || "");
  return linhas.join("\n");
}
