import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  MessageSquare,
  Users,
  Hand,
  Loader2,
  ImageIcon,
  Upload,
  X,
  Search,
  ChevronDown,
  Headphones,
  GitBranch,
  Brain,
  Trash2,
  Lock,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { API_BASE_URL } from "@/services/api";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  extractWhatsappSessions,
  isWhatsappSessionOnline,
  whatsappAuthHeaders,
  type WhatsappSession,
} from "@/lib/whatsapp-sessions";
import { usePermissoes } from "@/lib/permissoes";

export const Route = createFileRoute("/_authenticated/mensageiro")({
  component: MensageiroPage,
});

interface Grupo {
  id: string;
  name: string;
}

interface MensageiroConfig {
  sessaoId: string;
  grupos: string[];
  boasVindas: { ativo: boolean; mensagem: string; imagemUrl: string };
  despedida: { ativo: boolean; mensagem: string; imagemUrl: string };
}

interface RespostaRapida {
  id: string;
  nome: string;
  gatilhos: string;
  tipo: "contem" | "exato";
  mensagem: string;
  ativo: boolean;
}

interface AtendimentoConfig {
  ativo: boolean;
  delaySegundos: number;
  respostasRapidas: RespostaRapida[];
}

const DEFAULT_ATENDIMENTO: AtendimentoConfig = {
  ativo: false,
  delaySegundos: 2,
  respostasRapidas: [],
};

function mapResponseToAtendimento(data: unknown): AtendimentoConfig {
  const root = asRecord(data);
  const mensageiro = asRecord(root.mensageiro ?? root.data);
  const cfg = asRecord(
    root.atendimento ??
      mensageiro.atendimento ??
      asRecord(root.data).atendimento ??
      data,
  );

  const lista = Array.isArray(cfg.respostasRapidas)
    ? cfg.respostasRapidas
    : Array.isArray(cfg.respostas)
      ? cfg.respostas
      : [];

  return {
    ativo: toBoolean(cfg.ativo),
    delaySegundos: Number(cfg.delaySegundos ?? cfg.delay ?? 2) || 0,
    respostasRapidas: lista.map((r, i) => {
      const o = asRecord(r);
      const resposta = asRecord(o.resposta);
      const tipoRaw = String(o.tipoCorrespondencia ?? o.tipo ?? "contem").toLowerCase();
      const tipo = tipoRaw === "exato" ? "exato" : "contem";

      return {
        id: firstString(o.id, `r-${i}-${Date.now()}`),
        nome:
        readOptionalString(o.nome) ??
        readOptionalString(resposta.nome) ??
        readOptionalString(o.titulo) ??
        readOptionalString(o.label) ??
        "",
        gatilhos: Array.isArray(o.gatilhos)
          ? o.gatilhos.join(", ")
          : (readOptionalString(o.gatilhos) ?? ""),
        tipo: tipo as "contem" | "exato",
        mensagem:
          readOptionalString(o.mensagem) ??
          readOptionalString(resposta.conteudo) ??
          "",
        ativo: toBoolean(o.ativo),
      };
    }),
  };
}


const DEFAULT_CONFIG: MensageiroConfig = {
  sessaoId: "",
  grupos: [],
  boasVindas: {
    ativo: false,
    mensagem: "👋 Seja bem-vindo(a) ao grupo!\nFicamos felizes com sua participação.",
    imagemUrl: "",
  },
  despedida: {
    ativo: false,
    mensagem: "😢 Sentimos sua falta!\nObrigado por participar do grupo. Volte sempre que quiser.",
    imagemUrl: "",
  },
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}
function readOptionalString(value: unknown): string | undefined {
  return value == null ? undefined : String(value);
}
function toBoolean(value: unknown) {
  return value === true || value === "true" || value === 1 || value === "1";
}
function firstString(...values: unknown[]) {
  for (const value of values) {
    const text = readOptionalString(value)?.trim();
    if (text) return text;
  }
  return "";
}

