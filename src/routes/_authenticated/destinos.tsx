import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useCallback } from "react";
import {
  Plus,
  Trash2,
  RefreshCw,
  Loader2,
  Target,
  MessageSquare,
  Send,
  Clock,
  ShoppingBag,
  Tag,
  Pencil,
  Search,
  Save,
  X,
  ChevronDown,
  ShieldAlert,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { API_BASE_URL } from "@/services/api";
import { extractWhatsappSessions } from "@/lib/whatsapp-sessions";
import { CATEGORIAS, normalizarCategorias } from "@/lib/categorias";
import { usePermissoes } from "@/lib/permissoes";


export const Route = createFileRoute("/_authenticated/destinos")({
  component: DestinosPage,
});

type TipoDestino = "whatsapp" | "telegram";

interface Destino {
  id: string;
  nome: string;
  tipo: TipoDestino;
  ativo: boolean;
  conexaoId?: string;
  gruposWhatsapp?: string[];
  telegramDestinos?: string[];
  marketplaces?: string[];
  categorias?: string[];
  horarioInicio?: string;
  horarioFim?: string;
  intervaloMinutos?: number;
  maximoPorDia?: number;
  tipoMidia?: "imagem" | "texto";
  mensagemTipo?: "padrao" | "personalizada";
  templateMensagem?: string;
}

interface Sessao {
  id: string;
  nome?: string;
  tipo?: string;
  status?: string;
  conectado?: boolean;
}
interface Grupo {
  id: string;
  name: string;
}
interface TgDestino {
  nome: string;
  chatId: string;
}

const MARKETPLACES = [
  { id: "amazon", label: "Amazon" },
  { id: "shopee", label: "Shopee" },
  { id: "mercadolivre", label: "Mercado Livre" },
  { id: "aliexpress", label: "AliExpress" },
  { id: "magalu", label: "Magalu" },
  { id: "awin", label: "Awin" },
  { id: "kabum", label: "KaBuM" },
];


function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

async function api(
  path: string,
  options: { method?: string; body?: any } = {},
): Promise<{ ok: boolean; status: number; data: any }> {
  const token = getToken();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* */
  }
  return { ok: res.ok, status: res.status, data };
}

function novoDestino(): Destino {
  return {
    id: `destino_${Date.now()}`,
    nome: "",
    tipo: "whatsapp",
    ativo: true,
    conexaoId: "",
    gruposWhatsapp: [],
    telegramDestinos: [],
    marketplaces: [],
    categorias: [],
    horarioInicio: "08:00",
    horarioFim: "23:00",
    intervaloMinutos: 10,
    maximoPorDia: 40,
    tipoMidia: "imagem",
    mensagemTipo: "padrao",
    templateMensagem: "",
  };
}

