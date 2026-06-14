import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Activity, Clock, Coins, Send, TrendingUp, Zap } from "lucide-react";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { filaApi, type FilaItem } from "@/lib/fila-envio";
import { useCreditos } from "@/hooks/use-creditos";
import { cn } from "@/lib/utils";
import { DashboardSummary } from "@/components/dashboard-summary";
import { usePermissoes } from "@/lib/permissoes";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardPage,
});

function DashboardPage() {
  const [fila, setFila] = useState<FilaItem[]>([]);
  const { creditos } = useCreditos();
  const perm = usePermissoes();
  const recursosRecebidos = perm.recursos;
  const legacyCanDisparos = (perm.can as Record<string, unknown>).disparos;

  useEffect(() => {
    console.log("[Diagnóstico Campanhas][Dashboard]", {
      planoAtual: perm.plano,
      recursosRecebidos,
      recursosCampanhas: recursosRecebidos?.campanhas,
      canCampanhas: perm.can.campanhas,
      canDisparos: legacyCanDisparos,
      mostrarBotaoNovaCampanha: perm.can.campanhas,
      isAdminMaster: perm.isAdminMaster,
      carregando: perm.carregando,
    });
  }, [
    perm.plano,
    recursosRecebidos,
    recursosRecebidos?.campanhas,
    perm.can.campanhas,
    legacyCanDisparos,
    perm.isAdminMaster,
    perm.carregando,
  ]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const list = await filaApi.list();
      if (alive) setFila(list);
    };
    load();
    const id = setInterval(load, 6000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const stats = useMemo(() => {
    const pendentes = fila.filter((i) => i.status === "pendente").length;
    const enviados = fila.filter((i) => i.status === "enviado").length;
    const erros = fila.filter((i) => i.status === "erro").length;
    return { pendentes, enviados, erros, total: fila.length };
  }, [fila]);

  const ultimos = useMemo(
    () =>
      [...fila]
        .filter((i) => i.status === "enviado")
        .sort((a, b) => (b.enviadoEm ?? 0) - (a.enviadoEm ?? 0))
        .slice(0, 5),
    [fila],
  );

  return (
    <div className="min-h-full bg-gradient-subtle">
      {/* Hero */}
      <div className="relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 bg-gradient-glow opacity-80 pointer-events-none" />
        <div className="relative mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
                <span className="status-dot bg-success text-success" />
                Central operacional
              </div>
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                Bem-vindo de volta
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Acompanhe envios, sessões e automação em tempo real.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild className="bg-gradient-primary shadow-glow">
                <Link to="/ofertas/nova">
                  <Zap className="mr-1.5 h-4 w-4" />
                  Nova oferta
                </Link>
              </Button>
              {perm.can.campanhas && (
                <Button asChild variant="outline">
                  <Link to="/campanhas">
                    <Send className="mr-1.5 h-4 w-4" />
                    Nova Campanha
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-3 md:space-y-6 px-3 py-3 md:px-6 md:py-6">
        {/* Stat cards */}
        <div className="grid grid-cols-2 gap-1.5 sm:gap-2 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard label="Pendente" value={stats.pendentes} icon={Clock} tone="warning" />
          <StatCard label="Enviados" value={stats.enviados} icon={Send} tone="success" />
          <StatCard label="Falhas" value={stats.erros} icon={Activity} tone="destructive" />
          <StatCard label="Total" value={stats.total} icon={TrendingUp} tone="primary" />
          <StatCard
            label="Créditos disponíveis"
            value={creditos ?? 0}
            icon={Coins}
            tone="primary"
            hint="1 crédito = 1 envio"
            className="col-span-2 sm:col-span-1"
          />
        </div>

        {/* Resumo compacto — Automação, Sessões, Integrações, Destinos */}
        <DashboardSummary />

        {/* Atividade recente */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary ring-1 ring-primary/20">
                <Zap className="h-3.5 w-3.5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">Atividade recente</h2>
                <p className="text-xs text-muted-foreground">Eventos do sistema em tempo real.</p>
              </div>
            </div>
          </div>
          <div className="max-h-[280px] overflow-y-auto">
            {fila.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                Nenhuma atividade registrada ainda.
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {[...fila]
                  .sort(
                    (a, b) => (b.enviadoEm ?? b.criadoEm ?? 0) - (a.enviadoEm ?? a.criadoEm ?? 0),
                  )
                  .slice(0, 12)
                  .map((item) => {
                    const ts = item.enviadoEm ?? item.criadoEm;
                    const toneCls =
                      item.status === "enviado"
                        ? "bg-success/10 text-success"
                        : item.status === "erro"
                          ? "bg-destructive/10 text-destructive"
                          : "bg-warning/10 text-warning";
                    const label =
                      item.status === "enviado"
                        ? "Mensagem enviada"
                        : item.status === "erro"
                          ? "Falha no envio"
                          : "Aguardando envio";
                    return (
                      <li
                        key={item.id}
                        className="flex items-center gap-3 px-4 py-2.5 hover:bg-accent/30 transition-colors"
                      >
                        <span
                          className={cn(
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
                            toneCls,
                          )}
                        >
                          {item.status === "enviado" ? (
                            <Send className="h-3.5 w-3.5" />
                          ) : item.status === "erro" ? (
                            <Activity className="h-3.5 w-3.5" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium leading-tight">{label}</div>
                          <div className="truncate text-[11px] text-muted-foreground">
                            {item.titulo} · {item.marketplace}
                          </div>
                        </div>
                        <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                          {ts
                            ? new Date(ts).toLocaleTimeString("pt-BR", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            : "—"}
                        </span>
                      </li>
                    );
                  })}
              </ul>
            )}
          </div>
        </Card>

        {/* Últimos envios */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold">Últimos envios</h2>
              <p className="text-xs text-muted-foreground">As 5 ofertas mais recentes enviadas.</p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/fila-envio">Abrir fila</Link>
            </Button>
          </div>
          {ultimos.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-muted-foreground">
              Nenhum envio registrado ainda.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {ultimos.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-accent/30 transition-colors"
                >
                  {item.imagem ? (
                    <img
                      src={item.imagem}
                      alt=""
                      className="h-10 w-10 rounded-md object-cover border border-border"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-md bg-muted" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{item.titulo}</div>
                    <div className="text-xs text-muted-foreground">
                      {item.marketplace} · {item.precoAtual}
                    </div>
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {item.enviadoEm
                      ? new Date(item.enviadoEm).toLocaleTimeString("pt-BR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "—"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ---------- subcomponentes ---------- */

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
  hint,
  className,
}: {
  label: string;
  value: number;
  icon: typeof Clock;
  tone: "primary" | "success" | "warning" | "destructive";
  hint?: string;
  className?: string;
}) {
  const toneClasses: Record<typeof tone, string> = {
    primary: "text-primary bg-primary/10",
    success: "text-success bg-success/10",
    warning: "text-warning bg-warning/10",
    destructive: "text-destructive bg-destructive/10",
  };
  return (
    <Card className={cn("relative overflow-hidden px-2 py-1.5 sm:px-2.5 sm:py-2", className)}>
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[9px] uppercase tracking-wide text-muted-foreground truncate leading-tight">
          {label}
        </span>
        <div
          className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center rounded",
            toneClasses[tone],
          )}
        >
          <Icon className="h-3 w-3" />
        </div>
      </div>
      <div className="mt-0.5 text-base sm:text-lg font-semibold tabular-nums leading-tight">
        {value.toLocaleString("pt-BR")}
      </div>
      {hint && <div className="text-[9px] text-muted-foreground leading-tight">{hint}</div>}
    </Card>
  );
}
