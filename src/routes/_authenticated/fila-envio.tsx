import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useCallback, useMemo } from "react";
import {
  Clock,
  Send,
  Trash2,
  CheckCircle2,
  XCircle,
  Loader2,
  Power,
  AlertTriangle,
  Eye,
  Copy,
  ExternalLink,
  MessageCircle,
  Store,
  Search,
  Filter,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ofertasApi } from "@/lib/ofertas-api";
import { destinosApi } from "@/lib/destinos-api";
import { formatarPrecoSeguro, toMarketplaceId } from "@/lib/ofertas";
import { normalizarCategoria } from "@/lib/categorias";
import { auth } from "@/lib/auth";
import {
  fetchSessionStatus,
  statusMessage,
  STATUS_API_BASE,
} from "@/services/status";
import {
  fetchWhatsappSessions,
  getPreferredWhatsappSessionId,
  isWhatsappSessionOnline,
} from "@/lib/whatsapp-sessions";
import mpMercadoLivre from "@/assets/marketplaces/mercadolivre.png";
import mpShopee from "@/assets/marketplaces/shopee.png";
import mpAmazon from "@/assets/marketplaces/amazon.png";
import mpAliexpress from "@/assets/marketplaces/aliexpress.png";
import chWhatsapp from "@/assets/channels/whatsapp.png";
import chTelegram from "@/assets/channels/telegram.png";
import manivelaAsset from "@/assets/manivela.png.asset.json";

const API_BASE = "https://automacao-promocoes-production.up.railway.app";
const API_FILA = `${API_BASE}/fila`;
const API_AUTOMACAO = `${API_BASE}/automacao`;
const API_AUTOMACAO_TOGGLE = `${API_BASE}/automacao/toggle`;
const API_FILA_STATUS = `${API_BASE}/fila/status`;

interface FilaStatusData {
  ativa: boolean;
  ultimoEnvioFila: number;
  proximoEnvio: number;
  restanteSegundos: number;
  pendentes: number;
}

function formatMMSS(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m.toString().padStart(2, "0")}:${r.toString().padStart(2, "0")}`;
}

export const Route = createFileRoute("/_authenticated/fila-envio")({
  component: FilaEnvioPage,
});

function authHeaders(): Record<string, string> {
  const token = auth.getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function toTimestamp(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const s = value.trim();
    // Formato BR: "16/05/2026, 23:19:55" ou "16/05/2026 23:19:55" ou "16/05/2026"
    const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
    if (br) {
      const [, dd, mm, yyRaw, hh = "0", mi = "0", ss = "0"] = br;
      const yy = yyRaw.length === 2 ? 2000 + Number(yyRaw) : Number(yyRaw);
      const d = new Date(yy, Number(mm) - 1, Number(dd), Number(hh), Number(mi), Number(ss));
      const t = d.getTime();
      return Number.isFinite(t) ? t : null;
    }
    const parsed = Date.parse(s);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes}m ${seconds.toString().padStart(2, "0")}s` : `${seconds}s`;
}

