import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Loader2, Save, CheckCircle2, XCircle, ShoppingBag, Clock, Zap, Moon,
  Filter, ImageOff, DollarSign, Tag, Flag, Repeat, Info, Plus,
  TrendingUp, Calendar, Ticket, PiggyBank, Send, ArrowRight, Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { STATUS_API_BASE } from "@/services/status";
import { listarIntegracoes } from "@/lib/integracoes";
import { usePermissoes } from "@/lib/permissoes";

export const Route = createFileRoute("/_authenticated/marketplaces")({
  component: MarketplacesPageGuarded,
});

function MarketplacesPageGuarded() {
  const perm = usePermissoes();
  if (perm.carregando) {
    return (
      <div className="flex items-center justify-center p-12 text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Carregando...
      </div>
    );
  }
  if (!perm.can.marketplaces) {
    return (
      <div className="mx-auto max-w-xl p-8">
        <div className="rounded-xl border border-border bg-card p-6 text-center">
          <ShoppingBag className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <h1 className="text-lg font-semibold">Área restrita</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            A tela <strong>Marketplaces</strong> é o painel operacional global
            da plataforma e está disponível apenas para o Admin Master.
          </p>
          <Button asChild variant="outline" className="mt-4">
            <Link to="/dashboard">Voltar ao Dashboard</Link>
          </Button>
        </div>
      </div>
    );
  }
  return <MarketplacesPage />;
}

type MktConfig = {
  ativo: boolean;
  intervaloFarejoMinutos: number;
  limitePorRodada: number;
  descontoMinimo: number;
  precoMinimo: number;
  loja?: string;
};

type GeralConfig = {
  automacaoAtiva: boolean;
  intervaloEnvioMinutos: number;
  horarioInicio: string;
  horarioFim: string;
  pausarMadrugada: boolean;
};

type FiltrosUniversais = {
  bloquearSemImagem: boolean;
  bloquearSemPreco: boolean;
  priorizarCupom: boolean;
  preferirEnvioBrasil: boolean;
  antiRepeticao: boolean;
};

type FullConfig = GeralConfig & {
  marketplaces: Record<string, MktConfig>;
  filtrosUniversais: FiltrosUniversais;
};

// Visual metadata for known marketplaces. Unknown markets fall back to a
// generic style so any new marketplace coming from the backend renders
// automatically without a code change.
const MKT_META: Record<string, { nome: string; cor: string; sigla: string }> = {
  amazon: { nome: "Amazon", cor: "from-orange-500 to-yellow-500", sigla: "a" },
  shopee: { nome: "Shopee", cor: "from-orange-600 to-red-500", sigla: "S" },
  mercadolivre: { nome: "Mercado Livre", cor: "from-yellow-400 to-amber-500", sigla: "ML" },
  aliexpress: { nome: "AliExpress", cor: "from-red-500 to-rose-600", sigla: "Ali" },
  awin: { nome: "Awin", cor: "from-sky-500 to-indigo-600", sigla: "aw" },
  magalu: { nome: "Magalu", cor: "from-blue-500 to-cyan-500", sigla: "mg" },
  americanas: { nome: "Americanas", cor: "from-red-600 to-pink-600", sigla: "am" },
  temu: { nome: "Temu", cor: "from-orange-500 to-pink-500", sigla: "tm" },
  kabum: { nome: "KaBuM", cor: "from-orange-500 to-orange-700", sigla: "kb" },
};

function metaFor(id: string) {
  if (MKT_META[id]) return MKT_META[id];
  const nome = id.charAt(0).toUpperCase() + id.slice(1);
  const sigla = id.slice(0, 2).toLowerCase();
  return { nome, cor: "from-slate-500 to-slate-700", sigla };
}

const DEFAULT_MKT_CFG: MktConfig = {
  ativo: false,
  intervaloFarejoMinutos: 30,
  limitePorRodada: 5,
  descontoMinimo: 20,
  precoMinimo: 20,
};

const DEFAULT_FILTROS: FiltrosUniversais = {
  bloquearSemImagem: true,
  bloquearSemPreco: true,
  priorizarCupom: true,
  preferirEnvioBrasil: true,
  antiRepeticao: true,
};

const DEFAULT_CONFIG: FullConfig = {
  automacaoAtiva: false,
  intervaloEnvioMinutos: 5,
  horarioInicio: "08:00",
  horarioFim: "23:00",
  pausarMadrugada: true,
  marketplaces: {},
  filtrosUniversais: DEFAULT_FILTROS,
};

