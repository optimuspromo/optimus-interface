import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Bot,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  Eye,
  EyeOff,
  Loader2,
  Plug,
  Power,
  RefreshCw,
  Send,
  Smartphone,
  Target,
  Users,
  CheckCircle2,
} from "lucide-react";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

import { automacaoService, API_BASE_URL } from "@/services/api";
import { filaApi, type FilaItem } from "@/lib/fila-envio";
import {
  fetchWhatsappSessions,
  isWhatsappSessionOnline,
  resolveSessaoId,
  whatsappAuthHeaders,
  type WhatsappSession,
} from "@/lib/whatsapp-sessions";
import { destinosApi } from "@/lib/destinos-api";
import {
  listarIntegracoes,
  MARKETPLACES_META,
  type MarketplaceId,
  type MarketplaceMeta,
} from "@/lib/integracoes";
import {
  ConfigForm,
  LogoSquare,
} from "@/components/marketplaces-panel";
import { useCreditos } from "@/hooks/use-creditos";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePermissoes } from "@/lib/permissoes";
import { fetchMe } from "@/lib/me";


/* ───────── helpers ───────── */

function extractEnabled(data: any): boolean {
  if (data == null) return false;
  if (typeof data === "boolean") return data;
  const v = data.enabled ?? data.ativo ?? data.active ?? data.status ?? data.state;
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const s = v.toLowerCase();
    return ["on", "ativo", "active", "enabled", "true", "running"].includes(s);
  }
  return false;
}

function extractIntervalo(data: any): number | null {
  if (!data || typeof data !== "object") return null;
  const v =
    data.intervaloMs ??
    data.intervalo_ms ??
    data.intervalo ??
    data.intervaloMinutos ??
    data.intervalo_minutos ??
    null;
  if (typeof v === "number" && v > 0) {
    // se < 1000 supomos minutos
    return v < 1000 ? v * 60_000 : v;
  }
  return null;
}

function isHoje(ts?: number) {
  if (!ts) return false;
  const d = new Date(ts);
  const n = new Date();
  return (
    d.getDate() === n.getDate() &&
    d.getMonth() === n.getMonth() &&
    d.getFullYear() === n.getFullYear()
  );
}