function FilaEnvioPage() {
  const [items, setItems] = useState<any[]>([]);
  const [filaTotals, setFilaTotals] = useState<{ total: number | null; pendentes: number | null; enviados: number | null }>({ total: null, pendentes: null, enviados: null });
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"pendentes" | "enviados" | "erros">("pendentes");
  const [busca, setBusca] = useState("");
  const [marketplaceFiltro, setMarketplaceFiltro] = useState<string>("all");

  // Automação controls
  const [filaAtiva, setFilaAtiva] = useState(false);
  const [togglingFila, setTogglingFila] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [filaStatus, setFilaStatus] = useState<FilaStatusData | null>(null);
  const [restante, setRestante] = useState<number>(0);
  const [sessaoConectada, setSessaoConectada] = useState<boolean | null>(null);
  const [sessaoAtualId, setSessaoAtualId] = useState<string>("");
  const [gruposCount, setGruposCount] = useState<number>(0);
  const [reconectando, setReconectando] = useState(false);
  const [sessoesList, setSessoesList] = useState<Array<{
    id: string;
    nome: string;
    conectado: boolean;
    grupos: number;
    destinos: number;
  }>>([]);
  const [detalhe, setDetalhe] = useState<any | null>(null);
  const [expandedMobile, setExpandedMobile] = useState<string | number | null>(null);

  const fetchSessoesResumo = useCallback(async () => {
    try {
      const [lista, resDest] = await Promise.all([
        fetchWhatsappSessions(),
        fetch(`${API_BASE}/destinos`, {
          headers: { ...authHeaders() },
          cache: "no-store",
        }).catch(() => null),
      ]);

      // Aggregate destinos inteligentes by conexaoId (whatsapp only).
      const destinosPorSessao: Record<string, number> = {};
      if (resDest && resDest.ok) {
        try {
          const dd = await resDest.json().catch(() => null);
          const dList: any[] = Array.isArray(dd)
            ? dd
            : Array.isArray(dd?.destinos)
              ? dd.destinos
              : Array.isArray(dd?.destinosInteligentes)
                ? dd.destinosInteligentes
                : [];
          for (const d of dList) {
            const tipo = String(d?.tipo || "").toLowerCase();
            if (tipo !== "whatsapp") continue;
            if (d?.ativo === false) continue;
            const cid = String(d?.conexaoId || "");
            if (!cid) continue;
            const grupos = Array.isArray(d?.gruposWhatsapp)
              ? d.gruposWhatsapp
              : Array.isArray(d?.grupos)
                ? d.grupos
                : Array.isArray(d?.groups)
                  ? d.groups
                  : [];
            destinosPorSessao[cid] = (destinosPorSessao[cid] || 0) + grupos.length;
          }
        } catch {
          /* ignore */
        }
      }

      const mapped = await Promise.all(
        lista.map(async (s: any) => {
          const id = String(s.id || "");
          // Status em tempo real
          let conectado = isWhatsappSessionOnline(s);
          try {
            const st = await fetchSessionStatus(id);
            conectado = st.conectado || isWhatsappSessionOnline(st.raw);
          } catch {
            /* mantém */
          }
          // Destinos: prioriza /destinos (destinosInteligentes), depois /sessoes, fallback localStorage
          let destinos = destinosPorSessao[id] || 0;
          if (!destinos) {
            destinos =
              typeof s.destinos === "number"
                ? s.destinos
                : Array.isArray(s.destinos)
                  ? s.destinos.length
                  : Array.isArray(s.destinosPorSessao)
                    ? s.destinosPorSessao.length
                    : 0;
          }
          if (!destinos) {
            try {
              destinos = (await destinosApi.get(id)).length;
            } catch {
              /* ignore */
            }
          }
          const grupos =
            typeof s.grupos === "number"
              ? s.grupos
              : Array.isArray(s.grupos)
                ? s.grupos.length
                : (s.qtdGrupos ?? 0);
          return {
            id,
            nome: s.nome || s.name || id,
            conectado,
            grupos: Number(grupos) || 0,
            destinos: Number(destinos) || 0,
          };
        }),
      );
      const preferida = mapped.find((s) => s.conectado) || mapped[0];
      setSessaoAtualId(preferida?.id || "");
      setSessaoConectada(mapped.some((s) => s.conectado));
      setSessoesList(mapped);
    } catch {
      /* silent */
    }
  }, []);

  const checkSessao = useCallback(async () => {
    try {
      const id = sessaoAtualId || (await getPreferredWhatsappSessionId());
      setSessaoAtualId(id);
      const st = await fetchSessionStatus(id);
      const conectado = st.conectado || isWhatsappSessionOnline(st.raw);
      setSessaoConectada(conectado);
      return conectado;
    } catch {
      setSessaoConectada(false);
      return false;
    }
  }, [sessaoAtualId]);

  const checkGrupos = useCallback(async () => {
    try {
      const sid = sessaoAtualId || (await getPreferredWhatsappSessionId());
      if (!sid) return;
      setSessaoAtualId(sid);
      const res = await fetch(
        `${STATUS_API_BASE}/grupos/${encodeURIComponent(sid)}`,
        { headers: { ...authHeaders() }, cache: "no-store" },
      );
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const list = Array.isArray(data)
          ? data
          : data?.grupos ?? data?.groups ?? data?.data ?? [];
        const count = Array.isArray(list) ? list.length : 0;
        // Não zera se a chamada falhar — mantém valor anterior
        setGruposCount(count);
      }
      // Em caso de erro/400, mantém o valor anterior (backend pode estar reconectando)
    } catch {
      /* mantém valor anterior */
    }
  }, [sessaoAtualId]);

  const handleReconectar = async () => {
    setReconectando(true);
    try {
      const sid = sessaoAtualId || (await getPreferredWhatsappSessionId());
      if (!sid) throw new Error("Nenhuma sessão encontrada");
      setSessaoAtualId(sid);
      await fetch(`${STATUS_API_BASE}/conectar`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ id: sid }),
      });
      toast.success("Reconectando WhatsApp...");
      setTimeout(() => {
        checkSessao();
        checkGrupos();
      }, 1500);
    } catch {
      toast.error("Falha ao iniciar reconexão");
    } finally {
      setReconectando(false);
    }
  };

  const fetchFilaStatus = useCallback(async () => {
    try {
      const res = await fetch(API_FILA_STATUS, {
        headers: { "Content-Type": "application/json", ...authHeaders() },
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as FilaStatusData;
        setFilaStatus(data);
        setRestante(Number(data.restanteSegundos) || 0);
      }
    } catch {
      /* silent */
    }
  }, []);

  const reload = useCallback(async () => {
    try {
      const res = await fetch(API_FILA, {
        headers: { "Content-Type": "application/json", ...authHeaders() },
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data)
          ? data
          : (data?.fila ?? data?.itens ?? data?.data ?? []);
        setItems(Array.isArray(list) ? list : []);
        if (!Array.isArray(data)) {
          setFilaTotals({
            total: typeof data?.total === "number" ? data.total : null,
            pendentes: typeof data?.pendentes === "number" ? data.pendentes : null,
            enviados: typeof data?.enviados === "number" ? data.enviados : null,
          });
        } else {
          setFilaTotals({ total: null, pendentes: null, enviados: null });
        }
      }
    } catch {
      /* silent */
    } finally {
      setLoading(false);
    }
  }, []);


  const loadAutomacao = useCallback(async () => {
    try {
      const res = await fetch(API_AUTOMACAO, {
        headers: { ...authHeaders() },
      });
      if (res.ok) {
        const data = await res.json();
        const ativoVal =
          data.ativo ?? data.ativa ?? data.ligada ?? data.running ?? data.config?.ativo;
        setFilaAtiva(ativoVal === true);
      }
    } catch {
      /* silent */
    }
  }, []);

  useEffect(() => {
    reload();
    loadAutomacao();
    fetchFilaStatus();
    checkSessao();
    checkGrupos();
    fetchSessoesResumo();
    const interval = setInterval(() => {
      reload();
      loadAutomacao();
    }, 5_000);
    const statusInterval = setInterval(() => {
      fetchFilaStatus();
    }, 5_000);
    const sessaoInterval = setInterval(() => {
      checkSessao();
      fetchSessoesResumo();
    }, 10_000);
    // Grupos: consultar a cada 30s para evitar rate limit
    const gruposInterval = setInterval(() => {
      checkGrupos();
    }, 30_000);
    return () => {
      clearInterval(interval);
      clearInterval(statusInterval);
      clearInterval(sessaoInterval);
      clearInterval(gruposInterval);
    };
  }, [reload, loadAutomacao, fetchFilaStatus, checkSessao, checkGrupos, fetchSessoesResumo]);

  const sessaoOk = sessaoConectada === true;

  useEffect(() => {
    const countdown = setInterval(() => {
      setNow(Date.now());
      // Countdown só corre quando sessão estiver válida e automação ativa
      if (sessaoOk && filaAtiva) {
        setRestante((prev) => (prev > 0 ? prev - 1 : 0));
      }
    }, 1_000);
    return () => clearInterval(countdown);
  }, [sessaoOk, filaAtiva]);

  const handleToggleFila = async () => {
    setTogglingFila(true);
    try {
      const res = await fetch(API_AUTOMACAO_TOGGLE, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
      });
      if (res.ok) {
        // Sincroniza com backend chamando /automacao novamente
        await loadAutomacao();
        await fetchFilaStatus();
        await reload();
        // Lê estado atualizado para feedback
        const check = await fetch(API_AUTOMACAO, {
          headers: { ...authHeaders() },
          cache: "no-store",
        });
        if (check.ok) {
          const data = await check.json().catch(() => ({}));
          const ativoVal =
            data.ativo ?? data.ativa ?? data.ligada ?? data.running ?? data.config?.ativo;
          const novaAtiva = ativoVal === true;
          setFilaAtiva(novaAtiva);
          toast.success(novaAtiva ? "Fila ativada" : "Fila desligada");
        }
      } else {
        toast.error("Erro ao alternar fila");
      }
    } catch {
      toast.error("Erro ao alternar fila");
    } finally {
      setTogglingFila(false);
    }
  };

  const handleEnviar = async (item: any, index: number) => {
    const id = item._id || item.id || `idx-${index}`;
    setSendingId(id);
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        toast.error("Faça login novamente");
        return;
      }
      // Aviso opcional de sessão — não bloqueia o envio.
      // O backend valida permissão/sessão e devolve erro se necessário.
      try {
        const sid = sessaoAtualId || (await getPreferredWhatsappSessionId());
        if (sid) setSessaoAtualId(sid);
        const st = await fetchSessionStatus(sid);
        if (!st.conectado && !isWhatsappSessionOnline(st.raw)) {
          toast.warning(statusMessage(st.status), {
            description: "Tentando enviar mesmo assim…",
          });
        }
      } catch {
        /* ignora — segue tentando enviar */
      }

      const res = await fetch(`${API_FILA}/${index}/enviar-agora`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success("Enviado com sucesso");
      } else {
        const errMsg =
          data?.erro || data?.error || data?.message || "falha ao enviar";
        toast.error(`Erro ${res.status}: ${errMsg}`);
      }
    } catch (err: any) {
      toast.error(err?.message || "Falha ao enviar");
    } finally {
      setSendingId(null);
      reload();
    }
  };

  const getItemId = (it: any): string | null => {
    const id = it?.id ?? it?._id ?? it?.itemId ?? it?.ofertaId ?? null;
    return id ? String(id) : null;
  };

  const deleteItemById = async (id: string) => {
    const res = await fetch(`${API_FILA}/item/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { ...authHeaders() },
    });
    return res.ok;
  };

  const handleRemover = async (item: any) => {
    const id = getItemId(item);
    if (!id) {
      toast.error("Item sem ID — recarregue a fila");
      return;
    }
    if (!window.confirm("Tem certeza que deseja remover da fila?")) return;
    try {
      const ok = await deleteItemById(id);
      if (ok) toast.success("Removido da fila");
      else toast.error("Erro ao remover");
    } catch {
      toast.error("Erro ao remover");
    }
    reload();
    fetchFilaStatus();
  };

  const [clearing, setClearing] = useState<null | "fila" | "enviados" | "ofertas">(null);
  const [confirmClearErrosOpen, setConfirmClearErrosOpen] = useState(false);
  const [clearingErros, setClearingErros] = useState(false);

  const removeManyByIds = async (list: any[]) => {
    for (const it of list) {
      const id = getItemId(it);
      if (!id) continue;
      try {
        await deleteItemById(id);
      } catch {
        /* continua */
      }
    }
  };

  const handleLimparFila = async () => {
    if (!pendentes.length) {
      toast.info("Não há pendentes para remover");
      return;
    }
    if (!window.confirm(`Remover ${pendentes.length} oferta(s) pendente(s) da fila?`)) return;
    setClearing("fila");
    try {
      // Se não houver enviados, usar rota /fila/limpar (mais eficiente, multiusuário-safe)
      if (enviados.length === 0) {
        const res = await fetch(`${API_FILA}/limpar`, {
          method: "DELETE",
          headers: { ...authHeaders() },
        });
        if (!res.ok) {
          // fallback por item
          await removeManyByIds(pendentes);
        }
      } else {
        await removeManyByIds(pendentes);
      }
      toast.success("Fila de pendentes limpa");
    } finally {
      setClearing(null);
      reload();
      fetchFilaStatus();
    }
  };

  const handleLimparEnviados = async () => {
    if (!enviados.length) {
      toast.info("Nenhum enviado para limpar");
      return;
    }
    if (!window.confirm(`Remover ${enviados.length} oferta(s) já enviada(s) do histórico?`)) return;
    setClearing("enviados");
    try {
      await removeManyByIds(enviados);
      toast.success("Histórico de enviados limpo");
    } finally {
      setClearing(null);
      reload();
      fetchFilaStatus();
    }
  };

  const handleLimparErros = async () => {
    if (!erros.length) {
      toast.info("Nenhum erro para limpar");
      setConfirmClearErrosOpen(false);
      return;
    }
    setClearingErros(true);
    try {
      const res = await fetch(`${API_FILA}/erros/limpar`, {
        method: "DELETE",
        headers: { ...authHeaders() },
      });
      if (res.ok) {
        toast.success("Itens com erro removidos");
      } else {
        // fallback: remover um por um
        await removeManyByIds(erros);
        toast.success("Itens com erro removidos");
      }
    } catch {
      // fallback: remover um por um
      await removeManyByIds(erros);
      toast.success("Itens com erro removidos");
    } finally {
      setClearingErros(false);
      setConfirmClearErrosOpen(false);
      reload();
      fetchFilaStatus();
    }
  };

  const handleExcluirTodasOfertas = async () => {
    if (
      !window.confirm(
        "Atenção: isso vai excluir TODAS as ofertas cadastradas (não só a fila). Continuar?",
      )
    )
      return;
    setClearing("ofertas");
    try {
      // 1) limpa a fila inteira do usuário atual
      try {
        const res = await fetch(`${API_FILA}/limpar`, {
          method: "DELETE",
          headers: { ...authHeaders() },
        });
        if (!res.ok) {
          await removeManyByIds(items);
        }
      } catch {
        await removeManyByIds(items);
      }
      // 2) exclui todas as ofertas via API interna
      const list = await ofertasApi.list().catch(() => []);
      for (const o of list) {
        try {
          await ofertasApi.remove(o.id);
        } catch {
          /* continua */
        }
      }
      toast.success("Todas as ofertas foram excluídas");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao excluir ofertas");
    } finally {
      setClearing(null);
      reload();
      fetchFilaStatus();
    }
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "pendente":
        return (
          <Badge variant="outline" className="text-yellow-500 border-yellow-500/40">
            <Clock className="mr-1 h-3 w-3" /> Pendente
          </Badge>
        );
      case "enviado":
        return (
          <Badge variant="default" className="bg-green-600">
            <CheckCircle2 className="mr-1 h-3 w-3" /> Enviado
          </Badge>
        );
      case "erro":
        return (
          <Badge variant="destructive">
            <XCircle className="mr-1 h-3 w-3" /> Erro
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const pendentes = items.filter((i) => (i.status || "pendente") === "pendente");
  const enviados = items.filter((i) => i.status === "enviado");
  const erros = items.filter((i) => i.status === "erro");

  const MP_LABEL: Record<string, string> = {
    amazon: "Amazon",
    mercadolivre: "Mercado Livre",
    shopee: "Shopee",
    aliexpress: "AliExpress",
    awin: "Awin",
    kabum: "KaBuM",
    magalu: "Magalu",
  };

  function normalizarMarketplaceFiltro(raw: string): { id: string; label: string } {
    const id = toMarketplaceId(raw);
    if (id !== "outro") return { id, label: MP_LABEL[id] || id };
    const bruto = String(raw || "").trim();
    return { id: bruto.toLowerCase(), label: bruto || "—" };
  }

  // Lista única de marketplaces para o filtro
  const marketplacesDisponiveis = useMemo(() => {
    const map = new Map<string, string>();
    for (const it of items) {
      const raw = String(it.marketplace || it.loja || "").trim();
      if (!raw) continue;
      const { id, label } = normalizarMarketplaceFiltro(raw);
      map.set(id, label);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  }, [items]);

  const aplicaFiltros = useCallback(
    (list: any[]) => {
      const q = busca.trim().toLowerCase();
      return list.filter((it) => {
        if (marketplaceFiltro !== "all") {
          const m = String(it.marketplace || it.loja || "").trim();
          if (normalizarMarketplaceFiltro(m).id !== marketplaceFiltro) return false;
        }
        if (q) {
          const hay = `${it.titulo || it.nome || ""} ${it.marketplace || ""} ${it.cupom || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    },
    [busca, marketplaceFiltro],
  );

  const pendentesFiltrados = useMemo(() => aplicaFiltros(pendentes), [aplicaFiltros, pendentes]);
  const enviadosFiltrados = useMemo(() => aplicaFiltros(enviados), [aplicaFiltros, enviados]);
  const errosFiltrados = useMemo(() => aplicaFiltros(erros), [aplicaFiltros, erros]);

  const proximoEnvioTexto = useMemo(() => {
    if (pendentes.length === 0) return "Sem ofertas na fila";
    if (!filaAtiva) return "Fila pausada";
    return "Controlado por destino";
  }, [filaAtiva, pendentes.length]);

  const formatClock = (ts: number) => {
    const d = new Date(ts);
    const pad = (n: number) => n.toString().padStart(2, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };



  const formatDateTime = (ts?: number | string | null) => {
    const v = toTimestamp(ts);
    if (!v) return { data: "—", hora: "" };
    const d = new Date(v);
    const pad = (n: number) => n.toString().padStart(2, "0");
    return {
      data: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`,
      hora: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    };
  };

  const tipoEnvioMeta = (item: any) => {
    const raw = String(item.tipoEnvio || item.canal || item.tipo || "").toLowerCase();
    const destinosEnv: any[] = Array.isArray(item.destinosEnviados)
      ? item.destinosEnviados
      : Array.isArray(item.destinos)
        ? item.destinos
        : [];
    const enviado = String(item.status || "").toLowerCase() === "enviado" || destinosEnv.length > 0;
    const primeiroTipo = String(destinosEnv[0]?.tipo || destinosEnv[0]?.canal || "").toLowerCase();
    const destStrs = destinosEnv.map((d) => String(d?.tipo || d?.canal || d?.nome || "").toLowerCase());
    const hasTelegram = destStrs.some((s) => s.includes("telegram")) || primeiroTipo.includes("telegram") || raw.includes("telegram");
    const hasWhats = destStrs.some((s) => s.includes("whats")) || primeiroTipo.includes("whats") || raw.includes("whats");
    const keys: string[] = [];
    if (hasWhats) keys.push("whatsapp");
    if (hasTelegram) keys.push("telegram");
    if (hasTelegram && !hasWhats) return { nome: "Telegram", key: "telegram", keys, color: "text-sky-400", bg: "bg-sky-500/10", border: "border-sky-500/30", enviado };
    if (hasWhats && !hasTelegram) return { nome: "WhatsApp", key: "whatsapp", keys, color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/30", enviado };
    if (hasWhats && hasTelegram) return { nome: "WhatsApp + Telegram", key: "whatsapp", keys, color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/30", enviado };
    return { nome: raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "—", key: "", keys, color: "text-muted-foreground", bg: "bg-muted/30", border: "border-border/60", enviado };
  };

  // Mapeia marketplace → logo local e nome de exibição
  const marketplaceMeta = (raw: string) => {
    const key = String(raw || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");
    const entries: Array<{ match: RegExp; nome: string; logo?: string; domain?: string }> = [
      { match: /amazon/,                       nome: "Amazon",        logo: mpAmazon },
      { match: /(mercadoliv|mercadolib|meli)/, nome: "Mercado Livre", logo: mpMercadoLivre },
      { match: /shopee/,                       nome: "Shopee",        logo: mpShopee },
      { match: /(aliexpress|ali)/,             nome: "AliExpress",    logo: mpAliexpress },
      { match: /(magalu|magazineluiza|magaz)/, nome: "Magalu",        domain: "magazineluiza.com.br" },
      { match: /americanas/,                   nome: "Americanas",    domain: "americanas.com.br" },
      { match: /temu/,                         nome: "Temu",          domain: "temu.com" },
      { match: /kabum/,                        nome: "KaBuM",         domain: "kabum.com.br" },
      { match: /awin/,                         nome: "Awin",          domain: "awin.com" },
      { match: /(submarino)/,                  nome: "Submarino",     domain: "submarino.com.br" },
      { match: /(casasbahia)/,                 nome: "Casas Bahia",   domain: "casasbahia.com.br" },
    ];
    const m = entries.find((e) => e.match.test(key));
    if (!m) return { nome: raw || "—", logo: "" };
    const logo = m.logo
      ? m.logo
      : m.domain
        ? `https://www.google.com/s2/favicons?domain=${m.domain}&sz=64`
        : "";
    return { nome: m.nome, logo };
  };

  const channelLogo = (key: string) => {
    if (key === "whatsapp") return chWhatsapp;
    if (key === "telegram") return chTelegram;
    return "";
  };

  const renderItem = (item: any, index: number) => {
    const id = item._id || item.id || index;
    const titulo = item.titulo || item.nome || "(sem título)";
    const imagem = item.imagem || "";
    const marketplace = item.marketplace || item.loja || "—";
    const preco = item.precoAtual || item.preco || "";
    const categoria = normalizarCategoria(item.categoria);
    const status = item.status || "pendente";
    const erro = item.erro || "";
    const dataEntrada = item.dataEntradaFila ?? item.criadoEm ?? item.createdAt ?? item.created_at ?? item.addedAt ?? null;
    const dataEnvioVal = item.dataEnvio ?? item.enviadoEm ?? null;
    const dtEntrada = formatDateTime(dataEntrada);
    const dtEnvio = formatDateTime(dataEnvioVal);
    const envio = tipoEnvioMeta(item);

    const originalIndex = items.indexOf(item);

    return (
      <div
        key={`${id}-${originalIndex}`}
        className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_110px_150px_110px] items-center gap-3 px-4 py-2.5 text-xs border-b border-border/40 hover:bg-primary/[0.04] transition-colors"
      >
        {/* OFERTA */}
        <div className="flex items-center gap-3 min-w-0">
          {imagem ? (
            <img
              src={imagem}
              alt={titulo}
              className="h-12 w-12 rounded-lg object-cover ring-1 ring-border/60 shrink-0"
              onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
            />
          ) : (
            <div className="h-12 w-12 rounded-lg bg-muted flex items-center justify-center text-[10px] text-muted-foreground shrink-0">—</div>
          )}
          <div className="min-w-0 flex flex-col gap-0.5">
            <p className="text-[12.5px] font-medium leading-tight line-clamp-2 text-foreground">
              {titulo}
            </p>
            <span className="font-semibold text-primary tabular-nums text-[13px] drop-shadow-[0_0_6px_rgba(59,130,246,0.35)]">
              {formatarPrecoSeguro(preco) || "—"}
            </span>
            {(() => {
              const catNorm = String(categoria || "").toLowerCase().replace(/[\s_-]/g, "");
              const mpNorm = String(marketplace || "").toLowerCase().replace(/[\s_-]/g, "");
              if (!categoria || catNorm === mpNorm) return null;
              return (
                <span className="inline-flex w-fit items-center rounded-md border border-border/50 bg-muted/30 px-1.5 py-[1px] text-[9.5px] font-medium text-muted-foreground">
                  {categoria}
                </span>
              );
            })()}
            {erro && <p className="text-[10px] text-destructive truncate">{erro}</p>}
          </div>
        </div>

        {/* ORIGEM (marketplace + canal mesma linha) */}
        {(() => {
          const mp = marketplaceMeta(marketplace);
          const channelKeys = envio.enviado ? (envio.keys && envio.keys.length ? envio.keys : (envio.key ? [envio.key] : [])) : [];
          const isManual = item.origem === "manual" || item.manual === true;
          return (
            <div className="flex items-center gap-1.5 min-w-0 flex-nowrap whitespace-nowrap">
              {mp.logo ? (
                <img src={mp.logo} alt={mp.nome} title={mp.nome} className="h-[22px] w-[22px] object-contain shrink-0" onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} />
              ) : (
                <span title={mp.nome} className="inline-flex items-center justify-center rounded-md border border-border/60 bg-muted/30 h-[22px] w-[22px] shrink-0">
                  <Store className="h-3 w-3 text-muted-foreground" />
                </span>
              )}
              <span className="text-[10px] text-foreground/80 truncate">{mp.nome}</span>
              {isManual && (
                <span
                  title="Adicionado manualmente"
                  className="inline-flex items-center shrink-0"
                >
                  <img src={manivelaAsset.url} alt="Manual" className="h-4 w-4 object-contain" />
                </span>
              )}
              <span className="text-muted-foreground/40 text-[10px] shrink-0">|</span>
              {channelKeys.length > 0 ? (
                <span className="inline-flex items-center gap-1 shrink-0">
                  {channelKeys.map((k) => {
                    const logo = channelLogo(k);
                    const nome = k === "whatsapp" ? "WhatsApp" : k === "telegram" ? "Telegram" : k;
                    return logo ? (
                      <img key={k} src={logo} alt={nome} title={nome} className="h-[22px] w-[22px] object-contain shrink-0" />
                    ) : (
                      <span key={k} title={nome} className={`inline-flex items-center justify-center h-[22px] w-[22px] shrink-0 ${k === "whatsapp" ? "text-green-400" : "text-sky-400"}`}>
                        {k === "whatsapp" ? <MessageCircle className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                      </span>
                    );
                  })}
                </span>
              ) : (
                <span className="text-muted-foreground/60 text-[11px] shrink-0">—</span>
              )}
            </div>
          );
        })()}

        {/* STATUS */}
        <span className="inline-flex items-center">{statusBadge(status)}</span>

        {/* DATA / HORA */}
        <div className="flex flex-col gap-0.5 leading-tight tabular-nums text-[10.5px]">
          <span className="inline-flex items-center gap-1 text-foreground/85" title="Entrada na fila">
            <span aria-hidden>📥</span>
            <span>{dtEntrada.data !== "—" ? `${dtEntrada.data} ${dtEntrada.hora}` : "—"}</span>
          </span>
          {dtEnvio.data !== "—" ? (
            <span className="inline-flex items-center gap-1 text-emerald-400/90" title="Enviado em">
              <span aria-hidden>📤</span>
              <span>{`${dtEnvio.data} ${dtEnvio.hora}`}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-amber-400/80" title="Aguardando envio">
              <span aria-hidden>⏳</span>
              <span>aguardando envio</span>
            </span>
          )}
        </div>

        {/* AÇÃO */}
        <div className="flex items-center justify-end gap-0.5">
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setDetalhe(item)}
            title="Ver detalhes"
            className="h-7 w-7 text-muted-foreground hover:text-primary hover:bg-primary/10 hover:shadow-[0_0_10px_rgba(59,130,246,0.35)]"
          >
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {status !== "enviado" && (
            <Button
              size="icon"
              variant="ghost"
              onClick={() => handleEnviar(item, originalIndex)}
              disabled={sendingId === id || status !== "pendente"}
              title={!sessaoOk ? "WhatsApp pode estar desconectado — tentar enviar mesmo assim" : "Enviar agora"}
              className="h-7 w-7 text-primary hover:bg-primary/10 hover:shadow-[0_0_10px_rgba(59,130,246,0.35)]"
            >
              {sendingId === id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-destructive/80 hover:text-destructive hover:bg-destructive/10"
            onClick={() => handleRemover(item)}
            title="Remover da fila"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    );
  };

  // ============= MOBILE CARD ============= 
  const renderItemMobile = (item: any, index: number) => {
    const id = item._id || item.id || index;
    const titulo = item.titulo || item.nome || "(sem título)";
    const imagem = item.imagem || "";
    const marketplace = item.marketplace || item.loja || "—";
    const preco = item.precoAtual || item.preco || "";
    const cupom = item.cupom || "";
    const status = item.status || "pendente";
    const erro = item.erro || "";
    const dataEntrada = item.dataEntradaFila ?? item.criadoEm ?? item.createdAt ?? item.created_at ?? item.addedAt ?? null;
    const dataEnvioVal = item.dataEnvio ?? item.enviadoEm ?? null;
    const dtEntrada = formatDateTime(dataEntrada);
    const dtEnvio = formatDateTime(dataEnvioVal);
    const mp = marketplaceMeta(marketplace);
    const originalIndex = items.indexOf(item);
    const enviandoAgora = sendingId === id;
    const isOpen = expandedMobile === id;

    return (
      <div
        key={`m-${id}-${originalIndex}`}
        className={`relative rounded-xl border bg-card/60 backdrop-blur p-2 flex flex-col gap-1.5 transition-all ${
          enviandoAgora
            ? "border-primary/60 shadow-[0_0_22px_rgba(59,130,246,0.35)] animate-pulse"
            : "border-border/60 hover:border-primary/40"
        }`}
      >
        {/* Header (sempre visível) — tap para expandir */}
        <button
          type="button"
          onClick={() => setExpandedMobile(isOpen ? null : id)}
          className="flex items-start gap-2 text-left w-full"
        >
          {imagem ? (
            <img
              src={imagem}
              alt={titulo}
              className="h-12 w-12 rounded-lg object-cover ring-1 ring-border/60 shrink-0"
              onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
            />
          ) : (
            <div className="h-12 w-12 rounded-lg bg-muted shrink-0" />
          )}
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[12px] font-medium leading-tight line-clamp-2 text-foreground flex-1">
                {titulo}
              </p>
              {statusBadge(status)}
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              {mp.logo ? (
                <img src={mp.logo} alt={mp.nome} className="h-3.5 w-3.5 object-contain shrink-0" />
              ) : (
                <Store className="h-3 w-3 text-muted-foreground" />
              )}
              <span className="text-[11px] text-muted-foreground truncate">{mp.nome}</span>
              <span className="ml-auto text-[13px] font-bold text-primary tabular-nums">
                {formatarPrecoSeguro(preco) || "—"}
              </span>
            </div>
          </div>
        </button>

        {isOpen && (
          <>
            {/* Cupom + horário */}
            <div className="flex items-center justify-between gap-2 text-[11px]">
              {cupom ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-amber-400 font-mono font-semibold">
                  🎟 {cupom}
                </span>
              ) : (
                <span className="text-muted-foreground/60">sem cupom</span>
              )}
              <span className="text-muted-foreground tabular-nums">
                {dtEnvio.data !== "—"
                  ? `📤 ${dtEnvio.data} ${dtEnvio.hora}`
                  : dtEntrada.data !== "—"
                    ? `📥 ${dtEntrada.data} ${dtEntrada.hora}`
                    : "—"}
              </span>
            </div>

            {erro && (
              <p className="text-[11px] text-destructive bg-destructive/10 rounded-md px-2 py-1">
                {erro}
              </p>
            )}

            {/* Ações */}
            <div className="grid grid-cols-3 gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setDetalhe(item)}
                className="h-9 text-xs"
              >
                <Eye className="h-4 w-4 mr-1" /> Ver
              </Button>
              {status !== "enviado" ? (
                <Button
                  size="sm"
                  onClick={() => handleEnviar(item, originalIndex)}
                  disabled={enviandoAgora || status !== "pendente"}
                  className="h-9 text-xs bg-primary hover:bg-primary/90"
                >
                  {enviandoAgora ? (
                    <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4 mr-1" />
                  )}
                  Enviar
                </Button>
              ) : (
                <Button size="sm" disabled variant="outline" className="h-9 text-xs">
                  <CheckCircle2 className="h-4 w-4 mr-1 text-green-500" /> Enviado
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                className="h-9 text-xs text-destructive border-destructive/40 hover:bg-destructive/10"
                onClick={() => handleRemover(item)}
              >
                <Trash2 className="h-4 w-4 mr-1" /> Remover
              </Button>
            </div>
          </>
        )}
      </div>
    );
  };

  const totalItens = filaTotals.total ?? items.length;
  const totalPendentes = filaTotals.pendentes ?? pendentes.length;
  const totalEnviados = filaTotals.enviados ?? enviados.length;

  return (
    <div className="relative min-h-full animate-fade-in">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-glow" />

      {/* ============= STICKY HEADER (glass) ============= */}
      <div className="sticky top-0 z-30 border-b border-border/60 bg-background/70 backdrop-blur-md supports-[backdrop-filter]:bg-background/55">
        <div className="mx-auto max-w-6xl px-2 md:px-6 py-1.5 md:py-3 space-y-1.5 md:space-y-3">
          {/* Linha 1: título + relógio */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              <h1 className="text-lg font-semibold tracking-tight">Fila de Envio</h1>
              <span className="text-base">🚀</span>
            </div>
            <div className="flex items-center gap-2">
              <span suppressHydrationWarning className="rounded-md border border-border/60 bg-muted/30 px-2.5 py-1 font-mono text-[13px] tabular-nums tracking-wider text-foreground/90 shadow-sm">
                {formatClock(now)}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  filaAtiva
                    ? "bg-green-500/15 text-green-500 border border-green-500/30"
                    : "bg-red-500/15 text-red-500 border border-red-500/30"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${filaAtiva ? "bg-green-500 animate-pulse" : "bg-red-500"}`} />
                {filaAtiva ? "Sistema ativo" : "Sistema parado"}
              </span>
            </div>
          </div>

          {/* Linha 2a: resumo de conexões WhatsApp (múltiplas sessões) */}
          {sessoesList.length > 0 && (
            <div className="card-modern px-3 py-2 hidden md:block">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Conexões WhatsApp
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {sessoesList.length}{" "}
                  {sessoesList.length === 1 ? "conexão" : "conexões"} ·{" "}
                  {sessoesList.reduce((acc, s) => acc + s.destinos, 0)}{" "}
                  {sessoesList.reduce((acc, s) => acc + s.destinos, 0) === 1
                    ? "destino selecionado"
                    : "destinos selecionados no total"}
                </span>
              </div>
              <ul className="grid gap-1 sm:grid-cols-2 xl:grid-cols-3">
                {sessoesList.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-border/50 bg-muted/20 px-2 py-1"
                  >
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          s.conectado ? "bg-green-500" : "bg-red-500"
                        }`}
                      />
                      <span className="truncate text-[11px] font-medium text-foreground">
                        {s.nome}
                      </span>
                      <span className="truncate font-mono text-[9px] text-muted-foreground">
                        {s.id}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 text-[10px] text-muted-foreground">
                      <span>{s.grupos} grupos</span>
                      <span>·</span>
                      <span
                        className={
                          s.destinos > 0
                            ? "font-semibold text-primary"
                            : "text-muted-foreground"
                        }
                      >
                        {s.destinos}{" "}
                        {s.destinos === 1 ? "destino" : "destinos"}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Linha 2: status + cards */}
          {/* Mobile: stats compactos em 1 linha (Pendentes/Enviadas/Total) + WhatsApp/Próximo abaixo */}
          <div className="md:hidden grid grid-cols-3 gap-1.5">
            <div className="card-modern px-2 py-1 flex flex-col justify-center">
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-medium leading-none">Pendentes</span>
              <span className="text-sm font-bold text-primary tabular-nums leading-tight">{totalPendentes}</span>
            </div>
            <div className="card-modern px-2 py-1 flex flex-col justify-center">
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-medium leading-none">Enviadas</span>
              <span className="text-sm font-bold text-green-500 tabular-nums leading-tight">{totalEnviados}</span>
            </div>
            <div className="card-modern px-2 py-1 flex flex-col justify-center">
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-medium leading-none">Total</span>
              <span className="text-sm font-bold tabular-nums leading-tight">{totalItens}</span>
            </div>
            <div className="card-modern px-2 py-1 flex flex-col justify-center col-span-2">
              {sessaoConectada === false && sessoesList.length === 0 ? (
                <>
                  <span className="text-[10px] font-semibold text-red-500 flex items-center gap-1 leading-tight">
                    <AlertTriangle className="h-3 w-3" /> WhatsApp desconectado
                  </span>
                  <button onClick={handleReconectar} disabled={reconectando} className="text-[10px] text-primary hover:underline self-start">
                    {reconectando ? "Reconectando..." : "Reconectar"}
                  </button>
                </>
              ) : sessoesList.length > 0 ? (
                <>
                  <span className="text-[10px] font-semibold text-foreground leading-tight">
                    {sessoesList.filter((s) => s.conectado).length}/{sessoesList.length} conectada(s) · {sessoesList.reduce((a, s) => a + s.destinos, 0)} destinos
                  </span>
                  <span className="text-[9px] text-muted-foreground leading-tight">
                    {sessoesList.reduce((a, s) => a + s.grupos, 0)} grupos no total
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[10px] font-semibold text-green-500 flex items-center gap-1 leading-tight">
                    <CheckCircle2 className="h-3 w-3" /> WhatsApp conectado
                  </span>
                  <span className="text-[9px] text-muted-foreground leading-tight">{gruposCount} grupos</span>
                </>
              )}
            </div>
            <div className="card-modern px-2 py-1 flex flex-col justify-center">
              <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-medium leading-none">Próximo</span>
              <span className="text-[11px] font-semibold text-foreground tabular-nums leading-tight truncate">{proximoEnvioTexto}</span>
            </div>
          </div>

          {/* Desktop: layout original preservado */}
          <div className="hidden md:grid grid-cols-2 md:grid-cols-5 gap-2">
            {/* WhatsApp / grupos (resumo único — fallback se não houver lista) */}
            <div className="card-modern px-3 py-2 flex flex-col gap-0.5 min-h-[68px] justify-center">
              {sessaoConectada === false && sessoesList.length === 0 ? (
                <>
                  <span className="text-[11px] font-semibold text-red-500 flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" /> WhatsApp desconectado
                  </span>
                  <button
                    onClick={handleReconectar}
                    disabled={reconectando}
                    className="text-[10px] text-primary hover:underline self-start"
                  >
                    {reconectando ? "Reconectando..." : "Reconectar"}
                  </button>
                </>
              ) : sessoesList.length > 0 ? (
                <>
                  <span className="text-[11px] font-semibold text-foreground">
                    {sessoesList.filter((s) => s.conectado).length}/
                    {sessoesList.length} conectada(s)
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {sessoesList.reduce((a, s) => a + s.grupos, 0)} grupos no total
                  </span>
                  <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <span className="h-1 w-1 rounded-full bg-green-500" />
                    {sessoesList.reduce((a, s) => a + s.destinos, 0)} destinos ativos
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[11px] font-semibold text-green-500 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> WhatsApp conectado
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {gruposCount}{" "}
                    {gruposCount === 1 ? "grupo encontrado" : "grupos encontrados"}
                  </span>
                </>
              )}
            </div>

            {/* Pendentes */}
            <div className="card-modern px-3 py-2 flex flex-col justify-center min-h-[68px]">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Pendentes</span>
              <span className="text-xl font-bold text-primary tabular-nums leading-tight">{totalPendentes}</span>
            </div>

            {/* Enviadas */}
            <div className="card-modern px-3 py-2 flex flex-col justify-center min-h-[68px]">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Enviadas</span>
              <span className="text-xl font-bold text-green-500 tabular-nums leading-tight">{totalEnviados}</span>
            </div>

            {/* Total */}
            <div className="card-modern px-3 py-2 flex flex-col justify-center min-h-[68px]">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Total</span>
              <span className="text-xl font-bold tabular-nums leading-tight">{totalItens}</span>
            </div>

            {/* Próximo envio */}
            <div className="card-modern px-3 py-2 flex flex-col justify-center gap-1.5 min-h-[68px] relative overflow-hidden">
              <div className="pointer-events-none absolute -right-4 -top-4 h-16 w-16 rounded-full bg-primary/10 blur-2xl" />
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">Próximo envio</span>
              <span className="text-sm font-semibold text-foreground tabular-nums leading-tight">{proximoEnvioTexto}</span>
              <span className="text-[10px] text-muted-foreground">Controlado por destino</span>
            </div>
          </div>

          {/* Linha 3: controle automação compacto */}
          <div className="flex flex-wrap items-center gap-1.5 md:gap-2 rounded-lg border border-border/60 bg-muted/20 px-2 py-1 md:px-3 md:py-2">
            <div className="flex items-center gap-1.5">
              <Power className="h-3.5 w-3.5 text-primary" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Controle</span>
            </div>

            {/* Switch Fila ativa (mesmo componente usado no Telegram) */}
            <div className="flex items-center gap-2 rounded-md border border-border/60 bg-background/40 px-2 py-1">
              <Label htmlFor="fila-ativa-switch" className="cursor-pointer text-[11px] font-medium text-foreground">
                Fila ativa
              </Label>
              {togglingFila ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
              ) : (
                <Switch
                  id="fila-ativa-switch"
                  checked={filaAtiva}
                  onCheckedChange={() => handleToggleFila()}
                  disabled={togglingFila}
                />
              )}
            </div>

            <div className="ml-auto flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={handleLimparFila}
                disabled={clearing !== null || pendentes.length === 0}
                className="h-7 px-2 text-[11px] rounded-md text-destructive hover:text-destructive border-destructive/40 hover:bg-destructive/10"
                title="Remove apenas as ofertas pendentes"
              >
                {clearing === "fila" ? (
                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                ) : (
                  <Trash2 className="mr-1 h-3 w-3" />
                )}
                Limpar fila
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleLimparEnviados}
                disabled={clearing !== null || enviados.length === 0}
                className="h-7 px-2 text-[11px] rounded-md"
                title="Remove o histórico de enviados"
              >
                {clearing === "enviados" ? (
                  <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                ) : (
                  <Trash2 className="mr-1 h-3 w-3" />
                )}
                Limpar enviados
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* ============= LISTA ============= */}
      <div className="relative mx-auto max-w-6xl px-2 md:px-6 py-2 md:py-4">
        {/* Filtros rápidos */}
        <div className="mb-2 md:mb-3 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 md:h-4 md:w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por título, marketplace ou cupom..."
              className="h-8 md:h-10 pl-8 text-xs md:text-sm"
            />
          </div>
          <Select value={marketplaceFiltro} onValueChange={setMarketplaceFiltro}>
            <SelectTrigger className="h-8 md:h-10 sm:w-56 text-xs md:text-sm">
              <Filter className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
              <SelectValue placeholder="Marketplace" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos marketplaces</SelectItem>
              {marketplacesDisponiveis.map(([id, label]) => (
                <SelectItem key={id} value={id}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {(busca || marketplaceFiltro !== "all") && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setBusca(""); setMarketplaceFiltro("all"); }}
              className="h-8 md:h-10 text-xs"
            >
              Limpar filtros
            </Button>
          )}
        </div>

        {/* Tabs */}
        <div className="flex items-center justify-between gap-2 border-b border-border/60 mb-3 flex-wrap">
          <div className="flex items-center gap-1 overflow-x-auto">
            {([
              { key: "pendentes", label: "Pendentes", count: pendentesFiltrados.length, color: "text-yellow-500", icon: <Clock className="h-3.5 w-3.5" /> },
              { key: "enviados", label: "Enviados", count: enviadosFiltrados.length, color: "text-green-500", icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
              ...(erros.length > 0 ? [{ key: "erros", label: "Erros", count: errosFiltrados.length, color: "text-red-500", icon: <XCircle className="h-3.5 w-3.5" /> }] : []),
            ] as const).map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as any)}
                className={`px-3 py-2 text-xs font-medium flex items-center gap-1.5 border-b-2 transition-colors -mb-px whitespace-nowrap ${
                  activeTab === tab.key
                    ? `${tab.color} border-current`
                    : "text-muted-foreground border-transparent hover:text-foreground"
                }`}
              >
                {tab.icon}
                {tab.label}
                <span className="ml-1 rounded-full bg-muted/60 px-1.5 py-0.5 text-[10px] tabular-nums">
                  {tab.count}
                </span>
                {tab.key === "erros" && (
                  <span
                    className="ml-1 inline-flex items-center justify-center rounded-full p-1 hover:bg-red-500/10 transition-colors"
                    title="Apagar todos os erros"
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmClearErrosOpen(true);
                    }}
                  >
                    <Trash2 className="h-3 w-3 text-red-500" />
                  </span>
                )}
              </button>
            ))}
          </div>
          {sendingId && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 text-primary border border-primary/30 px-2 py-0.5 text-[11px] font-semibold animate-pulse">
              <Zap className="h-3 w-3" /> Enviando agora
            </span>
          )}
        </div>

        {loading ? (
          <div className="card-modern p-8 text-center">
            <Loader2 className="mx-auto h-7 w-7 text-muted-foreground animate-spin" />
            <p className="mt-3 text-xs text-muted-foreground">Carregando fila...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="card-modern p-8 text-center">
            <Clock className="mx-auto h-7 w-7 text-muted-foreground" />
            <p className="mt-3 text-xs text-muted-foreground">Nenhuma oferta na fila.</p>
          </div>
        ) : (
          <>
            {/* MOBILE: cards empilhados */}
            <div className="md:hidden space-y-2.5">
              {(() => {
                const lista =
                  activeTab === "pendentes" ? pendentesFiltrados :
                  activeTab === "enviados" ? enviadosFiltrados :
                  errosFiltrados;
                if (lista.length === 0) {
                  return (
                    <div className="card-modern p-6 text-center text-xs text-muted-foreground">
                      Nenhuma oferta nesta visualização.
                    </div>
                  );
                }
                return lista.map((item, i) => renderItemMobile(item, i));
              })()}
            </div>

            {/* DESKTOP: tabela */}
            <div className="hidden md:block card-modern overflow-hidden">
              {/* Cabeçalho da tabela */}
              <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_110px_150px_110px] items-center gap-3 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60 bg-muted/30 sticky top-0 z-10 backdrop-blur">
                <span>Oferta</span>
                <span>Origem</span>
                <span>Status</span>
                <span>Data / Hora</span>
                <span className="text-right">Ação</span>
              </div>

              <div
                className="fila-scroll overflow-y-auto scroll-smooth"
                style={{ maxHeight: "calc(100vh - 320px)" }}
              >
                {activeTab === "pendentes" && (
                  pendentesFiltrados.length > 0 ? (
                    <div>{pendentesFiltrados.map((item, i) => renderItem(item, i))}</div>
                  ) : (
                    <div className="p-6 text-center text-xs text-muted-foreground">
                      Nenhuma oferta pendente.
                    </div>
                  )
                )}

                {activeTab === "enviados" && (
                  enviadosFiltrados.length > 0 ? (
                    <div>{enviadosFiltrados.map((item, i) => renderItem(item, i))}</div>
                  ) : (
                    <div className="p-6 text-center text-xs text-muted-foreground">
                      Nenhum envio registrado ainda.
                    </div>
                  )
                )}

                {activeTab === "erros" && (
                  errosFiltrados.length > 0 ? (
                    <div>{errosFiltrados.map((item, i) => renderItem(item, i))}</div>
                  ) : (
                    <div className="p-6 text-center text-xs text-muted-foreground">
                      Sem erros nesta visualização.
                    </div>
                  )
                )}
              </div>
            </div>
          </>
        )}
      </div>


      {/* ============= MODAL DETALHES ============= */}
      <Dialog open={!!detalhe} onOpenChange={(o) => !o && setDetalhe(null)}>
        <DialogContent className="max-w-2xl w-[calc(100vw-1rem)] sm:w-full max-h-[92vh] overflow-y-auto bg-background/95 backdrop-blur border-border/60 shadow-[0_0_40px_rgba(59,130,246,0.15)]">
          {detalhe && (() => {
            const titulo = detalhe.titulo || detalhe.nome || "(sem título)";
            const imagem = detalhe.imagem || "";
            const marketplace = detalhe.marketplace || detalhe.loja || "—";
            const preco = detalhe.precoAtual || detalhe.preco || "";
            const precoAntigo = detalhe.precoAntigo || "";
            const categoria = normalizarCategoria(detalhe.categoria);
            const cupom = detalhe.cupom || "";
            const avisoCupom = detalhe.avisoCupom || "";
            const status = detalhe.status || "pendente";
            const statusDetalhe = detalhe.statusDetalhe || detalhe.detalhe || "";
            const link = detalhe.linkAfiliado || detalhe.link || "";
            const dataEntrada = detalhe.dataEntradaFila ?? detalhe.criadoEm ?? null;
            const dataEnvio = detalhe.dataEnvio ?? detalhe.enviadoEm ?? null;
            const destinos: any[] = Array.isArray(detalhe.destinosEnviados)
              ? detalhe.destinosEnviados
              : Array.isArray(detalhe.destinos)
              ? detalhe.destinos
              : [];
            const logs: any[] = Array.isArray(detalhe.logs) ? detalhe.logs : [];
            const fmtFull = (ts: any) => {
              const v = toTimestamp(ts);
              if (!v) return "—";
              const d = new Date(v);
              const pad = (n: number) => n.toString().padStart(2, "0");
              return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
            };

            return (
              <>
                <DialogHeader>
                  <DialogTitle className="text-base">Detalhes da Oferta</DialogTitle>
                </DialogHeader>

                {/* TOPO */}
                <div className="flex gap-4">
                  {imagem ? (
                    <img src={imagem} alt={titulo} className="h-32 w-32 rounded-lg object-cover ring-1 ring-border/60 shrink-0" />
                  ) : (
                    <div className="h-32 w-32 rounded-lg bg-muted shrink-0" />
                  )}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      {(() => {
                        const mp = marketplaceMeta(marketplace);
                        return (
                          <>
                            {mp.logo ? (
                              <img src={mp.logo} alt={mp.nome} className="h-[22px] w-[22px] object-contain" onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} />
                            ) : (
                              <Store className="h-3.5 w-3.5" />
                            )}
                            <span className="text-[11px]">{mp.nome}</span>
                          </>
                        );
                      })()}
                    </div>
                    <p className="text-sm font-medium leading-snug line-clamp-3">{titulo}</p>
                    <div className="flex items-baseline gap-2">
                      <span className="text-xl font-bold text-primary tabular-nums drop-shadow-[0_0_8px_rgba(59,130,246,0.4)]">
                        {formatarPrecoSeguro(preco) || "—"}
                      </span>
                      {precoAntigo && (
                        <span className="text-xs text-muted-foreground line-through">
                          {formatarPrecoSeguro(precoAntigo)}
                        </span>
                      )}
                    </div>
                    {categoria && (
                      <span className="inline-flex items-center rounded-md border border-border/50 bg-muted/30 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {categoria}
                      </span>
                    )}
                  </div>
                </div>

                {/* INFORMAÇÕES */}
                <div className="grid grid-cols-2 gap-3 text-xs border-t border-border/40 pt-3">
                  <div><span className="text-muted-foreground">Cupom</span><div className="font-medium text-foreground">{cupom || "—"}</div></div>
                  <div><span className="text-muted-foreground">Aviso do Cupom</span><div className="font-medium text-foreground">{avisoCupom || "—"}</div></div>
                  <div><span className="text-muted-foreground">Status</span><div>{statusBadge(status)}</div></div>
                  <div><span className="text-muted-foreground">Status Detalhe</span><div className="font-medium text-foreground">{statusDetalhe || "—"}</div></div>
                  <div><span className="text-muted-foreground">Data de Entrada</span><div className="font-medium tabular-nums">{fmtFull(dataEntrada)}</div></div>
                  <div><span className="text-muted-foreground">Data de Envio</span><div className="font-medium tabular-nums">{fmtFull(dataEnvio)}</div></div>
                </div>

                {/* DESTINOS */}
                {destinos.length > 0 && (
                  <div className="border-t border-border/40 pt-3 space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Destinos Enviados</h4>
                    <ul className="space-y-1.5">
                      {destinos.map((d, i) => {
                        const tipo = String(d?.tipo || d?.canal || "").toLowerCase();
                        const isTg = tipo.includes("telegram");
                        const nome = d?.nome || d?.grupo || d?.destino || String(d);
                        const dataD = d?.dataEnvio ?? d?.data ?? detalhe.dataEnvio ?? detalhe.enviadoEm ?? null;
                        return (
                          <li key={i} className="flex items-center justify-between gap-2 rounded-md border border-border/50 bg-muted/20 px-2.5 py-1.5 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              {isTg ? <Send className="h-3.5 w-3.5 text-sky-400" /> : <MessageCircle className="h-3.5 w-3.5 text-green-400" />}
                              <span className={`font-medium ${isTg ? "text-sky-400" : "text-green-400"}`}>{isTg ? "Telegram" : "WhatsApp"}</span>
                              <span className="truncate text-foreground/80">{nome}</span>
                            </div>
                            <span className="text-[10.5px] text-muted-foreground tabular-nums shrink-0">{fmtFull(dataD)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {/* LOGS */}
                {logs.length > 0 && (
                  <div className="border-t border-border/40 pt-3 space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Logs de Envio</h4>
                    <div className="max-h-40 overflow-y-auto space-y-1 rounded-md border border-border/40 bg-muted/10 p-2">
                      {logs.map((l, i) => {
                        const msg = typeof l === "string" ? l : (l?.mensagem || l?.message || JSON.stringify(l));
                        const ok = /sucesso|enviad/i.test(msg);
                        const err = /erro|fail/i.test(msg);
                        const ts = typeof l === "object" ? (l?.timestamp || l?.data) : null;
                        return (
                          <div key={i} className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="flex items-center gap-1.5 min-w-0">
                              {ok ? <CheckCircle2 className="h-3 w-3 text-green-500 shrink-0" /> : err ? <XCircle className="h-3 w-3 text-red-500 shrink-0" /> : <Clock className="h-3 w-3 text-muted-foreground shrink-0" />}
                              <span className="truncate">{msg}</span>
                            </span>
                            {ts && <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">{fmtFull(ts)}</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* LINK */}
                {link && (
                  <div className="border-t border-border/40 pt-3 space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Link da Oferta</h4>
                    <div className="flex items-center gap-2">
                      <Input value={link} readOnly className="h-8 text-xs flex-1" />
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8"
                        onClick={() => {
                          navigator.clipboard?.writeText(link);
                          toast.success("Link copiado");
                        }}
                      >
                        <Copy className="h-3.5 w-3.5 mr-1" /> Copiar
                      </Button>
                      <Button
                        size="sm"
                        className="h-8 bg-primary hover:bg-primary/90"
                        onClick={() => window.open(link, "_blank", "noopener")}
                      >
                        <ExternalLink className="h-3.5 w-3.5 mr-1" /> Abrir Oferta
                      </Button>
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Modal de confirmação — limpar erros */}
      <AlertDialog open={confirmClearErrosOpen} onOpenChange={setConfirmClearErrosOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar itens com erro</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja apagar todos os itens com status ERRO?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirmClearErrosOpen(false)}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleLimparErros}
              disabled={clearingErros}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {clearingErros ? (
                <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="mr-1 h-3.5 w-3.5" />
              )}
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