function mapResponseToConfig(dataCfg: unknown): MensageiroConfig {
  const root = asRecord(dataCfg);
  const cfg = asRecord(root.mensageiro ?? root.data ?? dataCfg);
  return {
    sessaoId: readOptionalString(cfg.sessaoId) ?? "",
    grupos: Array.isArray(cfg.grupos) ? cfg.grupos.map(String) : [],
    boasVindas: {
      ativo: toBoolean(cfg.boasVindasAtivo),
      mensagem: readOptionalString(cfg.mensagemBoasVindas) ?? DEFAULT_CONFIG.boasVindas.mensagem,
      imagemUrl: readOptionalString(cfg.imagemBoasVindas) ?? "",
    },
    despedida: {
      ativo: toBoolean(cfg.despedidaAtivo),
      mensagem: readOptionalString(cfg.mensagemDespedida) ?? DEFAULT_CONFIG.despedida.mensagem,
      imagemUrl: readOptionalString(cfg.imagemDespedida) ?? "",
    },
  };
}

function formatBytes(bytes: number) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function estimateBase64Size(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const padding = (b64.match(/=+$/) || [""])[0].length;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

type SectionId =
  | "sessao"
  | "grupos"
  | "boasVindas"
  | "despedida"
  | "atendimento"
  | "fluxos"
  | "faq";

function MensageiroPage() {
  const isMobile = useIsMobile();
  const permissoes = usePermissoes();
  const podeAtendimento = permissoes.can.mensageiro;
  const [config, setConfig] = useState<MensageiroConfig>(DEFAULT_CONFIG);
  const [atendimento, setAtendimento] = useState<AtendimentoConfig>(DEFAULT_ATENDIMENTO);
  
  const [sessoes, setSessoes] = useState<WhatsappSession[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingGrupos, setLoadingGrupos] = useState(false);
  const [saving, setSaving] = useState(false);
  const [buscaGrupo, setBuscaGrupo] = useState("");
  const [openSections, setOpenSections] = useState<Set<SectionId>>(
    new Set(["sessao", "grupos"]),
  );

  const toggleSection = (id: SectionId) => {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        if (isMobile) next.clear();
        next.add(id);
      }
      return next;
    });
  };

  const gruposFiltrados = useMemo(() => {
    const q = buscaGrupo.trim().toLowerCase();
    if (!q) return grupos;
    return grupos.filter((g) => g.name.toLowerCase().includes(q));
  }, [grupos, buscaGrupo]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [resCfg, resSes] = await Promise.all([
          fetch(`${API_BASE_URL}/mensageiro?_=${Date.now()}`, {
            cache: "no-store",
            headers: whatsappAuthHeaders({ "Cache-Control": "no-cache", Pragma: "no-cache" }),
          }),
          fetch(`${API_BASE_URL}/sessoes`, {
            cache: "no-store",
            headers: whatsappAuthHeaders(),
          }),
        ]);
        const dataCfg = await resCfg.json().catch(() => null);
        const dataSes = await resSes.json().catch(() => null);
        const ses = extractWhatsappSessions(dataSes);
        setSessoes(ses);
        const merged = mapResponseToConfig(dataCfg);
        if (!merged.sessaoId) {
          const online = ses.find(isWhatsappSessionOnline) || ses[0];
          if (online?.id) merged.sessaoId = online.id;
        }
        setConfig(merged);
        console.log("[Mensageiro][GET /mensageiro] resposta:", dataCfg);
        if (dataCfg) {
          const atendCarregado = mapResponseToAtendimento(dataCfg);
          console.log("[Mensageiro][GET] atendimento mapeado:", atendCarregado);
          setAtendimento(atendCarregado);
        }
      } catch {
        toast.error("Falha ao carregar configurações");
      } finally {
        setLoading(false);
      }
    })();
  }, []);


  const addResposta = () => {
    setAtendimento((a) => ({
      ...a,
      respostasRapidas: [
        ...a.respostasRapidas,
        {
          id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          nome: "",
          gatilhos: "",
          tipo: "contem",
          mensagem: "",
          ativo: true,
        },
      ],
    }));
  };

  const updateResposta = (id: string, patch: Partial<RespostaRapida>) => {
    setAtendimento((a) => ({
      ...a,
      respostasRapidas: a.respostasRapidas.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  };

  const removeResposta = (id: string) => {
    setAtendimento((a) => ({
      ...a,
      respostasRapidas: a.respostasRapidas.filter((r) => r.id !== id),
    }));
  };


  useEffect(() => {
    const sid = config.sessaoId;
    if (!sid) {
      setGrupos([]);
      return;
    }
    setLoadingGrupos(true);
    (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/grupos/${encodeURIComponent(sid)}`, {
          headers: whatsappAuthHeaders(),
        });
        const data = await res.json().catch(() => null);
        const list: unknown[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.groups)
            ? data.groups
            : Array.isArray(data?.grupos)
              ? data.grupos
              : Array.isArray(data?.data)
                ? data.data
                : [];
        setGrupos(
          list.map((group, i) => {
            const g = asRecord(group);
            const groupId = asRecord(g.id);
            const id = firstString(groupId._serialized, g.id, g.gid, g.jid, g.chatId, i);
            const name = firstString(g.nome, g.name, g.subject) || "Grupo sem nome";
            return { id: String(id), name };
          }),
        );
      } catch {
        setGrupos([]);
      } finally {
        setLoadingGrupos(false);
      }
    })();
  }, [config.sessaoId]);

  const toggleGrupo = (id: string) => {
    setConfig((c) => {
      const has = c.grupos.includes(id);
      return { ...c, grupos: has ? c.grupos.filter((g) => g !== id) : [...c.grupos, id] };
    });
  };
  const selectAll = () => setConfig((c) => ({ ...c, grupos: grupos.map((g) => g.id) }));
  const clearAll = () => setConfig((c) => ({ ...c, grupos: [] }));

  const podeSalvar = useMemo(() => !!config.sessaoId, [config]);
  const selectedSessionExists = sessoes.some((s) => s.id === config.sessaoId);
  const selectedSession = sessoes.find((s) => s.id === config.sessaoId);

  const buildAtendimentoPayload = () => ({
  ativo: atendimento.ativo,
  delaySegundos: Number(atendimento.delaySegundos) || 0,
  respostasRapidas: atendimento.respostasRapidas.map((r) => ({
    id: r.id,
    nome: r.nome,
    gatilhos: r.gatilhos
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    tipoCorrespondencia: r.tipo,
    resposta: {
  tipo: "texto",
  conteudo: r.mensagem,
  nome: r.nome,
},
    ativo: r.ativo,
  })),
 });

  const salvar = async (e?: React.MouseEvent | React.FormEvent) => {
    e?.preventDefault?.();
    if (!config.sessaoId) {
      toast.error("Selecione uma sessão");
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        ativo: config.boasVindas.ativo || config.despedida.ativo,
        sessaoId: config.sessaoId,
        grupos: config.grupos,
        boasVindasAtivo: config.boasVindas.ativo,
        despedidaAtivo: config.despedida.ativo,
        mensagemBoasVindas: config.boasVindas.mensagem,
        mensagemDespedida: config.despedida.mensagem,
        imagemBoasVindas: config.boasVindas.imagemUrl,
        imagemDespedida: config.despedida.imagemUrl,
      };
      if (podeAtendimento) {
        payload.atendimento = buildAtendimentoPayload();
      }
      console.log("[Mensageiro][POST /mensageiro] payload:", payload, {
        podeAtendimento,
      });
      const res = await fetch(`${API_BASE_URL}/mensageiro`, {
        method: "POST",
        headers: whatsappAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json().catch(() => null);
      console.log("[Mensageiro][POST /mensageiro] resposta:", data);
      if (data && (data.mensageiro || data.data || data.sessaoId)) {
        const updated = mapResponseToConfig(data);
        if (!updated.sessaoId) updated.sessaoId = config.sessaoId;
        if (!updated.boasVindas.imagemUrl) updated.boasVindas.imagemUrl = config.boasVindas.imagemUrl;
        if (!updated.despedida.imagemUrl) updated.despedida.imagemUrl = config.despedida.imagemUrl;
        setConfig(updated);
      }
      if (data && podeAtendimento) {
        const updatedAtend = mapResponseToAtendimento(data);
        if (updatedAtend.respostasRapidas.length || updatedAtend.ativo || updatedAtend.delaySegundos != null) {
          setAtendimento(updatedAtend);
        }
      }
      toast.success("Tudo salvo");
    } catch {
      toast.error("Falha ao salvar");
    } finally {
      setSaving(false);
    }
  };

  const sessionSummary = config.sessaoId
    ? selectedSession
      ? `${selectedSession.nome || selectedSession.id}${isWhatsappSessionOnline(selectedSession) ? " • Online" : " • Offline"}`
      : config.sessaoId
    : "Nenhuma sessão selecionada";

  const gruposSummary =
    config.grupos.length > 0
      ? `${config.grupos.length} grupo(s) selecionado(s)`
      : "Nenhum grupo selecionado";

  return (
    <div className="px-3 py-3 md:px-5 md:py-4">
      <div className="mb-3 flex items-center gap-2.5">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-primary/30 to-primary/10 text-primary">
          <Bot className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg md:text-xl font-bold tracking-tight">🤖 Mensageiro</h1>
          <p className="truncate text-[11px] md:text-xs text-muted-foreground">
            Automatize mensagens de entrada e saída dos seus grupos WhatsApp.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {/* Sessão WhatsApp */}
        <CollapsibleCard
          id="sessao"
          open={openSections.has("sessao")}
          onToggle={toggleSection}
          icon={<MessageSquare className="h-3.5 w-3.5 text-primary" />}
          title="Sessão WhatsApp"
          summary={sessionSummary}
        >
          <div>
            <Label className="text-[11px] text-muted-foreground">
              Escolha a sessão que será usada para o mensageiro.
            </Label>
            <Select
              value={config.sessaoId}
              onValueChange={(v) => setConfig((c) => ({ ...c, sessaoId: v, grupos: [] }))}
            >
              <SelectTrigger className="mt-1 h-9 w-full">
                <SelectValue placeholder="Selecione uma sessão" />
              </SelectTrigger>
              <SelectContent>
                {sessoes.length === 0 ? (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">
                    Nenhuma sessão encontrada
                  </div>
                ) : (
                  <>
                    {config.sessaoId && !selectedSessionExists && (
                      <SelectItem value={config.sessaoId}>{config.sessaoId}</SelectItem>
                    )}
                    {sessoes.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-block h-2 w-2 rounded-full ${
                              isWhatsappSessionOnline(s) ? "bg-emerald-500" : "bg-zinc-500"
                            }`}
                          />
                          {s.nome || s.id}
                        </div>
                      </SelectItem>
                    ))}
                  </>
                )}
              </SelectContent>
            </Select>
          </div>
        </CollapsibleCard>

        {/* Grupos monitorados */}
        <CollapsibleCard
          id="grupos"
          open={openSections.has("grupos")}
          onToggle={toggleSection}
          icon={<Users className="h-3.5 w-3.5 text-primary" />}
          title="Grupos monitorados"
          summary={gruposSummary}
        >
          {!config.sessaoId ? (
            <p className="text-[11px] text-muted-foreground">Selecione uma sessão primeiro.</p>
          ) : (
            <>
              <div className="sticky top-0 z-10 -mx-1 -mt-1 mb-2 bg-card pb-2 pt-1 px-1">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={buscaGrupo}
                      onChange={(e) => setBuscaGrupo(e.target.value)}
                      placeholder="Buscar grupo..."
                      disabled={loadingGrupos}
                      className="h-9 pl-7 text-xs"
                    />
                  </div>
                  {grupos.length > 0 && (
                    <button
                      type="button"
                      onClick={config.grupos.length === grupos.length ? clearAll : selectAll}
                      className="shrink-0 text-[11px] text-primary hover:underline"
                    >
                      {config.grupos.length === grupos.length ? "Limpar" : "Selecionar todos"}
                    </button>
                  )}
                </div>
              </div>

              {loadingGrupos ? (
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" /> Carregando grupos...
                </div>
              ) : gruposFiltrados.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  {grupos.length === 0 ? "Nenhum grupo encontrado." : "Nenhum grupo corresponde à busca."}
                </p>
              ) : (
                <div className="max-h-[260px] overflow-y-auto space-y-0.5 pr-1 rounded-md border border-border/50 bg-muted/10 p-1">
                  {gruposFiltrados.map((g) => {
                    const checked = config.grupos.includes(g.id);
                    return (
                      <label
                        key={g.id}
                        className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent cursor-pointer"
                      >
                        <Checkbox checked={checked} onCheckedChange={() => toggleGrupo(g.id)} />
                        <span className="truncate text-xs">{g.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
              {config.grupos.length > 0 && (
                <p className="mt-1.5 text-[10px] text-muted-foreground">
                  {config.grupos.length} grupo(s) selecionado(s)
                </p>
              )}
            </>
          )}
        </CollapsibleCard>

        {/* Boas-vindas */}
        <MessageCollapsibleCard
          id="boasVindas"
          open={openSections.has("boasVindas")}
          onToggle={toggleSection}
          icon={<Hand className="h-3.5 w-3.5 text-emerald-500" />}
          title="Boas-vindas"
          subtitle="Mensagem para novos participantes."
          ativo={config.boasVindas.ativo}
          onToggle2={(v) =>
            setConfig((c) => ({ ...c, boasVindas: { ...c.boasVindas, ativo: v } }))
          }
          mensagem={config.boasVindas.mensagem}
          onMensagem={(v) =>
            setConfig((c) => ({ ...c, boasVindas: { ...c.boasVindas, mensagem: v } }))
          }
          imagemUrl={config.boasVindas.imagemUrl}
          onImagem={(v) =>
            setConfig((c) => ({ ...c, boasVindas: { ...c.boasVindas, imagemUrl: v } }))
          }
          previewBg="from-emerald-500/10 to-emerald-500/0"
          accentRing="ring-emerald-500/30"
        />

        {/* Despedida */}
        <MessageCollapsibleCard
          id="despedida"
          open={openSections.has("despedida")}
          onToggle={toggleSection}
          icon={<MessageSquare className="h-3.5 w-3.5 text-fuchsia-500" />}
          title="Despedida"
          subtitle="Mensagem quando alguém sair."
          ativo={config.despedida.ativo}
          onToggle2={(v) =>
            setConfig((c) => ({ ...c, despedida: { ...c.despedida, ativo: v } }))
          }
          mensagem={config.despedida.mensagem}
          onMensagem={(v) =>
            setConfig((c) => ({ ...c, despedida: { ...c.despedida, mensagem: v } }))
          }
          imagemUrl={config.despedida.imagemUrl}
          onImagem={(v) =>
            setConfig((c) => ({ ...c, despedida: { ...c.despedida, imagemUrl: v } }))
          }
          previewBg="from-fuchsia-500/10 to-fuchsia-500/0"
          accentRing="ring-fuchsia-500/30"
        />

        {/* Atendimento Automático */}
        <CollapsibleCard
          id="atendimento"
          open={openSections.has("atendimento")}
          onToggle={toggleSection}
          icon={<Headphones className="h-3.5 w-3.5 text-cyan-500" />}
          title="Atendimento Automático"
          summary={
            !podeAtendimento
              ? "Bloqueado pelo plano"
              : atendimento.ativo
                ? `Ativo • ${atendimento.respostasRapidas.filter((r) => r.ativo).length} resposta(s)`
                : "Inativo"
          }
          rightSlot={
            !podeAtendimento ? (
              <Badge variant="outline" className="text-[10px] gap-1">
                <Lock className="h-2.5 w-2.5" /> Bloqueado
              </Badge>
            ) : (
              <Badge
                variant={atendimento.ativo ? "default" : "outline"}
                className={`text-[10px] ${atendimento.ativo ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/15" : ""}`}
              >
                {atendimento.ativo ? "Ativo" : "Inativo"}
              </Badge>
            )
          }
        >
          {!podeAtendimento ? (
            <div className="rounded-md border border-dashed border-border bg-muted/10 p-4 text-center">
              <p className="text-xs font-medium">Recurso bloqueado pelo seu plano</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Faça upgrade do plano para habilitar o Mensageiro Inteligente.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Responda automaticamente mensagens privadas com gatilhos personalizados.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="rounded-md border border-border bg-muted/20 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Status</div>
                  <div className="mt-1 flex items-center gap-2">
                    <Switch
                      checked={atendimento.ativo}
                      onCheckedChange={(v) => setAtendimento((a) => ({ ...a, ativo: v }))}
                    />
                    <span className="text-xs text-muted-foreground">
                      {atendimento.ativo ? "Ativado" : "Desativado"}
                    </span>
                  </div>
                </div>
                <div className="rounded-md border border-border bg-muted/20 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Delay de resposta</div>
                  <div className="mt-1 flex items-center gap-2">
                    <Input
                      type="number"
                      min={0}
                      max={300}
                      value={atendimento.delaySegundos}
                      onChange={(e) =>
                        setAtendimento((a) => ({
                          ...a,
                          delaySegundos: Math.max(0, Math.min(300, Number(e.target.value) || 0)),
                        }))
                      }
                      disabled={!atendimento.ativo}
                      className="h-8 w-16 text-xs"
                    />
                    <span className="text-xs text-muted-foreground">segundos</span>
                  </div>
                </div>
                <div className="rounded-md border border-border bg-muted/20 p-2.5">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Respostas rápidas</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {atendimento.respostasRapidas.filter((r) => r.ativo).length} ativa(s) /{" "}
                    {atendimento.respostasRapidas.length} total
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">
                  Gerencie respostas rápidas com gatilhos e tipo de correspondência.
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={addResposta}
                  className="h-8 text-xs shrink-0"
                >
                  + Nova resposta
                </Button>
              </div>

              {atendimento.respostasRapidas.length === 0 ? (
                <div className="rounded-md border border-dashed border-border bg-muted/10 p-3 text-center text-[11px] text-muted-foreground">
                  Nenhuma resposta cadastrada. Clique em "Nova resposta" para começar.
                </div>
              ) : (
                <div className="space-y-2">
                  {atendimento.respostasRapidas.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-md border border-border bg-muted/10 p-2.5 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <Input
                          value={r.nome}
                          onChange={(e) => updateResposta(r.id, { nome: e.target.value })}
                          placeholder="Nome da resposta"
                          className="h-8 flex-1 text-xs"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Switch
                            checked={r.ativo}
                            onCheckedChange={(v) => updateResposta(r.id, { ativo: v })}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeResposta(r.id)}
                            className="h-7 w-7 text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <Input
                          value={r.gatilhos}
                          onChange={(e) => updateResposta(r.id, { gatilhos: e.target.value })}
                          placeholder="Gatilhos (separe por vírgula)"
                          className="h-8 text-xs sm:col-span-2"
                        />
                        <Select
                          value={r.tipo}
                          onValueChange={(v) =>
                            updateResposta(r.id, { tipo: v as "contem" | "exato" })
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="contem">Contém</SelectItem>
                            <SelectItem value="exato">Exato</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <Textarea
                        value={r.mensagem}
                        onChange={(e) => updateResposta(r.id, { mensagem: e.target.value })}
                        placeholder="Mensagem de resposta"
                        rows={2}
                        className="resize-none text-xs"
                      />
                    </div>
                  ))}
                </div>
              )}

            </div>
          )}
        </CollapsibleCard>


        {/* Fluxos */}
        <CollapsibleCard
          id="fluxos"
          open={openSections.has("fluxos")}
          onToggle={toggleSection}
          icon={<GitBranch className="h-3.5 w-3.5 text-violet-500" />}
          title="Fluxos"
          summary="Crie fluxos de conversas com múltiplas etapas"
          rightSlot={<Badge variant="outline" className="text-[10px]">Em breve</Badge>}
        >
          <div className="rounded-md border border-dashed border-border bg-muted/10 p-4 text-center">
            <p className="text-xs font-medium">Em breve</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Crie fluxos inteligentes e direcione seus atendimentos.
            </p>
          </div>
        </CollapsibleCard>

        {/* FAQ Inteligente */}
        <CollapsibleCard
          id="faq"
          open={openSections.has("faq")}
          onToggle={toggleSection}
          icon={<Brain className="h-3.5 w-3.5 text-amber-500" />}
          title="FAQ Inteligente"
          summary="Responda dúvidas com IA baseada na sua base"
          rightSlot={<Badge variant="outline" className="text-[10px]">Em breve</Badge>}
        >
          <div className="rounded-md border border-dashed border-border bg-muted/10 p-4 text-center">
            <p className="text-xs font-medium">Em breve</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Inteligência artificial para responder qualquer dúvida.
            </p>
          </div>
        </CollapsibleCard>
      </div>

      <div className="mt-3 flex justify-end">
        <Button
          type="button"
          onClick={salvar}
          disabled={saving || !podeSalvar || loading}
          className="h-10 px-5 text-sm w-full sm:w-auto"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>💾</span>}
          <span className="ml-1.5">Salvar tudo</span>
        </Button>
      </div>
    </div>
  );
}

function CollapsibleCard(props: {
  id: SectionId;
  open: boolean;
  onToggle: (id: SectionId) => void;
  icon: React.ReactNode;
  title: string;
  summary?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => props.onToggle(props.id)}
        className="flex w-full items-center gap-2 px-3 py-3 text-left hover:bg-accent/30 transition-colors"
      >
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-muted/40">
          {props.icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold leading-tight">{props.title}</div>
          {props.summary && (
            <div className="truncate text-[11px] text-muted-foreground">{props.summary}</div>
          )}
        </div>
        {props.rightSlot && <div className="shrink-0">{props.rightSlot}</div>}
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
            props.open ? "rotate-180" : ""
          }`}
        />
      </button>
      {props.open && (
        <div className="border-t border-border px-3 py-3 relative">{props.children}</div>
      )}
    </div>
  );
}

function MessageCollapsibleCard(props: {
  id: SectionId;
  open: boolean;
  onToggle: (id: SectionId) => void;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  ativo: boolean;
  onToggle2: (v: boolean) => void;
  mensagem: string;
  onMensagem: (v: string) => void;
  imagemUrl: string;
  onImagem: (v: string) => void;
  previewBg: string;
  accentRing: string;
}) {
  const max = 500;
  const resumo = props.mensagem.split("\n")[0]?.slice(0, 80) || "(sem mensagem)";
  return (
    <CollapsibleCard
      id={props.id}
      open={props.open}
      onToggle={props.onToggle}
      icon={props.icon}
      title={props.title}
      summary={resumo}
      rightSlot={
        <Badge
          variant={props.ativo ? "default" : "outline"}
          className={`text-[10px] ${props.ativo ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/15" : ""}`}
        >
          {props.ativo ? "Ativo" : "Inativo"}
        </Badge>
      }
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[11px] text-muted-foreground">{props.subtitle}</p>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground">Ativar</span>
            <Switch checked={props.ativo} onCheckedChange={props.onToggle2} />
          </div>
        </div>

        <div>
          <Label className="text-[11px]">Mensagem</Label>
          <Textarea
            value={props.mensagem}
            onChange={(e) => props.onMensagem(e.target.value.slice(0, max))}
            rows={4}
            disabled={!props.ativo}
            className="mt-1 resize-none text-sm"
          />
          <div className="mt-0.5 text-right text-[10px] text-muted-foreground">
            {props.mensagem.length}/{max}
          </div>
        </div>

        <ImageUploader
          imagemUrl={props.imagemUrl}
          onImagem={props.onImagem}
          disabled={!props.ativo}
          accentRing={props.accentRing}
        />

        {props.ativo && (props.mensagem || props.imagemUrl) && (
          <div className={`rounded-lg border border-border bg-gradient-to-br ${props.previewBg} p-2.5`}>
            <p className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
              Prévia
            </p>
            {props.imagemUrl && (
              <div className="mx-auto mb-1.5 aspect-square w-32 max-w-full rounded-md border border-border bg-background overflow-hidden">
                <img
                  src={props.imagemUrl}
                  alt=""
                  className="h-full w-full object-contain"
                  onError={(e) => (e.currentTarget.style.display = "none")}
                />
              </div>
            )}
            <p className="whitespace-pre-wrap text-xs">{props.mensagem}</p>
          </div>
        )}
      </div>
    </CollapsibleCard>
  );
}

