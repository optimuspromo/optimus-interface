import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Bot,
  Power,
  Loader2,
  RefreshCw,
  Target,
  Plug,
  ShoppingBag,
  AlertCircle,
  Info,
  Clock,
  Send,
  Coins,
  Wifi,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

import { API_BASE_URL, automacaoService } from "@/services/api";
import { auth } from "@/lib/auth";
import { getUsuarioInfoSync, PLANO_LABEL } from "@/lib/usuario";
import { useCreditos } from "@/hooks/use-creditos";
import { filaApi, type FilaItem } from "@/lib/fila-envio";
import {
  fetchWhatsappSessions,
  isWhatsappSessionOnline,
  resolveSessaoId,
  type WhatsappSession,
} from "@/lib/whatsapp-sessions";
import { destinosApi } from "@/lib/destinos-api";
import { listarIntegracoes } from "@/lib/integracoes";

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const t = auth.getToken();
  return { ...extra, ...(t ? { Authorization: `Bearer ${t}` } : {}) };
}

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

function readArray(data: any, keys: string[]): any[] {
  if (Array.isArray(data)) return data;
  for (const key of keys) {
    const value = data?.[key] ?? data?.data?.[key];
    if (Array.isArray(value)) return value;
  }
  return [];
}

function hasSavedCredentials(raw: any): boolean {
  if (!raw || typeof raw !== "object") return false;
  const status = String(raw.status ?? "").toLowerCase();
  const configuredFlag = raw.configurado === true || raw.conectado === true;
  const campos = raw.campos ?? raw.credenciais ?? raw.credentials;
  return (
    configuredFlag ||
    status === "conectado" ||
    (Array.isArray(raw.configurados) && raw.configurados.length > 0) ||
    (campos && typeof campos === "object" && Object.keys(campos).length > 0)
  );
}

function countConfiguredMarketplaces(data: any): number {
  const source = data?.integracoes ?? data?.data?.integracoes ?? data?.data ?? data;
  if (Array.isArray(source)) return source.filter(hasSavedCredentials).length;
  if (source && typeof source === "object") {
    return Object.values(source).filter((value: any) => {
      if (Array.isArray(value)) return value.some(hasSavedCredentials);
      return hasSavedCredentials(value);
    }).length;
  }
  return 0;
}

function extractDestinoGroups(raw: any): any[] {
  return Array.isArray(raw?.gruposWhatsapp)
    ? raw.gruposWhatsapp
    : Array.isArray(raw?.grupos)
      ? raw.grupos
      : Array.isArray(raw?.groups)
        ? raw.groups
        : Array.isArray(raw?.destinos)
          ? raw.destinos
          : [];
}

function countDestinosFromPayload(data: any): number {
  const list = readArray(data, ["destinos", "destinosInteligentes", "items", "itens"]);
  if (!list.length && data && typeof data === "object") {
    return Object.values(data).reduce((sum: number, value: any) => {
      if (Array.isArray(value)) return sum + value.length;
      if (value && typeof value === "object") return sum + countDestinosFromPayload(value);
      return sum;
    }, 0);
  }
  if (!list.length) return 0;
  return list.reduce((sum, item) => {
    if (typeof item === "string") return sum + 1;
    if (item?.ativo === false) return sum;
    const groups = extractDestinoGroups(item);
    return sum + Math.max(groups.length, 1);
  }, 0);
}

