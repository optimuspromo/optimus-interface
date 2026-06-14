// Catálogo oficial de categorias.
// Produtos sem classificação automática caem em "Diversos".

export const CATEGORIA_DIVERSOS = "Diversos";

export const CATEGORIAS: { id: string; label: string }[] = [
  { id: "Alimentos e Mercearia", label: "Alimentos e Mercearia" },
  { id: "Audio TV", label: "Audio TV" },
  { id: "Automotivo", label: "Automotivo" },
  { id: "bebes", label: "Bebês e Acessórios" },
  { id: "Bebidas", label: "Bebidas" },
  { id: "Brinquedos e Artigos Infantis", label: "Brinquedos e Artigos Infantis" },
  { id: "Casa, Móveis e Decoração", label: "Casa, Móveis e Decoração" },
  { id: "Celulares e Smartphones", label: "Celulares e Smartphones" },
  { id: "Computadores e Notebook", label: "Computadores e Notebook" },
  { id: "Eletrodomésticos", label: "Eletrodomésticos" },
  { id: "Eletroportáteis", label: "Eletroportáteis" },
  { id: "Eletrônicos", label: "Eletrônicos" },
  { id: "Esporte e Suplementos", label: "Esporte e Suplementos" },
  { id: "Ferramentas", label: "Ferramentas" },
  { id: "Games e Console", label: "Games e Console" },
  { id: "Gamer e Hardware", label: "Gamer e Hardware" },
  { id: "Limpeza", label: "Limpeza" },
  { id: "Periféricos", label: "Periféricos" },
  { id: "Perfumaria, Farmácia e Beleza", label: "Perfumaria, Farmácia e Beleza" },
  { id: "Pesca e Camping", label: "Pesca e Camping" },
  { id: "Pet Shop e Fazendinha", label: "Pet Shop e Fazendinha" },
  { id: "Roupas e Calçados Infantil", label: "Roupas e Calçados Infantil" },
  { id: "Roupas e Moda Feminina", label: "Roupas e Moda Feminina" },
  { id: "Roupas e Moda Masculina", label: "Roupas e Moda Masculina" },
  { id: "Tênis e Chinelos", label: "Tênis e Chinelos" },
  { id: "Climatização e Ventilação", label: "Climatização e Ventilação" },
  { id: "Iluminação e Elétrica", label: "Iluminação e Elétrica" },
  { id: CATEGORIA_DIVERSOS, label: CATEGORIA_DIVERSOS },
];

const DIVERSOS_ALIASES = new Set([
  "diversos",
  "diversas",
  "diverso",
  "diversa",
  "outros",
  "outras",
  "outro",
  "outra",
  "sem categoria",
  "semcategoria",
  "uncategorized",
  "uncategorised",
  "n/a",
  "na",
]);

// Renomeações: valores antigos que devem ser exibidos com o novo nome.
// Mantém compatibilidade com registros já salvos no backend.
const RENAME_ALIASES: Record<string, string> = {
  "pesca e pescaria": "Pesca e Camping",
};

/**
 * Normaliza qualquer valor de categoria — vindo do backend, de um destino
 * antigo ou de uma oferta sem classificação — para o catálogo oficial.
 * Valores reconhecidos como "outros/diversos" viram "Diversos".
 * Valores vazios também viram "Diversos".
 */
export function normalizarCategoria(value: unknown): string {
  const raw = String(value ?? "").trim();
  if (!raw) return CATEGORIA_DIVERSOS;
  const key = raw.toLowerCase();
  if (DIVERSOS_ALIASES.has(key)) return CATEGORIA_DIVERSOS;
  if (RENAME_ALIASES[key]) return RENAME_ALIASES[key];
  return raw;
}

export function normalizarCategorias(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const out = values.map((v) => normalizarCategoria(v)).filter(Boolean);
  return Array.from(new Set(out));
}