function ImageUploader(props: {
  imagemUrl: string;
  onImagem: (v: string) => void;
  disabled?: boolean;
  accentRing: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [fileSize, setFileSize] = useState<number>(0);

  useEffect(() => {
    if (!props.imagemUrl) {
      setFileName("");
      setFileSize(0);
    } else if (!fileSize) {
      setFileSize(estimateBase64Size(props.imagemUrl));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.imagemUrl]);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const ok = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (!ok.includes(file.type)) {
      toast.error("Formato inválido. Use PNG, JPG, JPEG ou WEBP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Imagem maior que 5 MB. Use uma menor.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        toast.error("Falha ao ler imagem");
        return;
      }
      setFileName(file.name);
      setFileSize(file.size);
      props.onImagem(result);
    };
    reader.onerror = () => toast.error("Falha ao ler imagem");
    reader.readAsDataURL(file);
  };

  const remover = () => {
    props.onImagem("");
    setFileName("");
    setFileSize(0);
    if (inputRef.current) inputRef.current.value = "";
  };

  const escolher = () => inputRef.current?.click();

  return (
    <div>
      <Label className="text-[11px] flex items-center gap-1">
        <ImageIcon className="h-3 w-3" /> Imagem (opcional)
      </Label>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          handleFile(f);
        }}
      />

      {props.imagemUrl ? (
        <div
          className={`mt-1 flex items-center gap-2.5 rounded-lg border border-border bg-muted/30 p-2 ring-1 ${props.accentRing}`}
        >
          <div className="h-14 w-14 shrink-0 rounded-md border border-border bg-background overflow-hidden">
            <img
              src={props.imagemUrl}
              alt=""
              className="h-full w-full object-contain"
              onError={(e) => (e.currentTarget.style.visibility = "hidden")}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium">{fileName || "Imagem carregada"}</p>
            <p className="text-[10px] text-muted-foreground">
              {fileSize ? formatBytes(fileSize) : ""}
            </p>
            <div className="mt-1 flex gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-[11px]"
                disabled={props.disabled}
                onClick={escolher}
              >
                Trocar
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[11px] text-destructive hover:text-destructive"
                disabled={props.disabled}
                onClick={remover}
              >
                <X className="h-3 w-3" /> Remover
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={props.disabled}
          onClick={escolher}
          className="mt-1 flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border bg-muted/20 px-3 py-4 text-center hover:bg-muted/40 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Upload className="h-4 w-4 text-muted-foreground" />
          <span className="text-xs font-medium">Escolher imagem</span>
          <span className="text-[10px] text-muted-foreground">
            PNG, JPG, JPEG ou WEBP até 5 MB
          </span>
        </button>
      )}
    </div>
  );
}