function timeAgoShort(ts?: number): string {
  if (!ts) return "—";
  const diff = Math.max(0, Date.now() - ts);
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "agora";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function formatHHMM(ts: number) {
  return new Date(ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/* ───────── grid principal ───────── */

export function DashboardSummary() {
  return (
    <div className="grid gap-2 md:gap-3 md:grid-cols-2 xl:grid-cols-2">
      <AutomacaoSummary />
      <SessoesSummary />
      <IntegracoesSummary />
      <DestinosSummary />
    </div>
  );
}

/* ───────── card base ───────── */

function SummaryCard({
  icon: Icon,
  title,
  subtitle,
  to,
  status,
  children,
  rightSlot,
  className,
}: {
  icon: typeof Bot;
  title: string;
  subtitle?: string;
  to: string;
  status?: { label: string; tone: "success" | "muted" | "warning" | "destructive" };
  children: React.ReactNode;
  rightSlot?: React.ReactNode;
  className?: string;
}) {
  const toneCls = status
    ? status.tone === "success"
      ? "bg-success/10 text-success border-success/30"
      : status.tone === "warning"
        ? "bg-warning/10 text-warning border-warning/30"
        : status.tone === "destructive"
          ? "bg-destructive/10 text-destructive border-destructive/30"
          : "bg-muted text-muted-foreground border-border"
    : "";
  return (
    <Card className={cn("flex h-full flex-col overflow-hidden border-border/60 bg-gradient-to-b from-card to-card/60", className)}>
      <div className="flex items-center justify-between gap-2 border-b border-border px-2 py-1 md:px-3 md:py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary ring-1 ring-primary/20">
            <Icon className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold leading-tight">{title}</h3>
            {subtitle && (
              <p className="truncate text-[11px] text-muted-foreground">{subtitle}</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {rightSlot}
          {status && (
            <Badge variant="outline" className={cn("shrink-0 text-[10px]", toneCls)}>
              {status.label}
            </Badge>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col">{children}</div>

      <div className="border-t border-border p-1.5 md:p-2">
        <Button asChild variant="ghost" size="sm" className="h-7 w-full justify-between text-xs">
          <Link to={to}>
            Abrir tela completa
            <ChevronRight className="h-3.5 w-3.5 opacity-60" />
          </Link>
        </Button>
      </div>
    </Card>
  );
}

function StatPill({
  label,
  value,
  tone = "default",
  icon: Icon,
}: {
  label: string;
  value: number | string;
  tone?: "default" | "success" | "warning" | "destructive" | "primary";
  icon?: typeof Clock;
}) {
  const toneCls =
    tone === "success"
      ? "text-success"
      : tone === "warning"
        ? "text-warning"
        : tone === "destructive"
          ? "text-destructive"
          : tone === "primary"
            ? "text-primary"
            : "text-foreground";
  return (
    <div className="rounded-md border border-border bg-muted/30 px-1.5 py-1 md:px-2 md:py-1.5">
      <div className="flex items-center gap-1 text-[9px] uppercase tracking-wide text-muted-foreground leading-tight">
        {Icon && <Icon className="h-2.5 w-2.5" />}
        <span className="truncate">{label}</span>
      </div>
      <div className={cn("text-[13px] md:text-sm font-semibold tabular-nums leading-tight mt-0.5", toneCls)}>
        {value}
      </div>
    </div>
  );
}

/* ───────── 1. Automação (resumo enriquecido) ───────── */

function AutomacaoSummary() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [intervaloMs, setIntervaloMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [fila, setFila] = useState<FilaItem[]>([]);
  const [sessoesOnline, setSessoesOnline] = useState(0);
  const [destinosAtivos, setDestinosAtivos] = useState(0);
  const { creditos } = useCreditos();

  const load = useCallback(async () => {
    try {
      const { data } = await automacaoService.list();
      setEnabled(extractEnabled(data));
      setIntervaloMs(extractIntervalo(data));
    } catch {
      /* noop */
    } finally {
      setLoading(false);
    }
    try {
      setFila(await filaApi.list());
    } catch {
      /* noop */
    }
    try {
      const [sessions, destinosRes] = await Promise.all([
        fetchWhatsappSessions(),
        fetch(`${API_BASE_URL}/destinos`, {
          headers: whatsappAuthHeaders(),
          cache: "no-store",
        }).catch(() => null),
      ]);
      const online = sessions.filter(isWhatsappSessionOnline);
      setSessoesOnline(online.length);

      let total = 0;
      if (destinosRes?.ok) {
        const payload = await destinosRes.json().catch(() => null);
        const collect = (raw: any): number => {
          if (!raw) return 0;
          if (Array.isArray(raw)) {
            return raw.reduce((sum, item) => {
              if (typeof item === "string") return sum + 1;
              if (item?.ativo === false) return sum;
              const groups =
                (Array.isArray(item?.gruposWhatsapp) && item.gruposWhatsapp) ||
                (Array.isArray(item?.grupos) && item.grupos) ||
                (Array.isArray(item?.groups) && item.groups) ||
                (Array.isArray(item?.destinos) && item.destinos) ||
                [];
              return sum + Math.max(groups.length, 1);
            }, 0);
          }
          if (typeof raw === "object") {
            for (const key of ["destinos", "destinosInteligentes", "items", "itens"]) {
              if (Array.isArray(raw[key])) return collect(raw[key]);
            }
            return Object.values(raw).reduce((s: number, v: any) => s + collect(v), 0);
          }
          return 0;
        };
        total = collect(payload);
      }

      if (total === 0) {
        const counts = await Promise.all(
          sessions.map((s) =>
            destinosApi.get(resolveSessaoId(s)).then((d) => d.length).catch(() => 0),
          ),
        );
        total = counts.reduce((a, b) => a + b, 0);
      }
      setDestinosAtivos(total);
    } catch {
      /* noop */
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 10_000);
    return () => clearInterval(id);
  }, [load]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Falha ao atualizar dados");
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const handleToggle = async () => {
    if (enabled === null) return;
    setToggling(true);
    const next = !enabled;
    setEnabled(next);
    try {
      const { data } = await automacaoService.toggle({ enabled: next });
      setEnabled(extractEnabled(data ?? next));
    } catch {
      setEnabled(!next);
    } finally {
      setToggling(false);
    }
  };

  const pendentes = fila.filter((i) => i.status === "pendente").length;
  const enviadosHoje = fila.filter(
    (i) => i.status === "enviado" && isHoje(i.enviadoEm),
  ).length;

  const ultimoEnvio = useMemo(() => {
    const enviados = fila
      .filter((i) => i.status === "enviado" && i.enviadoEm)
      .sort((a, b) => (b.enviadoEm ?? 0) - (a.enviadoEm ?? 0));
    return enviados[0]?.enviadoEm ?? null;
  }, [fila]);

  const proximaExec = useMemo(() => {
    if (!enabled || !intervaloMs || pendentes === 0) return null;
    const base = ultimoEnvio ?? Date.now();
    return base + intervaloMs;
  }, [enabled, intervaloMs, ultimoEnvio, pendentes]);

  return (
    <SummaryCard
      icon={Bot}
      title="Automação"
      subtitle="Motor de envio · estado em tempo real"
      to="/automacao"
      status={
        loading
          ? { label: "...", tone: "muted" }
          : enabled
            ? { label: "Ligada", tone: "success" }
            : { label: "Desligada", tone: "muted" }
      }
      rightSlot={
        <>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Atualizar"
          >
            <RefreshCw className={cn("h-3 w-3", refreshing && "animate-spin")} />
          </Button>
          <Button
            onClick={handleToggle}
            disabled={loading || toggling}
            size="sm"
            variant={enabled ? "outline" : "default"}
            className={cn(
              "h-7 px-2 text-[11px]",
              !enabled && "bg-gradient-primary shadow-glow hover:opacity-90",
            )}
          >
            {toggling ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Power className="h-3 w-3" />
            )}
            <span className="ml-1 hidden sm:inline">{enabled ? "Desligar" : "Ligar"}</span>
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-1 p-1.5 md:gap-2 md:p-3">
        <StatPill label="Pendentes" value={pendentes} tone="warning" icon={Clock} />
        <StatPill label="Hoje" value={enviadosHoje} tone="success" icon={Send} />
        <StatPill label="Créditos" value={creditos ?? 0} tone="primary" icon={Coins} />
        <StatPill label="Sessões on" value={sessoesOnline} tone="success" icon={Smartphone} />
        <StatPill label="Destinos" value={destinosAtivos} tone="primary" icon={Target} />
        <StatPill
          label="Último envio"
          value={ultimoEnvio ? timeAgoShort(ultimoEnvio) : "—"}
          icon={Send}
        />
      </div>
      <div className="mx-1.5 mb-1.5 md:mx-3 md:mb-3 flex items-center gap-1.5 rounded-md border border-border bg-muted/20 px-2 py-1 md:py-1.5 text-[10px] md:text-[11px] text-muted-foreground">
        <Clock className="h-3 w-3 shrink-0" />
        <span className="truncate">
          {proximaExec
            ? `Próxima execução ≈ ${formatHHMM(proximaExec)}`
            : enabled
              ? "Aguardando novos itens na fila."
              : "Ative para iniciar os envios automáticos."}
        </span>
      </div>
    </SummaryCard>
  );
}

/* ───────── helpers destinos ───────── */

type DestinoItem = {
  id?: string;
  nome?: string;
  tipo?: string;
  ativo?: boolean;
  conexaoId?: string;
  sessaoId?: string;
  gruposWhatsapp?: string[];
  telegramDestinos?: string[];
  marketplaces?: string[];
  categorias?: string[];
  horarioInicio?: string;
  horarioFim?: string;
  intervaloMinutos?: number;
  maximoPorDia?: number;
  tipoMidia?: string;
  [k: string]: any;
};

function normalizeDestino(raw: any): DestinoItem {
  const grupos =
    raw?.gruposWhatsapp ?? raw?.grupos ?? raw?.groups ?? raw?.whatsappGrupos ?? [];
  const telegram =
    raw?.telegramDestinos ?? raw?.telegram ?? raw?.telegramChats ?? raw?.chats ?? [];
  return {
    id: raw?.id ?? raw?._id ?? raw?.uuid,
    nome: raw?.nome ?? raw?.name ?? raw?.title ?? raw?.id ?? "Destino",
    tipo: String(raw?.tipo ?? raw?.type ?? (telegram?.length ? "telegram" : "whatsapp")).toLowerCase(),
    ativo: raw?.ativo !== false && raw?.enabled !== false && raw?.active !== false,
    conexaoId: raw?.conexaoId ?? raw?.sessaoId ?? raw?.sessionId ?? raw?.conexao ?? raw?.sessao,
    sessaoId: raw?.sessaoId ?? raw?.conexaoId ?? raw?.sessionId,
    gruposWhatsapp: Array.isArray(grupos) ? grupos.map((g: any) => String(g?.id ?? g?.jid ?? g)) : [],
    telegramDestinos: Array.isArray(telegram) ? telegram.map((t: any) => String(t?.id ?? t)) : [],
    marketplaces: Array.isArray(raw?.marketplaces) ? raw.marketplaces.map(String) : [],
    categorias: Array.isArray(raw?.categorias) ? raw.categorias.map(String) : [],
    horarioInicio: raw?.horarioInicio ?? raw?.inicio,
    horarioFim: raw?.horarioFim ?? raw?.fim,
    intervaloMinutos: raw?.intervaloMinutos ?? raw?.intervalo,
    maximoPorDia: raw?.maximoPorDia ?? raw?.limiteDiario ?? raw?.maxPorDia,
    tipoMidia: raw?.tipoMidia ?? raw?.midia,
    ...raw,
  };
}

function extractDestinosList(payload: any): DestinoItem[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload.map(normalizeDestino);
  for (const key of ["destinos", "destinosInteligentes", "items", "itens", "data"]) {
    if (Array.isArray(payload?.[key])) return payload[key].map(normalizeDestino);
  }
  // objeto-mapa: { sessaoId: [destinos...] } ou nested
  if (typeof payload === "object") {
    const out: DestinoItem[] = [];
    for (const v of Object.values(payload)) {
      if (Array.isArray(v)) out.push(...v.map(normalizeDestino));
      else if (v && typeof v === "object") out.push(...extractDestinosList(v));
    }
    return out;
  }
  return [];
}

async function fetchDestinosList(): Promise<DestinoItem[]> {
  try {
    const res = await fetch(`${API_BASE_URL}/destinos`, {
      headers: whatsappAuthHeaders(),
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    return extractDestinosList(data);
  } catch {
    return [];
  }
}

/* ───────── 2. Sessões expansíveis com grupos + ações ───────── */

function SessoesSummary() {
  const [sessoes, setSessoes] = useState<WhatsappSession[]>([]);
  const [destinos, setDestinos] = useState<DestinoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [list, dest] = await Promise.all([
        fetchWhatsappSessions(),
        fetchDestinosList(),
      ]);
      setSessoes(list);
      setDestinos(dest);
    } catch (err: any) {
      toast.error(err?.message || "Falha ao atualizar sessões");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 10_000);
    return () => clearInterval(id);
  }, [load]);

  // Mapa: groupId -> [nomes de destinos que usam esse grupo]
  const grupoToDestinos = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const d of destinos) {
      for (const g of d.gruposWhatsapp ?? []) {
        const key = String(g);
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(d.nome || d.id || "destino");
      }
    }
    return map;
  }, [destinos]);

  const online = sessoes.filter(isWhatsappSessionOnline).length;
  const total = sessoes.length;

  return (
    <SummaryCard
      icon={Smartphone}
      title="Sessões WhatsApp"
      subtitle={`${online} online · ${total} total`}
      to="/sessoes"
      className="md:max-h-[400px]"
      status={
        loading
          ? { label: "...", tone: "muted" }
          : online > 0
            ? { label: `${online} online`, tone: "success" }
            : { label: "Offline", tone: "muted" }
      }
      rightSlot={
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0"
          onClick={load}
          disabled={loading}
          title="Atualizar"
        >
          <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
        </Button>
      }
    >
      <div className="max-h-[220px] md:max-h-[260px] overflow-y-auto">
        {loading && sessoes.length === 0 ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
          </div>
        ) : sessoes.length === 0 ? (
          <div className="px-3 py-6 text-center text-[11px] text-muted-foreground">
            Nenhuma conexão criada.
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {sessoes.map((s) => {
              const id = resolveSessaoId(s);
              const on = isWhatsappSessionOnline(s);
              const isOpen = expanded === id;
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : id)}
                    className="flex w-full items-center gap-2 px-2 py-1.5 md:px-3 md:py-2 text-left hover:bg-accent/40 transition-colors"
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 shrink-0 rounded-full",
                        on
                          ? "bg-success shadow-[0_0_0_3px_color-mix(in_oklab,var(--success)_20%,transparent)]"
                          : "bg-muted-foreground/40",
                      )}
                    />
                    <span className="truncate text-xs font-medium">
                      {(s as any).nome || id}
                    </span>
                    <span
                      className={cn(
                        "ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium",
                        on
                          ? "bg-success/10 text-success"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {on ? "online" : "off"}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-3 w-3 shrink-0 text-muted-foreground transition-transform",
                        isOpen && "rotate-180",
                      )}
                    />
                  </button>
                  {isOpen && <SessaoExpandida sessao={s} grupoToDestinos={grupoToDestinos} />}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </SummaryCard>
  );
}

function SessaoExpandida({
  sessao,
  grupoToDestinos,
}: {
  sessao: WhatsappSession;
  grupoToDestinos: Map<string, string[]>;
}) {
  const id = resolveSessaoId(sessao);
  const [grupos, setGrupos] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/grupos/${encodeURIComponent(id)}`, {
        headers: whatsappAuthHeaders(),
      });
      const data = await res.json().catch(() => null);
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.grupos)
          ? data.grupos
          : Array.isArray(data?.data)
            ? data.data
            : [];
      setGrupos(list);
    } catch {
      setGrupos([]);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (grupos === null) load();
  }, [grupos, load]);

  return (
    <div className="border-t border-border/60 bg-muted/20 px-3 py-2 space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
        <span className="font-mono">{id}</span>
        {grupos && (
          <span className="inline-flex items-center gap-1">
            · <Users className="h-2.5 w-2.5" /> {grupos.length}{" "}
            {grupos.length === 1 ? "grupo" : "grupos"}
          </span>
        )}
        <span>· status: {String(sessao.status ?? "—")}</span>
      </div>

      <div className="max-h-[120px] overflow-y-auto rounded-md border border-border bg-card">
        {loading ? (
          <div className="flex items-center justify-center py-3">
            <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
          </div>
        ) : !grupos || grupos.length === 0 ? (
          <div className="px-2 py-3 text-center text-[10px] text-muted-foreground">
            Nenhum grupo carregado.
          </div>
        ) : (
          <ul className="divide-y divide-border/60 text-[11px]">
            {grupos.slice(0, 30).map((g, i) => {
              const gid = String(g.id || g.jid || "");
              const usados = gid ? grupoToDestinos.get(gid) : undefined;
              return (
                <li key={g.id || g.jid || i} className="flex items-center justify-between gap-2 px-2 py-1">
                  <span className="truncate">
                    {g.nome || g.name || g.subject || g.id || g.jid}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {usados && usados.length > 0 && (
                      <Badge
                        variant="outline"
                        className="h-4 border-success/30 bg-success/10 px-1 text-[8px] font-medium text-success"
                        title={`Usado em: ${usados.join(", ")}`}
                      >
                        <CheckCircle2 className="mr-0.5 h-2 w-2" />
                        {usados.length === 1 ? usados[0] : `${usados.length} destinos`}
                      </Badge>
                    )}
                    {g.participants ? (
                      <span className="text-[9px] text-muted-foreground">
                        {g.participants}
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="h-6 flex-1 text-[10px]"
          onClick={load}
          disabled={loading}
        >
          <RefreshCw className={cn("mr-1 h-2.5 w-2.5", loading && "animate-spin")} />
          Atualizar grupos
        </Button>
        <Button asChild size="sm" variant="outline" className="h-6 flex-1 text-[10px]">
          <Link to="/destinos">
            <Target className="mr-1 h-2.5 w-2.5" />
            Destinos
          </Link>
        </Button>
      </div>
    </div>
  );
}

/* ───────── 3. Integrações com configuração inline ───────── */




function IntegracoesSummary() {
  const isMobile = useIsMobile();
  const perm = usePermissoes();
  const [estados, setEstados] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editando, setEditando] = useState<MarketplaceMeta | null>(null);
  const [liberados, setLiberados] = useState<string[] | null>(null);
  const [revealMode, setRevealMode] = useState(false);
  const [revelados, setRevelados] = useState<Record<string, Record<string, string>>>({});
  const [revelandoId, setRevelandoId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await listarIntegracoes();
      if (r.ok && r.data) {
        // Mesma lógica de carregamento de MarketplacesPanel — fonte única de verdade.
        const ALL_IDS: MarketplaceId[] = [
          "shopee",
          "amazon",
          "mercadolivre",
          "aliexpress",
          "awin",
          "magalu",
        ];
        const source = r.data?.integracoes ?? r.data;
        const map: Record<string, any> = {};
        const normalize = (raw: any) => {
          const configurado = raw?.configurado === true || raw?.status === "conectado";
          const campos = raw?.campos || raw?.credenciais || raw?.credentials || {};
          const configurados: string[] = Array.isArray(raw?.configurados) ? [...raw.configurados] : [];
          if (configurado && configurados.length === 0 && campos && typeof campos === "object") {
            configurados.push(...Object.keys(campos));
          }
          return {
            marketplace: raw?.marketplace,
            status: configurado ? "conectado" : raw?.status || "nao_configurado",
            configurado,
            campos,
            configurados,
            modo: raw?.modo,
          };
        };
        if (Array.isArray(source)) {
          for (const i of source) if (i?.marketplace) map[i.marketplace] = normalize(i);
        } else if (source && typeof source === "object") {
          for (const k of ALL_IDS) {
            if ((source as any)[k]) map[k] = normalize({ ...(source as any)[k], marketplace: k });
          }
        }
        setEstados(map);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Falha ao atualizar integrações");
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  useEffect(() => {
    load();
    const id = setInterval(load, 20_000);
    return () => clearInterval(id);
  }, [load]);

  const handleRevealTile = useCallback(async (mp: MarketplaceId) => {
    if (revelados[mp]) return;
    setRevelandoId(mp);
    try {
      const { revelarIntegracao } = await import("@/lib/integracoes");
      const r = await revelarIntegracao(mp);
      if (r.ok) {
        setRevelados((p) => ({ ...p, [mp]: r.campos || {} }));
      } else {
        toast.error("Não foi possível revelar as credenciais.");
      }
    } finally {
      setRevelandoId(null);
    }
  }, [revelados]);

  const handleHideTile = useCallback((mp: MarketplaceId) => {
    setRevelados((p) => {
      const next = { ...p };
      delete next[mp];
      return next;
    });
  }, []);

  useEffect(() => {
    let cancel = false;
    (async () => {
      const me = await fetchMe();
      if (cancel) return;
      const raw: any = (me as any)?.raw;
      const direto =
        raw?.marketplacesLiberados ??
        raw?.usuario?.marketplacesLiberados ??
        raw?.user?.marketplacesLiberados ??
        me?.marketplaces;
      setLiberados(Array.isArray(direto) ? direto.map((s) => String(s).toLowerCase()) : []);
    })();
    return () => {
      cancel = true;
    };
  }, []);

  const isLiberado = (mp: MarketplaceId) => {
    if (perm.isAdminMaster) return true;
    if (liberados === null) return true; // ainda carregando — não pisca
    return liberados.includes(mp.toLowerCase());
  };

  const visiveis = MARKETPLACES_META.filter((m) => isLiberado(m.id));

  const isConfig = (mp: MarketplaceId) => {
    if (!isLiberado(mp)) return false;
    const e = estados[mp];
    if (!e) return false;
    return e.configurado === true || String(e.status || "").toLowerCase() === "conectado";
  };

  const total = visiveis.length;
  const configurados = visiveis.filter((m) => isConfig(m.id)).length;


  return (
    <>
      <SummaryCard
        icon={Plug}
        title="Integrações"
        subtitle={`${configurados} de ${total} marketplaces conectados`}
        to="/integracoes"
        status={
          loading
            ? { label: "...", tone: "muted" }
            : configurados > 0
              ? { label: `${configurados} ativos`, tone: "success" }
              : { label: "Nenhum", tone: "muted" }
        }
        rightSlot={
          <>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={() => {
                if (revealMode) {
                  setRevealMode(false);
                  setRevelados({});
                } else {
                  setRevealMode(true);
                }
              }}
              title={revealMode ? "Ocultar credenciais" : "Mostrar credenciais"}
              aria-label={revealMode ? "Ocultar credenciais" : "Mostrar credenciais"}
            >
              {revealMode ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={handleRefresh}
              disabled={refreshing}
              title="Atualizar"
            >
              <RefreshCw className={cn("h-3 w-3", refreshing && "animate-spin")} />
            </Button>
          </>
        }
      >
        <div className="max-h-[260px] md:max-h-[320px] overflow-y-auto p-1.5 md:p-3 space-y-2">
          <ul className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 md:gap-2">
            {visiveis.map((m) => {
              const ok = isConfig(m.id);
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => setEditando(m)}
                    className={cn(
                      "group flex w-full flex-col items-center gap-1 md:gap-1.5 rounded-lg border px-1.5 py-2 md:px-2 md:py-3 text-center transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:bg-accent/30 hover:shadow-md",
                      ok ? "border-success/30 bg-success/[0.04]" : "border-border/60",
                    )}
                    title={`Configurar ${m.nome}`}
                  >
                    <LogoSquare meta={m} size="lg" />
                    <div className="min-w-0 w-full">
                      <div className="truncate text-[11px] md:text-xs font-semibold leading-tight">
                        {m.nome}
                      </div>
                      <div className="mt-0.5 flex items-center justify-center gap-1 text-[9px] md:text-[10px] leading-tight">
                        {ok ? (
                          <>
                            <span className="h-1.5 w-1.5 rounded-full bg-success" />
                            <span className="text-success">Ativo</span>
                          </>
                        ) : (
                          <>
                            <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40" />
                            <span className="text-muted-foreground">Inativo</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          {revealMode && (
            <div className="space-y-1.5 rounded-md border border-border bg-muted/20 p-2">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Credenciais salvas
              </p>
              {configurados === 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  Nenhuma integração conectada.
                </p>
              ) : (
                visiveis.filter((m) => isConfig(m.id)).map((m) => {
                  const open = !!revelados[m.id];
                  const fields = revelados[m.id] || {};
                  return (
                    <div key={m.id} className="rounded border border-border/60 bg-card/60 px-2 py-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium">{m.nome}</span>
                        <button
                          type="button"
                          onClick={() => (open ? handleHideTile(m.id) : handleRevealTile(m.id))}
                          disabled={revelandoId === m.id}
                          className="text-muted-foreground hover:text-foreground disabled:opacity-50"
                          aria-label={open ? "Ocultar" : "Revelar"}
                          title={open ? "Ocultar" : "Revelar"}
                        >
                          {revelandoId === m.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : open ? (
                            <EyeOff className="h-3 w-3" />
                          ) : (
                            <Eye className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                      {open && (
                        <ul className="mt-1 space-y-0.5 font-mono text-[10.5px] text-muted-foreground">
                          {Object.keys(fields).length === 0 ? (
                            <li>(sem campos)</li>
                          ) : (
                            Object.entries(fields).map(([k, v]) => (
                              <li key={k} className="flex gap-1.5">
                                <span className="text-foreground/70">{k}:</span>
                                <span className="truncate">{v}</span>
                              </li>
                            ))
                          )}
                        </ul>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

      </SummaryCard>

      {/* Modal/Sheet de configuração inline no Dashboard */}
      {isMobile ? (
        <Sheet open={!!editando} onOpenChange={(o) => !o && setEditando(null)}>
          <SheetContent side="bottom" className="h-[92vh] overflow-y-auto p-4">
            {editando && (
              <>
                <SheetHeader className="text-left">
                  <SheetTitle className="flex items-center gap-2">
                    <LogoSquare meta={editando} size="sm" />
                    Configurar {editando.nome}
                  </SheetTitle>
                  <SheetDescription>
                    Credenciais ficam protegidas no servidor.
                  </SheetDescription>
                </SheetHeader>
                <div className="mt-4">
                  <ConfigForm
                    meta={editando}
                    estado={estados[editando.id] as any}
                    onClose={() => setEditando(null)}
                    onSaved={load}
                  />
                </div>
              </>
            )}
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={!!editando} onOpenChange={(o) => !o && setEditando(null)}>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            {editando && (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2.5">
                    <LogoSquare meta={editando} size="sm" />
                    Configurar {editando.nome}
                  </DialogTitle>
                  <DialogDescription>
                    Credenciais ficam protegidas no servidor.
                  </DialogDescription>
                </DialogHeader>
                <ConfigForm
                  meta={editando}
                  estado={estados[editando.id] as any}
                  onClose={() => setEditando(null)}
                  onSaved={load}
                />
              </>
            )}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

/* ───────── 4. Destinos (resumo agregado) ───────── */

function DestinosSummary() {
  const [destinos, setDestinos] = useState<DestinoItem[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const list = await fetchDestinosList();
      setDestinos(list);
    } catch (err: any) {
      toast.error(err?.message || "Falha ao atualizar destinos");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 20_000);
    return () => clearInterval(id);
  }, [load]);

  const total = destinos.length;
  const ativos = destinos.filter((d) => d.ativo).length;

  return (
    <SummaryCard
      icon={Target}
      title="Destinos Inteligentes"
      subtitle={`${ativos} ativos de ${total} cadastrados`}
      to="/destinos"
      className="md:max-h-[400px]"
      status={
        loading
          ? { label: "...", tone: "muted" }
          : ativos > 0
            ? { label: `${ativos} ativos`, tone: "success" }
            : total > 0
              ? { label: "Inativos", tone: "muted" }
              : { label: "Nenhum", tone: "muted" }
      }
      rightSlot={
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0"
          onClick={load}
          disabled={loading}
          title="Atualizar"
        >
          <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-1.5 px-2 pt-2 md:gap-2 md:px-3 md:pt-3">
        <StatPill label="Total destinos" value={total} tone="primary" icon={Target} />
        <StatPill label="Ativos" value={ativos} tone="success" icon={CheckCircle2} />
      </div>

      <div className="mt-1.5 md:mt-2 max-h-[220px] md:max-h-[260px] overflow-y-auto px-2 pb-2">
        {loading && destinos.length === 0 ? (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
          </div>
        ) : destinos.length === 0 ? (
          <div className="px-3 py-4 text-center text-[11px] text-muted-foreground">
            Nenhum destino cadastrado.
          </div>
        ) : (
          <ul className="space-y-1">
            {destinos.map((d, idx) => {
              const key = String(d.id ?? `${d.nome}-${idx}`);
              const isOpen = expanded === key;
              const tipo = (d.tipo || "whatsapp").toLowerCase();
              const isTelegram = tipo === "telegram";
              const qtdGrupos = isTelegram
                ? (d.telegramDestinos?.length ?? 0)
                : (d.gruposWhatsapp?.length ?? 0);
              return (
                <li key={key} className="rounded-md border border-border/60 bg-muted/20">
                  <button
                    type="button"
                    onClick={() => setExpanded(isOpen ? null : key)}
                    className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-accent/30 rounded-md"
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 shrink-0 rounded-full",
                        d.ativo ? "bg-success" : "bg-muted-foreground/40",
                      )}
                    />
                    <span className="truncate text-[11px] font-medium">
                      {d.nome || d.id}
                    </span>
                    <Badge
                      variant="outline"
                      className={cn(
                        "h-4 shrink-0 px-1 text-[8px]",
                        isTelegram
                          ? "border-sky-500/30 bg-sky-500/10 text-sky-600"
                          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-600",
                      )}
                    >
                      {isTelegram ? "telegram" : "whatsapp"}
                    </Badge>
                    <span className="ml-auto shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-medium text-primary">
                      {qtdGrupos} {isTelegram ? "dest." : "grp"}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-medium",
                        d.ativo ? "bg-success/10 text-success" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {d.ativo ? "ativo" : "off"}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-3 w-3 shrink-0 text-muted-foreground transition-transform",
                        isOpen && "rotate-180",
                      )}
                    />
                  </button>
                  {isOpen && (
                    <div className="max-h-[200px] overflow-y-auto space-y-1.5 border-t border-border/60 px-2 py-1.5 text-[10px]">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        <DetailPill label="Grupos" value={d.gruposWhatsapp?.length ?? 0} />
                        <DetailPill label="Telegram" value={d.telegramDestinos?.length ?? 0} />
                        <DetailPill label="Marketplaces" value={d.marketplaces?.length ?? 0} />
                        <DetailPill label="Categorias" value={d.categorias?.length ?? 0} />
                        <DetailPill
                          label="Máx/dia"
                          value={d.maximoPorDia ?? "—"}
                        />
                        <DetailPill
                          label="Intervalo"
                          value={d.intervaloMinutos ? `${d.intervaloMinutos}m` : "—"}
                        />
                      </div>

                      <div className="rounded border border-border bg-card px-2 py-1.5 space-y-0.5">
                        <DetailLine label="Conexão" value={d.conexaoId || d.sessaoId || "—"} mono />
                        <DetailLine
                          label="Horário"
                          value={
                            d.horarioInicio || d.horarioFim
                              ? `${d.horarioInicio ?? "—"} → ${d.horarioFim ?? "—"}`
                              : "—"
                          }
                        />
                        <DetailLine label="Mídia" value={d.tipoMidia || "—"} />
                        {(d.gruposWhatsapp?.length ?? 0) > 0 && (
                          <DetailLine
                            label="Grupos"
                            value={d.gruposWhatsapp!.slice(0, 3).join(", ") +
                              (d.gruposWhatsapp!.length > 3 ? ` +${d.gruposWhatsapp!.length - 3}` : "")}
                            mono
                          />
                        )}
                        {(d.marketplaces?.length ?? 0) > 0 && (
                          <DetailLine label="MKTs" value={d.marketplaces!.join(", ")} />
                        )}
                        {(d.categorias?.length ?? 0) > 0 && (
                          <DetailLine label="Cats" value={d.categorias!.join(", ")} />
                        )}
                      </div>

                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="h-6 w-full text-[10px]"
                      >
                        <Link to="/destinos">
                          <Target className="mr-1 h-2.5 w-2.5" />
                          Gerenciar regras
                        </Link>
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </SummaryCard>
  );
}

function DetailPill({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded border border-border bg-card px-1.5 py-1">
      <div className="text-[8px] uppercase tracking-wide text-muted-foreground leading-none">
        {label}
      </div>
      <div className="mt-0.5 text-[11px] font-semibold tabular-nums leading-tight">
        {value}
      </div>
    </div>
  );
}

function DetailLine({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string | number;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start gap-1.5">
      <span className="shrink-0 text-[9px] uppercase tracking-wide text-muted-foreground">
        {label}:
      </span>
      <span className={cn("min-w-0 flex-1 truncate text-[10px]", mono && "font-mono")}>
        {value}
      </span>
    </div>
  );
}