function DestinosPage() {
  const navigate = useNavigate();
  const perm = usePermissoes();
  const [destinos, setDestinos] = useState<Destino[]>([]);
  const [loading, setLoading] = useState(true);
  const [sessoes, setSessoes] = useState<Sessao[]>([]);
  const [tgDestinos, setTgDestinos] = useState<TgDestino[]>([]);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draft, setDraft] = useState<Destino | null>(null);
  const [auditOpen, setAuditOpen] = useState(false);
  const [limpando, setLimpando] = useState(false);


  const handleAuth = useCallback(() => {
    toast.error("Sessão expirada");
    if (typeof window !== "undefined") localStorage.removeItem("token");
    navigate({ to: "/login" });
  }, [navigate]);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const [r1, r2, r3] = await Promise.all([
        api("/destinos"),
        api("/sessoes"),
        api("/telegram"),
      ]);
      if (r1.status === 401) return handleAuth();
      const lista: Destino[] = Array.isArray(r1.data)
        ? r1.data
        : Array.isArray(r1.data?.destinos)
          ? r1.data.destinos
          : [];
      setDestinos(
        lista.map((d: any) => {
          const rawTg =
            d?.telegramDestinos ?? d?.chatIds ?? d?.telegram ?? d?.chatId;
          const tg: string[] = Array.isArray(rawTg)
            ? rawTg.map(String)
            : rawTg
              ? [String(rawTg)]
              : [];
          // Aceita variações: gruposWhatsapp | grupos | groups | gruposIds.
          const rawGr =
            d?.gruposWhatsapp ?? d?.grupos ?? d?.groups ?? d?.gruposIds;
          const gr: string[] = Array.isArray(rawGr)
            ? rawGr
                .map((g: any) =>
                  typeof g === "string"
                    ? g
                    : g?.id?._serialized || g?.id || g?.jid || g?.chatId || "",
                )
                .map(String)
                .filter(Boolean)
            : [];
          const base = novoDestino();
          return {
            ...base,
            ...d,
            telegramDestinos: tg,
            gruposWhatsapp: gr,
            categorias: normalizarCategorias(d?.categorias),
          };
        }),
      );
      const ses: Sessao[] = r2.ok ? (extractWhatsappSessions(r2.data) as Sessao[]) : [];
      setSessoes(ses);
      const tg: TgDestino[] = Array.isArray(r3.data?.destinos)
        ? r3.data.destinos.map((d: any) => ({
            nome: d.nome || d.chatId,
            chatId: d.chatId,
          }))
        : [];
      setTgDestinos(tg);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao carregar destinos");
    } finally {
      setLoading(false);
    }
  }, [handleAuth]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const persistir = async (lista: Destino[], msg?: string) => {
    // Normaliza cada destino preservando os campos obrigatórios por tipo.
    // Nunca limpa gruposWhatsapp, telegramDestinos, conexaoId ou marketplaces.
    const payload = lista.map((d) => {
      const marketplaces = Array.isArray(d.marketplaces) ? d.marketplaces : [];
      const categorias = normalizarCategorias(d.categorias);
      if (d.tipo === "telegram") {
        const telegramDestinos = Array.isArray(d.telegramDestinos)
          ? d.telegramDestinos
          : [];
        return {
          ...d,
          tipo: "telegram" as const,
          telegramDestinos,
          marketplaces,
          categorias,
        };
      }
      const gruposWhatsapp = Array.isArray(d.gruposWhatsapp)
        ? Array.from(
            new Set(
              d.gruposWhatsapp
                .map((g: any) =>
                  typeof g === "string"
                    ? g
                    : g?.id?._serialized || g?.id || g?.jid || g?.chatId || "",
                )
                .map((s: any) => String(s).trim())
                .filter(Boolean),
            ),
          )
        : [];
      return {
        ...d,
        tipo: "whatsapp" as const,
        ativo: d.ativo !== false,
        conexaoId: d.conexaoId || "",
        gruposWhatsapp,
        telegramDestinos: [],
        marketplaces,
        categorias,
      };
    });
    console.log("[destinos] POST /destinos payload:", payload);
    const r = await api("/destinos", {
      method: "POST",
      body: payload,
    });
    if (r.status === 401) {
      handleAuth();
      return false;
    }
    if (!r.ok) {
      toast.error(r.data?.message || `Erro ${r.status}`);
      return false;
    }
    if (msg) toast.success(msg);
    setDestinos(lista);
    return true;
  };

  const toggleAtivo = async (idx: number, value: boolean) => {
    const next = destinos.map((d, i) => (i === idx ? { ...d, ativo: value } : d));
    setDestinos(next);
    await persistir(next, value ? "Destino ativado" : "Destino pausado");
  };

  const abrirNovo = () => {
    setEditingIdx(-1);
    setDraft(novoDestino());
  };
  const abrirEditar = (idx: number) => {
    setEditingIdx(idx);
    setDraft({ ...destinos[idx] });
  };
  const fecharDrawer = () => {
    setEditingIdx(null);
    setDraft(null);
  };

  const salvarDraft = async () => {
    if (!draft) return;
    if (!draft.nome.trim()) {
      toast.error("Informe um nome");
      return;
    }
    const next = [...destinos];
    if (editingIdx === -1) next.push(draft);
    else if (editingIdx !== null) next[editingIdx] = draft;
    const ok = await persistir(next, "Destino salvo");
    if (ok) fecharDrawer();
  };

  const excluir = async (idx: number) => {
    const d = destinos[idx];
    if (!d) return;
    if (!confirm(`Excluir destino "${d.nome}"?`)) return;
    // Remoção otimista — backend é fonte da verdade no reload
    setDestinos((prev) => prev.filter((x) => x.id !== d.id));
    const r = await api(`/destinos/${d.id}`, { method: "DELETE" });
    if (r.status === 401) return handleAuth();
    if (!r.ok) {
      toast.error(r.data?.message || `Falha ao excluir (${r.status})`);
    } else {
      toast.success("Destino removido");
    }
    await carregar();
  };


  // ===== Auditoria de destinos inválidos =====
  const auditoria = useMemo(() => {
    const sessaoIds = new Set(sessoes.map((s) => s.id));
    const tgIds = new Set(tgDestinos.map((t) => t.chatId));
    const visto = new Map<string, number>();
    const itens = destinos.map((d, idx) => {
      const motivos: string[] = [];
      if (!d.nome || !d.nome.trim()) motivos.push("Sem nome");
      if (d.tipo === "whatsapp") {
        if (!d.conexaoId) motivos.push("Sem conexão (sessão WhatsApp)");
        else if (!sessaoIds.has(d.conexaoId))
          motivos.push(`Sessão inexistente: ${d.conexaoId}`);
        const grupos = Array.isArray(d.gruposWhatsapp)
          ? d.gruposWhatsapp.filter((g) => typeof g === "string" && g.trim())
          : [];
        if (grupos.length === 0) motivos.push("Sem grupos válidos");
      } else if (d.tipo === "telegram") {
        const tgs = Array.isArray(d.telegramDestinos)
          ? d.telegramDestinos.filter((c) => typeof c === "string" && c.trim())
          : [];
        if (tgs.length === 0) motivos.push("Sem destinos Telegram");
        else if (!tgs.some((c) => tgIds.has(c)))
          motivos.push("Chat(s) Telegram inexistente(s)");
      }
      const chave = `${d.tipo}|${(d.nome || "").trim().toLowerCase()}|${d.conexaoId || ""}|${(d.gruposWhatsapp || []).join(",")}|${(d.telegramDestinos || []).join(",")}`;
      if (visto.has(chave)) motivos.push("Duplicado");
      else visto.set(chave, idx);
      return { idx, destino: d, motivos };
    });
    const invalidos = itens.filter((i) => i.motivos.length > 0);
    return { invalidos };
  }, [destinos, sessoes, tgDestinos]);

  const limparInvalidos = async () => {
    if (auditoria.invalidos.length === 0) {
      toast.info("Nada para limpar");
      setAuditOpen(false);
      return;
    }
    setLimpando(true);
    try {
      let okCount = 0;
      let failCount = 0;
      const idsRemovidos = new Set<string>();
      for (const item of auditoria.invalidos) {
        const r = await api(`/destinos/${item.destino.id}`, { method: "DELETE" });
        if (r.status === 401) {
          handleAuth();
          return;
        }
        if (r.ok) {
          okCount++;
          idsRemovidos.add(item.destino.id);
        } else {
          failCount++;
        }
      }
      // Remoção otimista dos que o backend confirmou
      if (idsRemovidos.size > 0) {
        setDestinos((prev) => prev.filter((d) => !idsRemovidos.has(d.id)));
      }
      if (okCount) toast.success(`${okCount} destino(s) removido(s)`);
      if (failCount) toast.error(`${failCount} destino(s) não puderam ser removidos`);
      setAuditOpen(false);
      await carregar();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao limpar destinos");
    } finally {
      setLimpando(false);
    }
  };


  return (
    <div className="relative min-h-full p-6 md:p-10 animate-fade-in">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-glow" />

      <div className="relative">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary/60 shadow-glow">
              <Target className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-foreground">
                Destinos Inteligentes
              </h1>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                Configure para onde cada oferta será enviada — por marketplace, categoria,
                horário e limite diário.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={carregar} disabled={loading}>
              <RefreshCw className={`mr-1 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Atualizar
            </Button>
            {perm.isAdminMaster && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAuditOpen(true)}
                disabled={loading}
                className={
                  auditoria.invalidos.length > 0
                    ? "border-amber-500/40 text-amber-400 hover:bg-amber-500/10"
                    : ""
                }
                title="Auditar e remover destinos sem conexão ou sem grupos válidos"
              >
                <ShieldAlert className="mr-1 h-4 w-4" />
                Limpar inválidos
                {auditoria.invalidos.length > 0 && (
                  <span className="ml-1 rounded-full bg-amber-500/20 px-1.5 text-[10px] font-semibold text-amber-300">
                    {auditoria.invalidos.length}
                  </span>
                )}
              </Button>
            )}

            <Button onClick={abrirNovo} className="bg-gradient-primary shadow-glow hover:opacity-90">
              <Plus className="mr-1 h-4 w-4" />
              Novo Destino
            </Button>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {loading && destinos.length === 0 && (
            <div className="col-span-full flex items-center justify-center rounded-xl border border-dashed border-border bg-card/40 p-12">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          )}

          {!loading && destinos.length === 0 && (
            <div className="col-span-full rounded-xl border border-dashed border-border bg-card/40 p-12 text-center">
              <Target className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">
                Nenhum destino criado. Clique em "Novo Destino" para começar.
              </p>
            </div>
          )}

          {destinos.map((d, idx) => (
            <DestinoCard
              key={d.id}
              destino={d}
              sessoes={sessoes}
              tgDestinos={tgDestinos}
              onToggle={(v) => toggleAtivo(idx, v)}
              onEdit={() => abrirEditar(idx)}
              onDelete={() => excluir(idx)}
            />
          ))}
        </div>
      </div>

      <DestinoDrawer
        open={editingIdx !== null}
        draft={draft}
        setDraft={setDraft}
        sessoes={sessoes}
        tgDestinos={tgDestinos}
        onClose={fecharDrawer}
        onSave={salvarDraft}
      />

      <AlertDialog open={auditOpen} onOpenChange={setAuditOpen}>
        <AlertDialogContent className="max-w-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-amber-400" />
              Auditoria de Destinos
            </AlertDialogTitle>
            <AlertDialogDescription>
              {auditoria.invalidos.length === 0
                ? "Nenhum destino inválido encontrado. Todos apontam para sessões válidas e têm grupos/chats configurados."
                : `Os ${auditoria.invalidos.length} destino(s) abaixo serão removidos. Destinos válidos não serão afetados.`}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {auditoria.invalidos.length > 0 && (
            <div className="max-h-80 overflow-y-auto rounded-md border border-border bg-muted/30 p-2 text-sm">
              <ul className="space-y-2">
                {auditoria.invalidos.map(({ destino, motivos }) => (
                  <li
                    key={destino.id}
                    className="rounded-md border border-amber-500/20 bg-card/60 p-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-foreground">
                        {destino.nome || <em className="text-muted-foreground">sem nome</em>}
                      </span>
                      <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        {destino.tipo}
                      </span>
                    </div>
                    {destino.conexaoId && (
                      <p className="truncate text-[11px] text-muted-foreground">
                        conexão: {destino.conexaoId}
                      </p>
                    )}
                    <ul className="mt-1 flex flex-wrap gap-1">
                      {motivos.map((m, i) => (
                        <li
                          key={i}
                          className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-300 ring-1 ring-amber-500/30"
                        >
                          {m}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={limpando}>Cancelar</AlertDialogCancel>
            {auditoria.invalidos.length > 0 && (
              <AlertDialogAction
                onClick={(e) => {
                  e.preventDefault();
                  limparInvalidos();
                }}
                disabled={limpando}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {limpando ? (
                  <>
                    <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                    Removendo…
                  </>
                ) : (
                  <>
                    <Trash2 className="mr-1 h-4 w-4" />
                    Remover {auditoria.invalidos.length}
                  </>
                )}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function DestinoCard({
  destino,
  sessoes,
  tgDestinos,
  onToggle,
  onEdit,
  onDelete,
}: {
  destino: Destino;
  sessoes: Sessao[];
  tgDestinos: TgDestino[];
  onToggle: (v: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const isWa = destino.tipo === "whatsapp";
  const sessaoMatch = isWa ? sessoes.find((s) => s.id === destino.conexaoId) : undefined;
  const conexao = isWa
    ? sessaoMatch?.nome
      ? `${sessaoMatch.nome} (${sessaoMatch.id})`
      : destino.conexaoId || "—"
    : destino.telegramDestinos && destino.telegramDestinos.length > 0
      ? destino.telegramDestinos
          .map((cid) => tgDestinos.find((t) => t.chatId === cid)?.nome || cid)
          .join(", ")
      : "—";

  const mkts = (destino.marketplaces || [])
    .map((m) => MARKETPLACES.find((x) => x.id === m)?.label || m)
    .join(" • ") || "Todos";
  const cats = (destino.categorias || []).join(" • ") || "Todas";

  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border bg-card p-5 shadow-md transition hover:shadow-lg ${
        isWa
          ? "border-emerald-500/20 hover:border-emerald-500/40"
          : "border-blue-500/20 hover:border-blue-500/40"
      }`}
    >
      <div
        className={`pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full blur-2xl ${
          isWa ? "bg-emerald-500/10" : "bg-blue-500/10"
        }`}
      />

      <div className="relative flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-lg ${
              isWa ? "bg-emerald-500/15 text-emerald-400" : "bg-blue-500/15 text-blue-400"
            }`}
          >
            {isWa ? <MessageSquare className="h-4 w-4" /> : <Send className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              {destino.nome || "Sem nome"}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {isWa ? "WhatsApp" : "Telegram"} • {conexao}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
              destino.ativo
                ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30"
                : "bg-muted text-muted-foreground ring-1 ring-border"
            }`}
          >
            {destino.ativo ? "Ativo" : "Pausado"}
          </span>
          <Switch checked={destino.ativo} onCheckedChange={onToggle} />
        </div>
      </div>

      <div className="relative mt-4 space-y-1.5 text-xs text-muted-foreground">
        <p className="flex items-start gap-1.5">
          <ShoppingBag className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/60" />
          <span className="truncate">{mkts}</span>
        </p>
        <p className="flex items-start gap-1.5">
          <Tag className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/60" />
          <span className="line-clamp-2">{cats}</span>
        </p>
        <p className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 shrink-0 text-foreground/60" />
          Das {destino.horarioInicio || "00:00"} às {destino.horarioFim || "23:59"}
        </p>
        <p className="flex items-center gap-1.5">
          <RefreshCw className="h-3.5 w-3.5 shrink-0 text-foreground/60" />
          A cada {destino.intervaloMinutos || 0} min · Limite {destino.maximoPorDia || 0}/dia
        </p>
      </div>

      <div className="relative mt-4 flex items-center gap-2">
        <Button size="sm" variant="outline" className="flex-1" onClick={onEdit}>
          <Pencil className="mr-1 h-3.5 w-3.5" />
          Editar
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={onDelete}
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function DestinoDrawer({
  open,
  draft,
  setDraft,
  sessoes,
  tgDestinos,
  onClose,
  onSave,
}: {
  open: boolean;
  draft: Destino | null;
  setDraft: (d: Destino | null) => void;
  sessoes: Sessao[];
  tgDestinos: TgDestino[];
  onClose: () => void;
  onSave: () => void;
}) {
  const perm = usePermissoes();
  const templateLiberado = perm.isAdminMaster || perm.recursos?.templatePersonalizado === true;
  const [buscaGrupo, setBuscaGrupo] = useState("");
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [loadingGrupos, setLoadingGrupos] = useState(false);
  const [atualizandoGrupos, setAtualizandoGrupos] = useState(false);
  const [filtroCat, setFiltroCat] = useState("");
  const [saving, setSaving] = useState(false);

  // Carrega grupos quando muda a sessão.
  // - Não limpa cache de grupos antes do fetch (UI rápida).
  // - Não toca em draft.gruposWhatsapp (preserva seleção do usuário).
  // - Em caso de erro, mantém a lista anterior.
  useEffect(() => {
    if (!draft || draft.tipo !== "whatsapp" || !draft.conexaoId) {
      setGrupos([]);
      return;
    }
    const sid = draft.conexaoId;
    const temCache = grupos.length > 0;
    if (temCache) setAtualizandoGrupos(true);
    else setLoadingGrupos(true);
    (async () => {
      try {
        const token = getToken();
        const res = await fetch(`${API_BASE_URL}/grupos/${encodeURIComponent(sid)}?force=true`, {
          headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        });
        const data = await res.json().catch(() => null);
        const list: any[] = Array.isArray(data?.gruposLista)
          ? data.gruposLista
          : Array.isArray(data?.grupos)
            ? data.grupos
            : Array.isArray(data)
              ? data
              : Array.isArray(data?.groups)
                ? data.groups
                : Array.isArray(data?.data)
                  ? data.data
                  : [];
        const mapped = list.map((g, i) => {
          const id = g?.id?._serialized || g?.id || g?.gid || g?.jid || g?.chatId || String(i);
          const name = g?.nome || g?.name || g?.subject || "Grupo sem nome";
          return { id: String(id), name };
        });
        setGrupos(mapped);
      } catch {
        // mantém cache atual
      } finally {
        setLoadingGrupos(false);
        setAtualizandoGrupos(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.conexaoId, draft?.tipo]);

  const upd = (patch: Partial<Destino>) => {
    if (!draft) return;
    setDraft({ ...draft, ...patch });
  };

  const toggleArray = (key: "marketplaces" | "categorias" | "gruposWhatsapp" | "telegramDestinos", value: string) => {
    if (!draft) return;
    const cur = (draft[key] as string[]) || [];
    const has = cur.includes(value);
    upd({ [key]: has ? cur.filter((x) => x !== value) : [...cur, value] } as any);
  };

  const setArray = (key: "marketplaces" | "categorias" | "gruposWhatsapp" | "telegramDestinos", values: string[]) => {
    upd({ [key]: values } as any);
  };

  const filteredCats = useMemo(
    () => CATEGORIAS.filter((c) => c.label.toLowerCase().includes(filtroCat.toLowerCase())),
    [filtroCat],
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave();
    } finally {
      setSaving(false);
    }
  };

  if (!draft) return null;

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto p-0 sm:max-w-xl"
      >
        <div className="flex h-full flex-col">
          <SheetHeader className="border-b border-border px-6 py-4">
            <SheetTitle className="flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              {draft.nome ? `Editar — ${draft.nome}` : "Novo Destino"}
            </SheetTitle>
            <SheetDescription>
              Configure conexão, marketplaces, categorias e regras de envio.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {/* Bloco 1 — Identificação */}
            <Block title="Identificação" defaultOpen>
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs">Nome do destino</Label>
                  <Input
                    value={draft.nome}
                    onChange={(e) => upd({ nome: e.target.value })}
                    placeholder="Ex: D1EGOPC HARDWARE"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Tipo</Label>
                    <Select
                      value={draft.tipo}
                      onValueChange={(v) =>
                        upd({
                          tipo: v as TipoDestino,
                          conexaoId: "",
                          gruposWhatsapp: [],
                          telegramDestinos: [],
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="whatsapp">WhatsApp</SelectItem>
                        <SelectItem value="telegram">Telegram</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-end justify-between rounded-md border border-border bg-card/60 px-3 py-2">
                    <span className="text-xs text-muted-foreground">Ativo</span>
                    <Switch
                      checked={draft.ativo}
                      onCheckedChange={(v) => upd({ ativo: v })}
                    />
                  </div>
                </div>
              </div>
            </Block>

            {/* Bloco 2 — Conexão */}
            <Block title="Conexão" defaultOpen>
              {draft.tipo === "whatsapp" ? (
                <div className="space-y-1">
                  <Label className="text-xs">Sessão WhatsApp</Label>
                  <Select
                    value={draft.conexaoId || ""}
                    onValueChange={(v) => upd({ conexaoId: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione uma sessão" />
                    </SelectTrigger>
                    <SelectContent>
                      {sessoes.length === 0 ? (
                        <SelectItem value="__none" disabled>
                          Nenhuma sessão cadastrada
                        </SelectItem>
                      ) : (
                        sessoes.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            <span className="flex flex-col">
                              <span className="font-medium">{s.nome || s.id}</span>
                              {s.nome && s.nome !== s.id && (
                                <span className="text-[11px] text-muted-foreground font-mono">{s.id}</span>
                              )}
                            </span>
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Selecione abaixo os canais/bots Telegram cadastrados na aba Conexões.
                </p>
              )}
            </Block>

            {/* Bloco 3 — Grupos / Canais */}
            <Block title={draft.tipo === "whatsapp" ? "Grupos WhatsApp" : "Canais Telegram"}>
              {draft.tipo === "whatsapp" ? (
                !draft.conexaoId ? (
                  <p className="text-xs text-muted-foreground">
                    Selecione uma sessão para listar grupos.
                  </p>
                ) : loadingGrupos && grupos.length === 0 ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                ) : (() => {
                  const selecionados = draft.gruposWhatsapp || [];
                  const busca = buscaGrupo.trim().toLowerCase();
                  const norm = (s: string) =>
                    s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
                  const gruposFiltrados = busca
                    ? grupos.filter((g) => norm(g.name).includes(norm(busca)))
                    : grupos;
                  // Grupos salvos no destino que não estão na nova lista da sessão:
                  // mantemos visíveis para o usuário não perder a seleção.
                  const idsAtuais = new Set(grupos.map((g) => g.id));
                  const extras = selecionados
                    .filter((id) => !idsAtuais.has(id))
                    .filter((id) => (busca ? norm(id).includes(norm(busca)) : true))
                    .map((id) => ({
                      id,
                      label: `${id} — Grupo salvo não encontrado na sessão atual`,
                    }));
                  const items = [
                    ...gruposFiltrados.map((g) => ({ id: g.id, label: g.name })),
                    ...extras,
                  ];
                  return (
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          value={buscaGrupo}
                          onChange={(e) => setBuscaGrupo(e.target.value)}
                          placeholder="Buscar grupo WhatsApp..."
                          className="h-8 pl-7 text-xs"
                        />
                      </div>
                      {atualizandoGrupos && (
                        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Atualizando grupos...
                        </p>
                      )}
                      {items.length === 0 ? (
                        <p className="text-xs text-muted-foreground">Nenhum grupo encontrado.</p>
                      ) : (
                        <CheckList
                          items={items}
                          selected={selecionados}
                          onToggle={(v) => toggleArray("gruposWhatsapp", v)}
                          onAll={() =>
                            setArray(
                              "gruposWhatsapp",
                              Array.from(new Set([...selecionados, ...gruposFiltrados.map((g) => g.id)])),
                            )
                          }
                          onClear={() => setArray("gruposWhatsapp", [])}
                        />
                      )}
                    </div>
                  );
                })()
              ) : (() => {
                // Inclui chatIds já salvos no destino mesmo se não estiverem em tgDestinos,
                // para que sejam exibidos e preservados ao salvar.
                const selecionados = draft.telegramDestinos || [];
                const baseItems = tgDestinos.map((t) => ({ id: t.chatId, label: t.nome }));
                const extras = selecionados
                  .filter((cid) => !tgDestinos.some((t) => t.chatId === cid))
                  .map((cid) => ({ id: cid, label: cid }));
                const items = [...baseItems, ...extras];
                if (items.length === 0) {
                  return (
                    <p className="text-xs text-muted-foreground">
                      Nenhum destino Telegram cadastrado. Crie um em Conexões → Telegram.
                    </p>
                  );
                }
                return (
                  <CheckList
                    items={items}
                    selected={selecionados}
                    onToggle={(v) => toggleArray("telegramDestinos", v)}
                    onAll={() => setArray("telegramDestinos", items.map((i) => i.id))}
                    onClear={() => setArray("telegramDestinos", [])}
                  />
                );
              })()}
            </Block>

            {/* Bloco 4 — Marketplaces */}
            <Block title="Marketplaces" defaultOpen>
              <CheckList
                items={MARKETPLACES.map((m) => ({ id: m.id, label: m.label }))}
                selected={draft.marketplaces || []}
                onToggle={(v) => toggleArray("marketplaces", v)}
                onAll={() => setArray("marketplaces", MARKETPLACES.map((m) => m.id))}
                onClear={() => setArray("marketplaces", [])}
              />
            </Block>

            {/* Bloco 5 — Categorias */}
            <Block title="Categorias">
              <div className="relative mb-2">
                <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={filtroCat}
                  onChange={(e) => setFiltroCat(e.target.value)}
                  placeholder="Buscar categoria..."
                  className="h-8 pl-7 text-xs"
                />
              </div>
              <CheckList
                items={filteredCats.map((c) => ({ id: c.id, label: c.label }))}
                selected={draft.categorias || []}
                onToggle={(v) => toggleArray("categorias", v)}
                onAll={() => setArray("categorias", CATEGORIAS.map((c) => c.id))}
                onClear={() => setArray("categorias", [])}
              />
            </Block>

            {/* Bloco 6 — Regras */}
            <Block title="Regras de envio" defaultOpen>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Início</Label>
                  <Input
                    type="time"
                    value={draft.horarioInicio || ""}
                    onChange={(e) => upd({ horarioInicio: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Fim</Label>
                  <Input
                    type="time"
                    value={draft.horarioFim || ""}
                    onChange={(e) => upd({ horarioFim: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Intervalo (min)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={draft.intervaloMinutos ?? 0}
                    onChange={(e) =>
                      upd({ intervaloMinutos: Number(e.target.value) || 0 })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Máx por dia</Label>
                  <Input
                    type="number"
                    min={0}
                    value={draft.maximoPorDia ?? 0}
                    onChange={(e) => upd({ maximoPorDia: Number(e.target.value) || 0 })}
                  />
                </div>
                <div className="col-span-2 space-y-1">
                  <Label className="text-xs">Tipo de mídia</Label>
                  <Select
                    value={draft.tipoMidia || "imagem"}
                    onValueChange={(v) => upd({ tipoMidia: v as any })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="imagem">Imagem + legenda</SelectItem>
                      <SelectItem value="texto">Texto com link/preview</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-2 space-y-2 rounded-md border border-border/60 bg-muted/20 p-3">
                  <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                    Mensagem da oferta
                  </Label>
                  <div className="flex flex-wrap gap-2">
                    <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-sm">
                      <input
                        type="radio"
                        name={`msg-tipo-${draft.id}`}
                        checked={(draft.mensagemTipo || "padrao") === "padrao"}
                        onChange={() => upd({ mensagemTipo: "padrao" })}
                      />
                      Padrão Optimus
                    </label>
                    <label
                      className={`flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-sm ${
                        templateLiberado ? "cursor-pointer" : "cursor-not-allowed opacity-50"
                      }`}
                      title={templateLiberado ? "" : "Recurso não disponível no seu plano"}
                    >
                      <input
                        type="radio"
                        name={`msg-tipo-${draft.id}`}
                        disabled={!templateLiberado}
                        checked={draft.mensagemTipo === "personalizada"}
                        onChange={() => upd({ mensagemTipo: "personalizada" })}
                      />
                      Personalizada
                    </label>
                  </div>

                  {draft.mensagemTipo === "personalizada" && templateLiberado && (
                    <div className="space-y-2 pt-1">
                      <Textarea
                        rows={8}
                        placeholder={"🔥 {titulo}\n\nDe {precoAntigo} por {preco}\nEconomize {economia} ({desconto})\n{parcelamento}\n\nCupom: {cupom}\n{avisoCupom}\n\n👉 {link}"}
                        value={draft.templateMensagem || ""}
                        onChange={(e) => upd({ templateMensagem: e.target.value })}
                        className="font-mono text-xs"
                      />
                      <div className="space-y-1">
                        <p className="text-[11px] text-muted-foreground">
                          Placeholders disponíveis (clique para inserir):
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {[
                            "{titulo}",
                            "{preco}",
                            "{precoAntigo}",
                            "{desconto}",
                            "{economia}",
                            "{cupom}",
                            "{avisoCupom}",
                            "{parcelamento}",
                            "{link}",
                            "{marketplace}",
                            "{categoria}",
                          ].map((ph) => (
                            <button
                              key={ph}
                              type="button"
                              onClick={() =>
                                upd({
                                  templateMensagem:
                                    (draft.templateMensagem || "") + ph,
                                })
                              }
                              className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] text-primary hover:bg-primary/20"
                            >
                              {ph}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {!templateLiberado && (
                    <p className="text-[11px] text-muted-foreground">
                      Mensagem personalizada disponível em planos com o recurso
                      <strong> Template Personalizado de Ofertas</strong>.
                    </p>
                  )}
                </div>
              </div>
            </Block>
          </div>

          <SheetFooter className="border-t border-border bg-card/60 px-6 py-3">
            <Button variant="outline" onClick={onClose} disabled={saving}>
              <X className="mr-1 h-4 w-4" />
              Cancelar
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving}
              className="bg-gradient-primary hover:opacity-90"
            >
              {saving ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-1 h-4 w-4" />
              )}
              Salvar Destino
            </Button>
          </SheetFooter>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Block({
  title,
  children,
  defaultOpen = false,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div className="rounded-lg border border-border bg-card/40">
        <CollapsibleTrigger className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm font-medium text-foreground hover:bg-card/80">
          {title}
          <ChevronDown
            className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="border-t border-border px-3 py-3">
          {children}
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}

function CheckList({
  items,
  selected,
  onToggle,
  onAll,
  onClear,
}: {
  items: { id: string; label: string }[];
  selected: string[];
  onToggle: (id: string) => void;
  onAll: () => void;
  onClear: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">
          {selected.length} de {items.length} selecionados
        </span>
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onAll}>
            Marcar todos
          </Button>
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={onClear}>
            Limpar
          </Button>
        </div>
      </div>
      <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border border-border bg-background/40 p-2">
        {items.length === 0 ? (
          <p className="px-1 py-2 text-xs text-muted-foreground">Nada disponível.</p>
        ) : (
          items.map((it) => {
            const checked = selected.includes(it.id);
            return (
              <label
                key={it.id}
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm hover:bg-muted/40"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => onToggle(it.id)}
                />
                <span className="truncate">{it.label}</span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
