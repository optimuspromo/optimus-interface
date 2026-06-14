import * as React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Lock,
  Wifi,
  Settings,
  Save,
  Trash2,
  ShoppingBag,
  Crown,
  Eye,
  EyeOff,
  ShieldCheck,
  Info,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import {
  MARKETPLACES_META,
  AMAZON_CAMPOS,
  REQUIRED_FIELDS,
  listarIntegracoes,
  salvarIntegracao,
  testarConexao,
  excluirIntegracao,
  revelarIntegracao,
  type AmazonModo,
  type IntegracaoEstado,
  type MarketplaceId,
  type MarketplaceMeta,
} from "@/lib/integracoes";
import {
  fetchPlanos,
  getUsuarioInfoSync,
  PLANO_LABEL,
} from "@/lib/usuario";
import { fetchMe } from "@/lib/me";
import mpMercadoLivre from "@/assets/marketplaces/mercadolivre.png";
import mpShopee from "@/assets/marketplaces/shopee.png";
import mpAmazon from "@/assets/marketplaces/amazon.png";
import mpAliexpress from "@/assets/marketplaces/aliexpress.png";

const LOGO_BY_ID: Record<string, string> = {
  shopee: mpShopee,
  amazon: mpAmazon,
  mercadolivre: mpMercadoLivre,
  aliexpress: mpAliexpress,
};

/** Brand tint para o quadrado do logo (estilo SaaS premium). */
const BRAND_BG: Record<MarketplaceId, string> = {
  shopee: "bg-orange-500/15 ring-orange-500/30",
  amazon: "bg-yellow-500/10 ring-yellow-500/30",
  mercadolivre: "bg-yellow-400/15 ring-yellow-400/30",
  aliexpress: "bg-red-500/15 ring-red-500/30",
  magalu: "bg-fuchsia-500/15 ring-fuchsia-500/30",
  awin: "bg-slate-400/15 ring-slate-400/30",
};

type EstadosMap = Partial<Record<MarketplaceId, IntegracaoEstado>>;

type StatusVisual =
  | "configurado"
  | "incompleto"
  | "erro"
  | "nao_configurado"
  | "bloqueado";

function normalizeEstado(raw: any): IntegracaoEstado {
  const configurado = raw.configurado === true || raw.status === "conectado";
  const campos = raw.campos || raw.credenciais || raw.credentials || {};
  const configurados: string[] = raw.configurados || [];
  if (configurado && configurados.length === 0 && campos && typeof campos === "object") {
    configurados.push(...Object.keys(campos));
  }
  return {
    marketplace: raw.marketplace,
    status: configurado ? "conectado" : raw.status || "nao_configurado",
    campos,
    configurados,
    modo: raw.modo,
    ultimoErro: raw.ultimoErro,
    atualizadoEm: raw.atualizadoEm,
  };
}