function authHeaders(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

let rawConfig: any = {};

function normalizeMkt(raw: any): MktConfig {
  const m = raw && typeof raw === "object" ? raw : {};
  const ativo = typeof raw === "boolean" ? raw : (m.ativo ?? DEFAULT_MKT_CFG.ativo);
  return {
    ativo: !!ativo,
    intervaloFarejoMinutos: Number(m.intervaloFarejoMinutos ?? DEFAULT_MKT_CFG.intervaloFarejoMinutos),
    limitePorRodada: Number(m.limitePorRodada ?? DEFAULT_MKT_CFG.limitePorRodada),
    descontoMinimo: Number(m.descontoMinimo ?? DEFAULT_MKT_CFG.descontoMinimo),
    precoMinimo: Number(m.precoMinimo ?? DEFAULT_MKT_CFG.precoMinimo),
    loja: m.loja,
  };
}

function mergeConfig(raw: any): FullConfig {
  const src = raw?.config ?? raw ?? {};
  rawConfig = src;
  const mktSrc: Record<string, any> = (src.marketplaces && typeof src.marketplaces === "object") ? src.marketplaces : {};
  const marketplaces: Record<string, MktConfig> = {};
  for (const k of Object.keys(mktSrc)) {
    marketplaces[k] = normalizeMkt(mktSrc[k]);
  }
  const intervaloEnvio = Number(
    src.intervaloEnvioMinutos ?? src.intervaloMinutos ?? DEFAULT_CONFIG.intervaloEnvioMinutos,
  );
  const fu = src.filtrosUniversais || {};
  return {
    automacaoAtiva: !!(src.automacaoAtiva ?? DEFAULT_CONFIG.automacaoAtiva),
    intervaloEnvioMinutos: intervaloEnvio,
    horarioInicio: String(src.horarioInicio ?? DEFAULT_CONFIG.horarioInicio),
    horarioFim: String(src.horarioFim ?? DEFAULT_CONFIG.horarioFim),
    pausarMadrugada: !!(src.pausarMadrugada ?? DEFAULT_CONFIG.pausarMadrugada),
    marketplaces,
    filtrosUniversais: {
      bloquearSemImagem: !!(fu.bloquearSemImagem ?? DEFAULT_FILTROS.bloquearSemImagem),
      bloquearSemPreco: !!(fu.bloquearSemPreco ?? DEFAULT_FILTROS.bloquearSemPreco),
      priorizarCupom: !!(fu.priorizarCupom ?? DEFAULT_FILTROS.priorizarCupom),
      preferirEnvioBrasil: !!(fu.preferirEnvioBrasil ?? DEFAULT_FILTROS.preferirEnvioBrasil),
      antiRepeticao: !!(fu.antiRepeticao ?? DEFAULT_FILTROS.antiRepeticao),
    },
  };
}

function buildPayload(cfg: FullConfig) {
  const baseMkts = (rawConfig?.marketplaces && typeof rawConfig.marketplaces === "object")
    ? rawConfig.marketplaces
    : {};
  const mergedMkts: Record<string, any> = { ...baseMkts };
  for (const k of Object.keys(cfg.marketplaces)) {
    const prev = (typeof baseMkts[k] === "object" && baseMkts[k]) ? baseMkts[k] : {};
    mergedMkts[k] = { ...prev, ...cfg.marketplaces[k] };
  }
  return {
    ...rawConfig,
    automacaoAtiva: cfg.automacaoAtiva,
    intervaloEnvioMinutos: cfg.intervaloEnvioMinutos,
    intervaloMinutos: cfg.intervaloEnvioMinutos,
    horarioInicio: cfg.horarioInicio,
    horarioFim: cfg.horarioFim,
    pausarMadrugada: cfg.pausarMadrugada,
    marketplaces: mergedMkts,
    filtrosUniversais: cfg.filtrosUniversais,
  };
}

function MarketplacesPage() {
  const [config, setConfig] = useState<FullConfig>(DEFAULT_CONFIG);
  const [configurados, setConfigurados] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [dirty, setDirty] = useState(false);

  const carregar = async () => {
    setLoading(true);
    try {
      const [cfgRes, integRes] = await Promise.all([
        fetch(`${STATUS_API_BASE}/config`, { headers: authHeaders(), cache: "no-store" }),
        listarIntegracoes(),
      ]);
      const cfg = await cfgRes.json().catch(() => ({}));
      const merged = mergeConfig(cfg);

      const configMap: Record<string, boolean> = {};
      if (integRes.ok && integRes.data) {
        const source = integRes.data?.integracoes ?? integRes.data;
        const checkConfig = (raw: any) => raw?.configurado === true || raw?.status === "conectado";
        if (Array.isArray(source)) {
          for (const i of source) {
            const k = i?.marketplace;
            if (k) configMap[k] = checkConfig(i);
          }
        } else if (source && typeof source === "object") {
          for (const k of Object.keys(source)) {
            configMap[k] = checkConfig(source[k]);
          }
        }
      }

      // Garantir que toda integração configurada apareça como card mesmo
      // sem entrada prévia em config.marketplaces.
      for (const k of Object.keys(configMap)) {
        if (!merged.marketplaces[k]) {
          merged.marketplaces[k] = { ...DEFAULT_MKT_CFG };
        }
      }

      setConfig(merged);
      setConfigurados(configMap);
      setDirty(false);
    } catch (err: any) {
      toast.error("Falha ao carregar configurações", { description: err?.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void carregar();
  }, []);

  const salvar = async (next?: FullConfig) => {
    const cfgToSend = next || config;
    const payload = buildPayload(cfgToSend);
    setSalvando(true);
    try {
      const res = await fetch(`${STATUS_API_BASE}/config`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        toast.success("Configurações salvas");
        if (data && (data.config || data.marketplaces || data.automacaoAtiva !== undefined)) {
          setConfig(mergeConfig(data));
        } else {
          rawConfig = payload;
        }
        setDirty(false);
      } else {
        toast.error(data?.erro || data?.message || data?.error || `HTTP ${res.status}`);
      }
    } catch (err: any) {
      toast.error("Erro ao salvar", { description: err?.message });
    } finally {
      setSalvando(false);
    }
  };

  const updateGeral = <K extends keyof GeralConfig>(key: K, value: GeralConfig[K]) => {
    setConfig((c) => ({ ...c, [key]: value }));
    setDirty(true);
  };

  const updateMkt = <K extends keyof MktConfig>(id: string, key: K, value: MktConfig[K]) => {
    setConfig((c) => ({
      ...c,
      marketplaces: {
        ...c.marketplaces,
        [id]: { ...(c.marketplaces[id] ?? DEFAULT_MKT_CFG), [key]: value },
      },
    }));
    setDirty(true);
  };

  const toggleMktAtivo = (id: string, value: boolean) => {
    const next: FullConfig = {
      ...config,
      marketplaces: {
        ...config.marketplaces,
        [id]: { ...(config.marketplaces[id] ?? DEFAULT_MKT_CFG), ativo: value },
      },
    };
    setConfig(next);
    setDirty(true);
    void salvar(next);
  };

  const toggleAutomacao = (value: boolean) => {
    const next: FullConfig = { ...config, automacaoAtiva: value };
    setConfig(next);
    setDirty(true);
    void salvar(next);
  };

  const toggleFiltro = (key: keyof FiltrosUniversais, value: boolean) => {
    setConfig((c) => ({ ...c, filtrosUniversais: { ...c.filtrosUniversais, [key]: value } }));
    setDirty(true);
  };

  const [editing, setEditing] = useState<string | null>(null);

  // Lista dinâmica: tudo que veio em config.marketplaces + qualquer
  // integração configurada que ainda não esteja em config.marketplaces.
  const marketplaceIds = useMemo(() => {
    const ids = new Set<string>(Object.keys(config.marketplaces));
    for (const k of Object.keys(configurados)) ids.add(k);
    return Array.from(ids).sort((a, b) => metaFor(a).nome.localeCompare(metaFor(b).nome));
  }, [config.marketplaces, configurados]);

  const stats = useMemo(() => {
    const ativos = marketplaceIds.filter((k) => config.marketplaces[k]?.ativo).length;
    return { ativos, total: marketplaceIds.length };
  }, [config.marketplaces, marketplaceIds]);

  const filtros: { key: keyof FiltrosUniversais; nome: string; desc: string; icon: any }[] = [
    { key: "bloquearSemImagem", nome: "Bloquear sem imagem", desc: "Remove ofertas sem imagem", icon: ImageOff },
    { key: "bloquearSemPreco", nome: "Bloquear sem preço", desc: "Remove ofertas sem preço", icon: DollarSign },
    { key: "priorizarCupom", nome: "Priorizar cupom", desc: "Ofertas com cupom primeiro", icon: Tag },
    { key: "preferirEnvioBrasil", nome: "Preferir envio Brasil", desc: "Prioriza envio do Brasil", icon: Flag },
    { key: "antiRepeticao", nome: "Anti repetição", desc: "Evita produtos repetidos", icon: Repeat },
  ];

  return (
    <div className="relative min-h-full p-6 md:p-8 animate-fade-in">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-glow" />
      <div className="relative mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight flex items-center gap-2">
              <ShoppingBag className="h-7 w-7 text-primary" /> Controle dos Marketplaces
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Configure a automação geral e os parâmetros de cada marketplace.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {loading && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
            <Button
              onClick={() => salvar()}
              disabled={salvando || !dirty}
              className="bg-gradient-primary shadow-glow hover:opacity-90"
            >
              {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Salvar alterações
            </Button>
          </div>
        </div>

        {/* Automação Geral + Info */}
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <section className="card-modern p-5 animate-scale-in">
            <div className="flex items-center justify-between gap-4 flex-wrap mb-5">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-gradient-primary text-primary-foreground flex items-center justify-center shadow-md">
                  <Zap className="h-5 w-5" />
                </div>
                <div className="flex items-center gap-2">
                  <h2 className="font-semibold leading-tight">Automação Geral</h2>
                  <Badge className={config.automacaoAtiva
                    ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/20"
                    : "bg-muted text-muted-foreground border-border"}>
                    {config.automacaoAtiva ? "ATIVO" : "INATIVO"}
                  </Badge>
                </div>
              </div>
              <Switch
                checked={config.automacaoAtiva}
                disabled={salvando}
                onCheckedChange={toggleAutomacao}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1.5">
                  <Clock className="h-3.5 w-3.5 text-primary" /> Intervalo entre execuções
                </div>
                <Input
                  type="number"
                  min={1}
                  value={config.intervaloEnvioMinutos}
                  onChange={(e) => updateGeral("intervaloEnvioMinutos", Number(e.target.value))}
                  className="h-9"
                />
              </div>
              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1.5">
                  <Clock className="h-3.5 w-3.5 text-primary" /> Período de execução
                </div>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="time"
                    value={config.horarioInicio}
                    onChange={(e) => updateGeral("horarioInicio", e.target.value)}
                    className="h-9"
                  />
                  <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                  <Input
                    type="time"
                    value={config.horarioFim}
                    onChange={(e) => updateGeral("horarioFim", e.target.value)}
                    className="h-9"
                  />
                </div>
              </div>
              <div className="rounded-lg border bg-muted/20 p-3 flex flex-col">
                <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1.5">
                  <Moon className="h-3.5 w-3.5 text-primary" /> Pausar na madrugada
                </div>
                <div className="flex items-center justify-between mt-auto">
                  <span className={`text-sm font-medium ${config.pausarMadrugada ? "text-emerald-500" : "text-muted-foreground"}`}>
                    {config.pausarMadrugada ? "Ativado" : "Desativado"}
                  </span>
                  <Switch
                    checked={config.pausarMadrugada}
                    onCheckedChange={(v) => updateGeral("pausarMadrugada", v)}
                  />
                </div>
              </div>
            </div>
          </section>

          <aside className="card-modern p-4 border-primary/30 bg-primary/5 animate-scale-in">
            <div className="flex items-start gap-3">
              <div className="h-8 w-8 rounded-full border border-primary/40 flex items-center justify-center shrink-0">
                <Info className="h-4 w-4 text-primary" />
              </div>
              <div className="text-xs text-muted-foreground leading-relaxed">
                Este intervalo é o tempo entre cada rodada de todos os marketplaces.
                <br /><br />
                Os destinos têm seu próprio controle de envio.
              </div>
            </div>
          </aside>
        </div>

        {/* Filtros Universais */}
        <section className="card-modern p-5 animate-scale-in">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Filter className="h-5 w-5" />
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-semibold leading-tight">Filtros Universais</h2>
                <Badge className="bg-primary/15 text-primary border-primary/30 hover:bg-primary/20">
                  Aplicado em todos os marketplaces
                </Badge>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Regras que todas as ofertas precisam cumprir para entrarem na fila.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {filtros.map((f) => {
              const on = config.filtrosUniversais[f.key];
              return (
                <button
                  key={f.key}
                  onClick={() => toggleFiltro(f.key, !on)}
                  className={`text-left rounded-lg border p-3 transition-colors ${
                    on
                      ? "border-emerald-500/40 bg-emerald-500/5"
                      : "border-border bg-muted/20 hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <div className={`h-5 w-5 rounded-full flex items-center justify-center ${
                      on ? "bg-emerald-500 text-white" : "border border-border bg-background"
                    }`}>
                      {on && <CheckCircle2 className="h-4 w-4" />}
                    </div>
                    <span className="text-sm font-medium">{f.nome}</span>
                  </div>
                  <p className="text-xs text-muted-foreground pl-7">{f.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-4 py-2.5">
            <Info className="h-4 w-4 text-primary shrink-0" />
            <p className="text-xs text-muted-foreground">
              Qualquer marketplace novo que integrar será automaticamente afetado por estes filtros.
            </p>
          </div>
        </section>

        {/* Marketplace Cards (dinâmicos) */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {marketplaceIds.map((id) => {
            const cfg = config.marketplaces[id] ?? DEFAULT_MKT_CFG;
            const meta = metaFor(id);
            const isOn = cfg.ativo;
            const isConfig = !!configurados[id];
            const isEditing = editing === id;
            return (
              <article key={id} className="card-modern p-4 flex flex-col gap-3 animate-scale-in">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className={`h-9 w-9 rounded-lg bg-gradient-to-br ${meta.cor} text-white flex items-center justify-center text-xs font-bold shadow-md`}>
                      {meta.sigla}
                    </div>
                    <div>
                      <h3 className="font-medium leading-tight text-sm">{meta.nome}</h3>
                      <span className={`text-xs ${isOn ? "text-emerald-500" : "text-muted-foreground"}`}>
                        {isOn ? "Ativo" : "Inativo"}
                      </span>
                    </div>
                  </div>
                  <Switch
                    checked={isOn}
                    disabled={salvando}
                    onCheckedChange={(v) => toggleMktAtivo(id, v)}
                  />
                </div>

                <div className={`text-xs flex items-center gap-1 ${isConfig ? "text-emerald-500" : "text-muted-foreground"}`}>
                  {isConfig ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                  {isConfig ? "Configurado" : "Não configurado"}
                </div>

                <div className="space-y-1.5 text-xs border-t border-border pt-3">
                  <Row icon={<Clock className="h-3.5 w-3.5" />} label="Intervalo"
                    value={`${cfg.intervaloFarejoMinutos} min`} />
                  <Row icon={<TrendingUp className="h-3.5 w-3.5" />} label="Limite por rodada"
                    value={`${cfg.limitePorRodada} produtos`} />
                  <Row icon={<Tag className="h-3.5 w-3.5" />} label="Desconto mínimo"
                    value={`${cfg.descontoMinimo}%`} />
                  <Row icon={<DollarSign className="h-3.5 w-3.5" />} label="Preço mínimo"
                    value={`R$ ${Number(cfg.precoMinimo).toFixed(2).replace(".", ",")}`} />
                </div>

                {isEditing && (
                  <div className="grid grid-cols-2 gap-2 border-t border-border pt-3">
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Intervalo (min)</Label>
                      <Input type="number" min={1} value={cfg.intervaloFarejoMinutos} className="h-8 text-xs"
                        onChange={(e) => updateMkt(id, "intervaloFarejoMinutos", Number(e.target.value))} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Limite</Label>
                      <Input type="number" min={1} value={cfg.limitePorRodada} className="h-8 text-xs"
                        onChange={(e) => updateMkt(id, "limitePorRodada", Number(e.target.value))} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Desconto %</Label>
                      <Input type="number" min={0} value={cfg.descontoMinimo} className="h-8 text-xs"
                        onChange={(e) => updateMkt(id, "descontoMinimo", Number(e.target.value))} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] text-muted-foreground">Preço R$</Label>
                      <Input type="number" min={0} value={cfg.precoMinimo} className="h-8 text-xs"
                        onChange={(e) => updateMkt(id, "precoMinimo", Number(e.target.value))} />
                    </div>
                    {(id === "awin" || cfg.loja !== undefined) && (
                      <div className="space-y-1 col-span-2">
                        <Label className="text-[10px] text-muted-foreground">Loja preferida</Label>
                        <Input type="text" value={cfg.loja ?? ""} className="h-8 text-xs"
                          placeholder="ex.: kabum"
                          onChange={(e) => updateMkt(id, "loja", e.target.value)} />
                      </div>
                    )}
                  </div>
                )}

                <Button
                  variant="outline"
                  size="sm"
                  className="w-full border-primary/40 text-primary hover:bg-primary/10 hover:text-primary"
                  onClick={() => setEditing(isEditing ? null : id)}
                >
                  <Pencil className="mr-1.5 h-3.5 w-3.5" />
                  {isEditing ? "Fechar" : "Editar"}
                </Button>
              </article>
            );
          })}

          {/* Novo Marketplace */}
          <article className="rounded-lg border-2 border-dashed border-primary/30 bg-primary/5 p-4 flex flex-col items-center justify-center text-center gap-3 animate-scale-in min-h-[280px]">
            <div className="h-10 w-10 rounded-full border-2 border-primary/40 flex items-center justify-center text-primary">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-medium text-sm">Novo Marketplace</h3>
              <p className="text-xs text-muted-foreground mt-1 max-w-[180px]">
                Qualquer marketplace que integrar será afetado pelos filtros universais.
              </p>
            </div>
            <Button asChild variant="outline" size="sm" className="border-primary/40 text-primary hover:bg-primary/10 hover:text-primary">
              <Link to="/integracoes">Integrar</Link>
            </Button>
          </article>
        </div>

        {/* Resumo + Destinos */}
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <section className="card-modern p-5 animate-scale-in">
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp className="h-4 w-4 text-primary" />
              <h2 className="font-semibold">Resumo rápido</h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <StatCard icon={<ShoppingBag className="h-4 w-4" />} label="Marketplaces ativos"
                value={`${stats.ativos} / ${stats.total}`} />
              <StatCard icon={<Clock className="h-4 w-4" />} label="Próxima execução"
                value="—" highlight />
              <StatCard icon={<Calendar className="h-4 w-4" />} label="Ofertas hoje" value="—" highlight />
              <StatCard icon={<Ticket className="h-4 w-4" />} label="Cupons ativos" value="—" highlight />
              <StatCard icon={<PiggyBank className="h-4 w-4" />} label="Economia gerada" value="—" highlight />
            </div>
          </section>

          <section className="card-modern p-5 animate-scale-in">
            <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <Send className="h-4 w-4 text-primary" />
                <h2 className="font-semibold">Destinos Inteligentes</h2>
                <Badge className="bg-primary/15 text-primary border-primary/30 hover:bg-primary/20 text-[10px]">
                  Intervalos independentes
                </Badge>
              </div>
              <Link to="/destinos" className="text-xs text-primary hover:underline flex items-center gap-1">
                Gerenciar destinos <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="space-y-2">
              <DestinoRow nome="Canal Ofertas Gerais" intervalo="A cada 2 minutos" />
              <DestinoRow nome="Grupo Eletrônicos" intervalo="A cada 3 minutos" />
            </div>
          </section>
        </div>

        {/* Footer info */}
        <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
          <Info className="h-4 w-4 text-primary shrink-0" />
          <p className="text-xs text-muted-foreground">
            Os destinos possuem seu próprio intervalo de envio. O intervalo acima controla apenas a busca por novas ofertas.
          </p>
        </div>
      </div>
    </div>
  );
}

function Row({ icon, label, value, muted }: { icon: React.ReactNode; label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className={`flex items-center gap-1.5 ${muted ? "text-muted-foreground/60" : "text-muted-foreground"}`}>
        {icon}{label}
      </span>
      <span className={`font-medium ${muted ? "text-muted-foreground/60" : "text-foreground"}`}>{value}</span>
    </div>
  );
}

function StatCard({ icon, label, value, highlight }: { icon: React.ReactNode; label: string; value: string; highlight?: boolean }) {
  return (
    <div className="rounded-lg border bg-muted/20 p-3">
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mb-1">
        <span className="text-primary">{icon}</span>{label}
      </div>
      <div className={`text-base font-semibold ${highlight ? "text-primary" : ""}`}>{value}</div>
    </div>
  );
}

function DestinoRow({ nome, intervalo }: { nome: string; intervalo: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2.5">
      <div className="flex items-center gap-2">
        <div className="h-7 w-7 rounded-md bg-primary/10 text-primary flex items-center justify-center">
          <Send className="h-3.5 w-3.5" />
        </div>
        <span className="text-sm">{nome}</span>
      </div>
      <span className="text-xs text-muted-foreground">{intervalo}</span>
    </div>
  );
}