export function AutomacaoPanel() {
  const usuario = useMemo(() => getUsuarioInfoSync(), []);
  const { creditos } = useCreditos();

  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [statusError, setStatusError] = useState("");

  const [fila, setFila] = useState<FilaItem[]>([]);
  const [filaResumo, setFilaResumo] = useState<{ pendentes?: number; enviadosHoje?: number }>({});
  const [sessoes, setSessoes] = useState<WhatsappSession[]>([]);
  const [destinosAtivos, setDestinosAtivos] = useState(0);
  const [marketplacesAtivos, setMarketplacesAtivos] = useState(0);

  const fetchStatus = useCallback(async () => {
    try {
      const { data } = await automacaoService.list();
      setEnabled(extractEnabled(data));
      setStatusError("");
    } catch (err: any) {
      setStatusError(
        err?.response?.data?.message || err?.message || "Erro ao buscar status",
      );
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const fetchFila = useCallback(async () => {
    try {
      const [list, res] = await Promise.all([
        filaApi.list(),
        fetch(`${API_BASE_URL}/fila`, {
          headers: authHeaders({ "Content-Type": "application/json" }),
          cache: "no-store",
        }).catch(() => null),
      ]);
      setFila(list);
      if (res?.ok) {
        const data = await res.json().catch(() => null);
        setFilaResumo({
          pendentes: typeof data?.pendentes === "number" ? data.pendentes : undefined,
          enviadosHoje:
            typeof data?.enviadosHoje === "number"
              ? data.enviadosHoje
              : typeof data?.enviados_hoje === "number"
                ? data.enviados_hoje
                : typeof data?.hoje === "number"
                  ? data.hoje
                  : typeof data?.enviados === "number"
                    ? data.enviados
                    : undefined,
        });
      }
    } catch {
      /* noop */
    }
  }, []);

  const fetchSessoesEDestinos = useCallback(async () => {
    const [list, destinosRes] = await Promise.all([
      fetchWhatsappSessions(),
      fetch(`${API_BASE_URL}/destinos`, {
        headers: authHeaders(),
        cache: "no-store",
      }).catch(() => null),
    ]);
    setSessoes(list);
    try {
      if (destinosRes?.ok) {
        const payload = await destinosRes.json().catch(() => null);
        const total = countDestinosFromPayload(payload);
        if (total > 0) {
          setDestinosAtivos(total);
          return;
        }
      }
      const counts = await Promise.all(
        list.map((s) =>
          destinosApi.get(resolveSessaoId(s)).then((d) => d.length).catch(() => 0),
        ),
      );
      setDestinosAtivos(counts.reduce((a, b) => a + b, 0));
    } catch {
      setDestinosAtivos(0);
    }
  }, []);

  const fetchMarketplaces = useCallback(async () => {
    try {
      const r = await listarIntegracoes();
      if (!r?.ok || !r.data || typeof r.data !== "object") {
        setMarketplacesAtivos(0);
        return;
      }
      setMarketplacesAtivos(countConfiguredMarketplaces(r.data));
    } catch {
      /* noop */
    }
  }, []);

  const [refreshing, setRefreshing] = useState(false);
  const reloadAll = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        fetchStatus(),
        fetchFila(),
        fetchSessoesEDestinos(),
        fetchMarketplaces(),
      ]);
    } catch (err: any) {
      toast.error(err?.message || "Falha ao atualizar dados");
    } finally {
      setRefreshing(false);
    }
  }, [fetchStatus, fetchFila, fetchSessoesEDestinos, fetchMarketplaces]);

  useEffect(() => {
    reloadAll();
    const id = setInterval(() => {
      fetchStatus();
      fetchFila();
    }, 10_000);
    return () => clearInterval(id);
  }, [reloadAll, fetchStatus, fetchFila]);

  const handleToggle = async () => {
    setToggling(true);
    try {
      const next = !enabled;
      setEnabled(next);
      const { data } = await automacaoService.toggle({ enabled: next });
      const confirmed =
        data && (typeof data === "object" || typeof data === "boolean")
          ? extractEnabled(data)
          : next;
      setEnabled(confirmed);
      toast.success(confirmed ? "Automação ligada" : "Automação desligada");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Erro ao alternar");
      fetchStatus();
    } finally {
      setToggling(false);
    }
  };

  const pendentes = filaResumo.pendentes ?? fila.filter((i) => i.status === "pendente").length;
  const enviadosHoje =
    filaResumo.enviadosHoje ??
    fila.filter((i) => ["enviado", "enviada", "sent", "done", "success", "sucesso"].includes(String(i.status).toLowerCase()) && isHoje(i.enviadoEm)).length;
  const sessoesOnline = sessoes.filter(isWhatsappSessionOnline).length;

  return (
    <Card className="overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
              enabled ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"
            }`}
          >
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold leading-tight">Automação</h2>
            <p className="text-xs text-muted-foreground">
              Status geral do motor de envio
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {usuario.isAdminMaster && (
            <Badge variant="outline" className="gap-1 text-[10px]">
              <ShieldCheck className="h-3 w-3" />
              {PLANO_LABEL.admin}
            </Badge>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={reloadAll}
            disabled={refreshing}
            aria-label="Atualizar"
            className="h-8 w-8"
          >
            {refreshing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Status + toggle */}
      <div className="grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="flex items-center gap-3">
          {loadingStatus ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          ) : (
            <span className="relative flex h-2.5 w-2.5">
              {enabled && (
                <span className="absolute inset-0 animate-ping rounded-full bg-success opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                  enabled ? "bg-success" : "bg-destructive"
                }`}
              />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium">
              {loadingStatus
                ? "Verificando..."
                : enabled
                  ? "Automação ativa"
                  : "Automação desligada"}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {enabled
                ? "Robô enviando ofertas conforme os Destinos Inteligentes."
                : "Nenhum envio automático em andamento."}
            </p>
          </div>
        </div>

        <Button
          onClick={handleToggle}
          disabled={toggling || loadingStatus}
          size="sm"
          className={
            enabled
              ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
              : "bg-gradient-primary shadow-glow hover:opacity-90"
          }
        >
          {toggling ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          ) : (
            <Power className="mr-1.5 h-4 w-4" />
          )}
          {enabled ? "Desligar" : "Ligar"}
        </Button>
      </div>

      {statusError && (
        <div className="mx-4 mb-3 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>{statusError}</p>
        </div>
      )}

      <Separator />

      {/* Indicadores */}
      <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <ResumoItem icon={Clock} label="Itens pendentes" value={pendentes} />
        <ResumoItem icon={Send} label="Enviados hoje" value={enviadosHoje} tone="success" />
        <ResumoItem
          icon={Coins}
          label="Créditos disponíveis"
          value={creditos ?? 0}
          tone="primary"
        />
        <ResumoItem
          icon={ShoppingBag}
          label="Marketplaces configurados"
          value={marketplacesAtivos}
        />
        <ResumoItem icon={Target} label="Destinos ativos" value={destinosAtivos} />
        <ResumoItem
          icon={Wifi}
          label="Sessões conectadas"
          value={sessoesOnline}
          hint={sessoes.length ? `de ${sessoes.length} total` : undefined}
          tone={sessoesOnline ? "success" : "muted"}
        />
      </div>

      {/* Aviso intervalos */}
      <div className="mx-4 mb-4 flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <p>
          Os intervalos de envio são configurados individualmente em{" "}
          <Link to="/destinos" className="font-medium text-primary hover:underline">
            Destinos Inteligentes
          </Link>
          .
        </p>
      </div>

      <Separator />

      {/* Atalhos */}
      <div className="grid gap-2 p-3 sm:grid-cols-3">
        <Button asChild variant="outline" size="sm" className="justify-between">
          <Link to="/destinos">
            <span className="flex items-center gap-2">
              <Target className="h-4 w-4" />
              Destinos Inteligentes
            </span>
            <ChevronRight className="h-4 w-4 opacity-60" />
          </Link>
        </Button>

        <Button asChild variant="outline" size="sm" className="justify-between">
          <Link to="/sessoes">
            <span className="flex items-center gap-2">
              <Wifi className="h-4 w-4" />
              Conexões
            </span>
            <ChevronRight className="h-4 w-4 opacity-60" />
          </Link>
        </Button>

        <Button asChild variant="outline" size="sm" className="justify-between">
          <Link to="/integracoes">
            <span className="flex items-center gap-2">
              <Plug className="h-4 w-4" />
              Integrações
            </span>
            <ChevronRight className="h-4 w-4 opacity-60" />
          </Link>
        </Button>
      </div>
    </Card>
  );
}

function ResumoItem({
  icon: Icon,
  label,
  value,
  hint,
  tone = "default",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  hint?: string;
  tone?: "default" | "success" | "muted" | "primary";
}) {
  const toneCls =
    tone === "success"
      ? "text-success"
      : tone === "muted"
        ? "text-muted-foreground"
        : tone === "primary"
          ? "text-primary"
          : "text-foreground";
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3">
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${toneCls}`}>
        {value.toLocaleString("pt-BR")}
      </p>
      {hint && <p className="mt-0.5 text-[10px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