function tempoRelativo(value?: string | number): string | null {
  if (!value) return null;
  const t = typeof value === "string" ? Date.parse(value) : value;
  if (!t || isNaN(t)) return null;
  const diff = Math.max(0, Date.now() - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `Há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `Há ${h}h`;
  const d = Math.floor(h / 24);
  return `Há ${d}d`;
}

function useIsMobile() {
  const [m, setM] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(max-width: 768px)");
    const h = () => setM(q.matches);
    h();
    q.addEventListener("change", h);
    return () => q.removeEventListener("change", h);
  }, []);
  return m;
}

export function MarketplacesPanel() {
  const isMobile = useIsMobile();
  const usuario = useMemo(() => getUsuarioInfoSync(), []);
  const [estados, setEstados] = useState<EstadosMap>({});
  const [loading, setLoading] = useState(true);
  const [testando, setTestando] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Partial<Record<MarketplaceId, { ok: boolean; msg: string; at: number }>>
  >({});
  const [editando, setEditando] = useState<MarketplaceMeta | null>(null);
  const [excluindoId, setExcluindoId] = useState<MarketplaceId | null>(null);
  const [planosAdmin, setPlanosAdmin] = useState<Record<string, string[]> | null>(null);
  const [liberados, setLiberados] = useState<string[] | null>(null);

  const carregar = useCallback(async () => {
    const r = await listarIntegracoes();
    if (r.ok && r.data) {
      const ALL_IDS: MarketplaceId[] = [
        "shopee",
        "amazon",
        "mercadolivre",
        "aliexpress",
        "awin",
        "magalu",
      ];
      const source = r.data?.integracoes ?? r.data;
      const map: EstadosMap = {};
      if (Array.isArray(source)) {
        for (const i of source) if (i?.marketplace) map[i.marketplace as MarketplaceId] = normalizeEstado(i);
      } else if (typeof source === "object") {
        for (const k of ALL_IDS) if (source[k]) map[k] = normalizeEstado({ ...source[k], marketplace: k });
      }
      setEstados(map);
    }
    setLoading(false);
  }, []);

  // Marketplaces liberados via GET /me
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

  useEffect(() => {
    carregar();
    if (usuario.isAdminMaster) {
      fetchPlanos().then((r) => {
        if (r.ok && r.data && typeof r.data === "object") {
          const data: any = r.data?.planos ?? r.data;
          if (data && typeof data === "object") setPlanosAdmin(data);
        }
      });
    }
  }, [carregar, usuario.isAdminMaster]);

  const statusVisual = (mpId: MarketplaceId): StatusVisual => {
    if (!usuario.isAdminMaster) {
      if (liberados && !liberados.includes(mpId.toLowerCase())) return "bloqueado";
    }
    const e = estados[mpId];
    if (!e) return "nao_configurado";
    if (e.status === "erro") return "erro";
    if (e.status === "conectado") {
      // Só marcamos "incompleto" se o backend informou EXPLICITAMENTE quais
      // campos estão salvos (via `configurados` ou `campos`) e algum
      // obrigatório está faltando. Sem essa informação, confiamos no status
      // "conectado" devolvido pela API — credenciais sensíveis normalmente
      // não voltam do servidor.
      const temInfoCampos =
        (Array.isArray(e.configurados) && e.configurados.length > 0) ||
        (e.campos && Object.keys(e.campos).length > 0);
      if (temInfoCampos) {
        const presentes = new Set([
          ...(e.configurados || []),
          ...Object.keys(e.campos || {}),
        ]);
        // Amazon aceita dois modos: cookies+tag OU appId (API)
        if (mpId === "amazon") {
          const modoCookies =
            e.modo === "cookies" || (presentes.has("cookies") && presentes.has("tag"));
          const required = modoCookies ? ["cookies", "tag"] : ["appId"];
          const faltando = required.filter((k) => !presentes.has(k));
          if (faltando.length > 0) return "incompleto";
        } else {
          const required = REQUIRED_FIELDS[mpId] || [];
          const faltando = required.filter((k) => !presentes.has(k));
          if (faltando.length > 0) return "incompleto";
        }
      }
      return "configurado";
    }
    return "nao_configurado";
  };

  const handleTestar = async (id: MarketplaceId) => {
    const s = statusVisual(id);
    if (s === "nao_configurado") {
      setTestResults((p) => ({
        ...p,
        [id]: { ok: false, msg: "Preencha as credenciais antes de testar", at: Date.now() },
      }));
      return;
    }
    if (s === "incompleto") {
      setTestResults((p) => ({
        ...p,
        [id]: { ok: false, msg: "Faltam campos obrigatórios", at: Date.now() },
      }));
      return;
    }
    setTestando(id);
    setTestResults((p) => ({ ...p, [id]: undefined as any }));
    const r = await testarConexao(id);
    if (r.ok) {
      setTestResults((p) => ({
        ...p,
        [id]: { ok: true, msg: "Teste aprovado", at: Date.now() },
      }));
    } else {
      const msg =
        r.data?.erro || r.data?.error || r.data?.message || "Credenciais inválidas";
      setTestResults((p) => ({ ...p, [id]: { ok: false, msg, at: Date.now() } }));
    }
    setTestando(null);
    carregar();
  };

  const handleExcluirCard = async (id: MarketplaceId, nome: string) => {
    if (!confirm(`Desconectar ${nome}? As credenciais salvas serão removidas.`)) return;
    setExcluindoId(id);
    const r = await excluirIntegracao(id);
    setExcluindoId(null);
    if (r.ok || r.status === 404) {
      toast.success(`${nome} desconectado`);
      setTestResults((p) => ({ ...p, [id]: undefined as any }));
      carregar();
    } else {
      toast.error(r.data?.erro || `HTTP ${r.status}`);
    }
  };

  return (
    <Card className="overflow-hidden border-border/60 bg-gradient-to-b from-card to-card/60">
      {/* Header premium */}
      <div className="flex items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-primary/15 ring-1 ring-primary/30 flex items-center justify-center shadow-[0_0_20px_-6px_hsl(var(--primary)/0.5)]">
            <ShoppingBag className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold leading-tight">Marketplaces</h2>
            <p className="text-xs text-muted-foreground truncate">
              Status, credenciais e teste de conexão.
            </p>
          </div>
        </div>
        <Badge
          variant="outline"
          className={`shrink-0 text-xs gap-1 px-2.5 py-1 ${
            usuario.isAdminMaster
              ? "border-amber-500/40 text-amber-500 bg-amber-500/10"
              : "border-primary/40 text-primary bg-primary/10"
          }`}
        >
          {usuario.isAdminMaster && <Crown className="h-3 w-3" />}
          Plano {PLANO_LABEL[usuario.plano]}
        </Badge>
      </div>

      {loading ? (
        <div className="p-10 text-center">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
          {MARKETPLACES_META.map((meta) => {
            const s = statusVisual(meta.id);
            const bloqueado = s === "bloqueado";
            return (
              <MarketplaceTile
                key={meta.id}
                meta={meta}
                status={s}
                estado={estados[meta.id]}
                testando={testando === meta.id}
                excluindo={excluindoId === meta.id}
                testResult={testResults[meta.id]}
                onTestar={() => handleTestar(meta.id)}
                onExcluir={() => handleExcluirCard(meta.id, meta.nome)}
                onConfigurar={() => {
                  if (bloqueado) {
                    toast.info("Não disponível no seu plano atual");
                    return;
                  }
                  setEditando(meta);
                }}
              />
            );
          })}
        </div>
      )}

      {usuario.isAdminMaster && planosAdmin && (
        <div className="border-t border-border/60 px-5 py-2.5 text-[11px] text-muted-foreground flex items-center gap-1.5">
          <Crown className="h-3 w-3 text-amber-500" />
          Admin Master · {Object.keys(planosAdmin).length} planos carregados de /admin/planos
        </div>
      )}

      {/* Drawer (mobile) / Dialog (desktop) */}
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
                    estado={estados[editando.id]}
                    onClose={() => setEditando(null)}
                    onSaved={carregar}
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
                  estado={estados[editando.id]}
                  onClose={() => setEditando(null)}
                  onSaved={carregar}
                />
              </>
            )}
          </DialogContent>
        </Dialog>
      )}
    </Card>
  );
}

/* ------- Logo square ------- */

export function LogoSquare({
  meta,
  size = "md",
}: {
  meta: MarketplaceMeta;
  size?: "sm" | "md" | "lg";
}) {
  const logo = LOGO_BY_ID[meta.id];
  const dim =
    size === "sm" ? "h-9 w-9" : size === "lg" ? "h-14 w-14" : "h-12 w-12";
  const img =
    size === "sm" ? "h-6 w-6" : size === "lg" ? "h-10 w-10" : "h-8 w-8";
  return (
    <div
      className={`${dim} rounded-xl ring-1 flex items-center justify-center shrink-0 overflow-hidden ${
        BRAND_BG[meta.id] || "bg-muted ring-border"
      }`}
    >
      {logo ? (
        <img src={logo} alt={meta.nome} className={`${img} object-contain`} />
      ) : (
        <span className="text-base font-bold text-foreground/80">
          {meta.nome.charAt(0)}
        </span>
      )}
    </div>
  );
}

/* ------- Tile ------- */

function MarketplaceTile({
  meta,
  status,
  estado,
  testando,
  excluindo,
  testResult,
  onTestar,
  onExcluir,
  onConfigurar,
}: {
  meta: MarketplaceMeta;
  status: StatusVisual;
  estado?: IntegracaoEstado;
  testando: boolean;
  excluindo: boolean;
  testResult?: { ok: boolean; msg: string; at: number };
  onTestar: () => void;
  onExcluir: () => void;
  onConfigurar: () => void;
}) {
  const bloqueado = status === "bloqueado";
  const ativo = status === "configurado";
  const erro = status === "erro";
  const incompleto = status === "incompleto";
  const temAlgo = !!estado && status !== "nao_configurado" && !bloqueado;

  const ringTone = bloqueado
    ? "border-border/40 bg-muted/10 opacity-75"
    : erro
      ? "border-destructive/50 bg-destructive/[0.04] shadow-[0_0_24px_-12px_hsl(var(--destructive)/0.6)]"
      : ativo
        ? "border-emerald-500/40 bg-emerald-500/[0.04] shadow-[0_0_24px_-12px_rgb(16_185_129/0.6)]"
        : incompleto
          ? "border-amber-500/40 bg-amber-500/[0.04]"
          : "border-border/60 hover:border-primary/40 hover:shadow-[0_0_24px_-12px_hsl(var(--primary)/0.5)]";

  // Linha de subtítulo abaixo do status
  let subline: { icon: React.ReactNode; text: string; cls: string } | null = null;
  if (testResult) {
    subline = testResult.ok
      ? {
          icon: <CheckCircle2 className="h-3 w-3" />,
          text: `${testResult.msg}${tempoRelativo(testResult.at) ? ` • ${tempoRelativo(testResult.at)}` : ""}`,
          cls: "text-emerald-500",
        }
      : {
          icon: <XCircle className="h-3 w-3" />,
          text: testResult.msg,
          cls: "text-destructive",
        };
  } else if (incompleto) {
    subline = {
      icon: <AlertTriangle className="h-3 w-3" />,
      text: "Faltam campos obrigatórios",
      cls: "text-amber-500",
    };
  } else if (erro) {
    subline = {
      icon: <XCircle className="h-3 w-3" />,
      text: estado?.ultimoErro || "Credenciais inválidas",
      cls: "text-destructive",
    };
  } else if (ativo) {
    const t = tempoRelativo(estado?.atualizadoEm);
    subline = {
      icon: <CheckCircle2 className="h-3 w-3" />,
      text: t ? `Conectado • ${t}` : "Conectado",
      cls: "text-emerald-500",
    };
  } else if (!bloqueado) {
    subline = {
      icon: <Info className="h-3 w-3" />,
      text: "Nenhuma credencial salva",
      cls: "text-muted-foreground",
    };
  }

  return (
    <div
      className={`relative rounded-2xl border p-4 flex flex-col gap-3 transition-all ${ringTone}`}
    >
      {/* Selo de status no canto superior direito */}
      <div className="absolute top-3 right-3">
        <StatusBadge status={status} />
      </div>

      {/* Header com logo */}
      <div className="flex items-start gap-3 pr-9">
        <LogoSquare meta={meta} />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold leading-tight">{meta.nome}</h3>
          <StatusPill status={status} />
        </div>
      </div>

      {/* Subline (status local) */}
      {subline && (
        <div className={`flex items-center gap-1.5 text-[11px] ${subline.cls}`}>
          {subline.icon}
          <span className="truncate">{subline.text}</span>
        </div>
      )}

      {bloqueado && (
        <p className="text-[11px] text-muted-foreground leading-snug">
          Não incluído no seu plano atual.
        </p>
      )}

      {/* Ações */}
      <div className="flex gap-1.5 mt-auto">
        <Button
          size="sm"
          variant="outline"
          className="flex-1 h-8 text-xs gap-1.5"
          onClick={onConfigurar}
          disabled={bloqueado}
        >
          {bloqueado ? (
            <>
              <Lock className="h-3.5 w-3.5" /> Bloqueado
            </>
          ) : ativo || incompleto || erro ? (
            <>
              <Settings className="h-3.5 w-3.5" /> Editar
            </>
          ) : (
            <>
              <Settings className="h-3.5 w-3.5" /> Configurar
            </>
          )}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-8 text-xs gap-1.5 px-2.5"
          onClick={onTestar}
          disabled={bloqueado || testando}
          title="Testar conexão"
        >
          {testando ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <>
              <Wifi className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Testar</span>
            </>
          )}
        </Button>
        {temAlgo && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 w-8 p-0 text-destructive border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
            onClick={onExcluir}
            disabled={excluindo}
            title="Excluir integração"
          >
            {excluindo ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
          </Button>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: StatusVisual }) {
  if (status === "configurado")
    return (
      <span className="inline-flex items-center justify-center h-6 w-6 rounded-md bg-emerald-500/15 ring-1 ring-emerald-500/40">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
      </span>
    );
  if (status === "erro")
    return (
      <span className="inline-flex items-center justify-center h-6 w-6 rounded-md bg-destructive/15 ring-1 ring-destructive/40">
        <X className="h-3.5 w-3.5 text-destructive" />
      </span>
    );
  if (status === "incompleto")
    return (
      <span className="inline-flex items-center justify-center h-6 w-6 rounded-md bg-amber-500/15 ring-1 ring-amber-500/40">
        <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
      </span>
    );
  if (status === "bloqueado")
    return (
      <span className="inline-flex items-center justify-center h-6 w-6 rounded-md bg-muted ring-1 ring-border">
        <Lock className="h-3.5 w-3.5 text-muted-foreground" />
      </span>
    );
  return (
    <span className="inline-flex items-center justify-center h-6 w-6 rounded-md bg-muted/50 ring-1 ring-border">
      <XCircle className="h-3.5 w-3.5 text-muted-foreground" />
    </span>
  );
}

function StatusPill({ status }: { status: StatusVisual }) {
  const map: Record<StatusVisual, { text: string; cls: string; icon: React.ReactNode }> = {
    configurado: {
      text: "Configurado",
      cls: "bg-emerald-500/10 text-emerald-500 ring-emerald-500/30",
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    incompleto: {
      text: "Incompleto",
      cls: "bg-amber-500/10 text-amber-500 ring-amber-500/30",
      icon: <AlertTriangle className="h-3 w-3" />,
    },
    erro: {
      text: "Erro",
      cls: "bg-destructive/10 text-destructive ring-destructive/30",
      icon: <XCircle className="h-3 w-3" />,
    },
    bloqueado: {
      text: "Bloqueado",
      cls: "bg-muted text-muted-foreground ring-border",
      icon: <Lock className="h-3 w-3" />,
    },
    nao_configurado: {
      text: "Não configurado",
      cls: "bg-muted/50 text-muted-foreground ring-border",
      icon: <XCircle className="h-3 w-3" />,
    },
  };
  const v = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1 mt-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium ring-1 ${v.cls}`}
    >
      {v.icon}
      {v.text}
    </span>
  );
}

/* ------- Config form ------- */

export function ConfigForm({
  meta,
  estado,
  onClose,
  onSaved,
}: {
  meta: MarketplaceMeta;
  estado?: IntegracaoEstado;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isAmazon = meta.id === "amazon";
  const modoBackend = (estado?.modo as AmazonModo | undefined) || undefined;
  const [amazonModo, setAmazonModo] = useState<AmazonModo>(
    modoBackend === "cookies" ? "cookies" : "api",
  );
  const campos = isAmazon ? AMAZON_CAMPOS[amazonModo] : meta.campos;
  // Valores digitados pelo usuário (substituições).
  const [valores, setValores] = useState<Record<string, string>>({});
  // Quais campos o usuário tocou/editou nesta sessão (controla envio no save).
  const [tocados, setTocados] = useState<Record<string, boolean>>({});
  const [visiveis, setVisiveis] = useState<Record<string, boolean>>({});
  const [revelados, setRevelados] = useState<Record<string, string>>({});
  const [carregandoReveal, setCarregandoReveal] = useState<Record<string, boolean>>({});
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const isConfigurado = estado?.status === "conectado";

  // Mascarar tudo ao desmontar (fechar modal)
  useEffect(() => {
    return () => {
      setVisiveis({});
      setRevelados({});
      setValores({});
      setTocados({});
    };
  }, []);

  const MASK = "••••••••••••••••";

  const handleToggleReveal = async (key: string) => {
    const willReveal = !visiveis[key];
    if (!willReveal) {
      setVisiveis((p) => {
        const next = { ...p };
        for (const c of campos) next[c.key] = false;
        return next;
      });
      return;
    }
    // Se o usuário já digitou um valor novo, não precisa buscar do backend
    if (tocados[key]) {
      setVisiveis((p) => ({ ...p, [key]: true }));
      return;
    }
    // Já carregado antes: revela todos os campos retornados para este modo/modal
    if (revelados[key]) {
      setVisiveis((p) => {
        const next = { ...p };
        for (const c of campos) if (revelados[c.key] && !tocados[c.key]) next[c.key] = true;
        return next;
      });
      return;
    }
    setCarregandoReveal((p) => ({ ...p, [key]: true }));
    try {
      const r = await revelarIntegracao(meta.id);
      if (r.ok && r.campos && Object.keys(r.campos).length > 0) {
        setRevelados((p) => ({ ...p, ...r.campos }));
        setVisiveis((p) => {
          const next = { ...p };
          for (const c of campos) if (r.campos[c.key] && !tocados[c.key]) next[c.key] = true;
          return next;
        });
      } else if (r.ok) {
        toast.info("Nenhum valor salvo para revelar neste campo.");
      } else {
        toast.error("Não foi possível revelar as credenciais.");
        setVisiveis((p) => ({ ...p, [key]: false }));
      }
    } finally {
      setCarregandoReveal((p) => ({ ...p, [key]: false }));
    }
  };

  const handleSalvar = async () => {
    const payload: Record<string, string> = {};
    for (const c of campos) {
      // Só enviamos campos que o usuário realmente editou nesta sessão.
      // Campos mascarados/intocados preservam o valor antigo no backend.
      if (!tocados[c.key]) continue;
      const v = valores[c.key];
      if (typeof v === "string" && v.trim() !== "") {
        payload[c.key] = v.trim();
      }
    }
    if (Object.keys(payload).length === 0) {
      toast.error("Edite ao menos um campo para salvar");
      return;
    }
    setSalvando(true);
    const r = await salvarIntegracao(
      meta.id,
      payload,
      isAmazon ? { modo: amazonModo } : undefined,
    );
    setSalvando(false);
    if (r.ok) {
      toast.success(`${meta.nome} ${isConfigurado ? "atualizado" : "salvo"}`);
      onSaved();
      onClose();
    } else {
      toast.error(r.data?.erro || r.data?.error || `HTTP ${r.status}`);
    }
  };

  const handleExcluir = async () => {
    if (!confirm(`Desconectar ${meta.nome}?`)) return;
    setExcluindo(true);
    const r = await excluirIntegracao(meta.id);
    setExcluindo(false);
    if (r.ok || r.status === 404) {
      toast.success(`${meta.nome} desconectado`);
      onSaved();
      onClose();
    } else {
      toast.error(r.data?.erro || `HTTP ${r.status}`);
    }
  };

  return (
    <div className="space-y-4">
      {isConfigurado && (
        <div className="flex items-start gap-2 rounded-lg bg-primary/10 ring-1 ring-primary/30 px-3 py-2 text-xs text-foreground/90">
          <Info className="h-4 w-4 text-primary mt-px shrink-0" />
          <span>
            Já configurado — preencha somente se quiser{" "}
            <span className="text-primary font-medium">substituir</span>.
          </span>
        </div>
      )}

      {isAmazon && (
        <div className="space-y-1.5">
          <Label className="text-xs">Modo</Label>
          <div className="inline-flex rounded-md border bg-muted/30 p-0.5 text-xs">
            {(["api", "cookies"] as AmazonModo[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setAmazonModo(m)}
                className={`px-3 py-1.5 rounded-sm transition-colors ${
                  amazonModo === m
                    ? "bg-background shadow-sm font-medium"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {m === "api" ? "API" : "Cookies"}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-3">
        {campos.map((c) => {
          const jaConfigurado =
            (estado?.configurados || []).includes(c.key) ||
            !!estado?.campos?.[c.key] ||
            isConfigurado;
          const keyLower = c.key.toLowerCase();
          const sensivel =
            !!c.secret ||
            ["cookies", "token", "secret", "appid", "tag", "apitoken", "accesskey", "secretkey", "appkey", "trackingid", "publisherid", "promoterid", "advertiserid"].some(
              (k) => keyLower.includes(k),
            );
          const visivel = visiveis[c.key];
          const tocado = !!tocados[c.key];
          const baseType = c.type || "text";

          // Determina o que mostrar no input
          // 1. Se o usuário tocou → mostra o que ele digitou (texto plano se sensível e visível)
          // 2. Senão, se visível e revelado → valor real
          // 3. Senão, se já configurado → máscara fixa (sensível) ou valor real (não-sensível conhecido)
          // 4. Senão → vazio
          let displayValue = "";
          let isShowingMask = false;
          if (tocado) {
            displayValue = valores[c.key] ?? "";
          } else if (visivel && revelados[c.key]) {
            displayValue = revelados[c.key];
          } else if (jaConfigurado) {
            if (sensivel) {
              displayValue = MASK;
              isShowingMask = true;
            } else {
              displayValue = estado?.campos?.[c.key] || MASK;
              isShowingMask = !estado?.campos?.[c.key];
            }
          }

          // Tipo do input: enquanto mostrando máscara/revelado, sempre "text" para
          // garantir que os bullets/conteúdo apareçam (password esconderia o que
          // já está mascarado e impediria seleção do valor revelado).
          const inputType =
            tocado && sensivel && !visivel
              ? "password"
              : tocado || !sensivel
                ? baseType
                : "text";

          const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
            if (visivel && revelados[c.key] && !tocado) {
              e.currentTarget.select();
            } else if (isShowingMask) {
              e.currentTarget.select();
            }
          };

          const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            const nextValue = isShowingMask
              ? e.target.value.replaceAll(MASK, "")
              : e.target.value;
            setTocados((p) => ({ ...p, [c.key]: true }));
            setValores((p) => ({ ...p, [c.key]: nextValue }));
          };

          return (
            <div key={c.key} className="space-y-1.5">
              <Label htmlFor={`f-${c.key}`} className="text-xs flex items-center gap-1">
                {c.label}
                {jaConfigurado && (
                  <span className="text-[10px] font-medium text-emerald-500">
                    · salvo
                  </span>
                )}
                {c.help && <Info className="h-3 w-3 text-muted-foreground" />}
              </Label>
              <div className="relative">
                <Input
                  id={`f-${c.key}`}
                  type={inputType}
                  placeholder={jaConfigurado ? "" : c.placeholder}
                  value={displayValue}
                  autoComplete="off"
                  onChange={handleChange}
                  onFocus={handleFocus}
                  className={`h-9 text-sm ${sensivel ? "pr-9" : ""} ${
                    (visivel && revelados[c.key] && !tocado) || isShowingMask
                      ? "font-mono"
                      : ""
                  }`}
                />
                {sensivel && jaConfigurado && !tocado && (
                  <button
                    type="button"
                    onClick={() => handleToggleReveal(c.key)}
                    disabled={!!carregandoReveal[c.key]}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground disabled:opacity-50"
                    tabIndex={-1}
                    aria-label={visivel ? "Ocultar" : "Mostrar"}
                    title={visivel ? "Ocultar" : "Revelar credencial salva"}
                  >
                    {carregandoReveal[c.key] ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : visivel ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
                {sensivel && (!jaConfigurado || tocado) && (
                  <button
                    type="button"
                    onClick={() => setVisiveis((p) => ({ ...p, [c.key]: !p[c.key] }))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    tabIndex={-1}
                    aria-label={visivel ? "Ocultar" : "Mostrar"}
                  >
                    {visivel ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>
              {c.help && (
                <p className="text-[10.5px] text-muted-foreground">{c.help}</p>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-start gap-2 rounded-lg bg-emerald-500/10 ring-1 ring-emerald-500/25 px-3 py-2 text-[11px] text-emerald-600 dark:text-emerald-400">
        <ShieldCheck className="h-4 w-4 mt-px shrink-0" />
        <span>Suas credenciais ficam protegidas e criptografadas no servidor.</span>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <Button
          onClick={handleSalvar}
          disabled={salvando}
          className="flex-1 bg-gradient-primary"
        >
          {salvando ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          Salvar credenciais
        </Button>
        {isConfigurado && (
          <Button
            variant="outline"
            onClick={handleExcluir}
            disabled={excluindo}
            className="text-destructive border-destructive/40 hover:bg-destructive/10"
          >
            {excluindo ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
