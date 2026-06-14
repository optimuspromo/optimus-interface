import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ChevronDown,
  Loader2,
  Plug,
  PlugZap,
  Plus,
  QrCode,
  RefreshCw,
  Smartphone,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { API_BASE_URL } from "@/services/api";
import { fetchSessionStatus, statusMessage } from "@/services/status";
import { setSessaoAtual } from "@/lib/sessao-atual";
import { extractWhatsappSessions, isWhatsappSessionOnline } from "@/lib/whatsapp-sessions";

/* ---------- tipos + helpers de API ---------- */

type ConnState =
  | "connected"
  | "disconnected"
  | "connecting"
  | "qr_ready"
  | "unknown"
  | "error";

interface Sessao {
  id: string;
  nome?: string;
  tipo?: string;
  status?: string;
  conectado?: boolean;
  [k: string]: any;
}

interface Grupo {
  id?: string;
  jid?: string;
  nome?: string;
  name?: string;
  subject?: string;
  participants?: number;
  [k: string]: any;
}

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

async function apiFetch(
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
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}

function normalizeState(s: Sessao): ConnState {
  if (isWhatsappSessionOnline(s)) return "connected";
  const raw = String(s.status || "").toLowerCase();
  if (!raw) return s.conectado === false ? "disconnected" : "unknown";
  if (
    raw === "open" ||
    raw === "ready" ||
    raw === "online" ||
    raw.includes("connected")
  )
    return "connected";
  if (raw.includes("qr")) return "qr_ready";
  if (raw.includes("connecting") || raw.includes("loading"))
    return "connecting";
  if (
    raw.includes("disconnect") ||
    raw.includes("close") ||
    raw.includes("offline") ||
    raw.includes("logout")
  )
    return "disconnected";
  return "unknown";
}

const STATE_LABEL: Record<ConnState, { label: string; tone: string }> = {
  connected: { label: "Online", tone: "text-success bg-success/10" },
  qr_ready: { label: "Aguardando QR", tone: "text-primary bg-primary/10" },
  connecting: { label: "Conectando", tone: "text-warning bg-warning/10" },
  disconnected: { label: "Offline", tone: "text-muted-foreground bg-muted" },
  unknown: { label: "—", tone: "text-muted-foreground bg-muted" },
  error: { label: "Erro", tone: "text-destructive bg-destructive/10" },
};

function nextSessaoId(existing: Sessao[]): string {
  const used = new Set<number>();
  for (const s of existing) {
    const m = String(s.id || "").match(/^sessao(\d+)$/i);
    if (m) used.add(parseInt(m[1], 10));
  }
  let n = 1;
  while (used.has(n)) n++;
  return `sessao${n}`;
}

/* ---------- painel principal ---------- */

export function SessionsPanel({
  title = "Sessões WhatsApp",
  description = "Conecte, monitore e gerencie cada conexão.",
  compact,
}: {
  title?: string;
  description?: string;
  compact?: boolean;
}) {
  const [sessoes, setSessoes] = useState<Sessao[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openNew, setOpenNew] = useState(false);
  const [qrSession, setQrSession] = useState<Sessao | null>(null);

  const carregar = useCallback(async () => {
    setError("");
    try {
      const r = await apiFetch("/sessoes");
      if (!r.ok) {
        setError(String(r.data?.message || r.data?.error || `Erro ${r.status}`));
        return;
      }
      const lista: Sessao[] = extractWhatsappSessions(r.data) as Sessao[];

      const enriched = await Promise.all(
        lista.map(async (raw) => {
          const s: Sessao = raw;
          if (!s.id) return s;
          try {
            const st = await fetchSessionStatus(s.id);
            return {
              ...s,
              status: st.status ?? s.status,
              conectado: st.conectado || isWhatsappSessionOnline(s),
            };
          } catch {
            return s;
          }
        }),
      );
      setSessoes(enriched);
    } catch (err: any) {
      setError(err?.message || "Erro de rede");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregar();
    const i = setInterval(carregar, 8000);
    return () => clearInterval(i);
  }, [carregar]);

  return (
    <Card className="flex max-h-[480px] flex-col overflow-hidden">
      <div className="sticky top-0 z-10 flex flex-col gap-2 border-b border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Smartphone className="h-4 w-4 text-primary" />
            {title}
          </h2>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={carregar}
            disabled={loading}
          >
            <RefreshCw
              className={cn("mr-1 h-3.5 w-3.5", loading && "animate-spin")}
            />
            Atualizar
          </Button>
          <Button
            size="sm"
            onClick={() => setOpenNew(true)}
            className="bg-gradient-primary shadow-glow hover:opacity-90"
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Nova
          </Button>
        </div>
      </div>

      {error && (
        <div className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-xs text-destructive">
          {error}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading && sessoes.length === 0 ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : sessoes.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">
            Nenhuma conexão criada. Toque em <strong>Nova</strong> para começar.
          </div>
        ) : (

        <ul className="divide-y divide-border">
          {sessoes.map((s) => (
            <SessionRow
              key={s.id}
              sessao={s}
              compact={compact}
              onChanged={carregar}
              onRemoveLocal={() =>
                setSessoes((curr) => curr.filter((x) => x.id !== s.id))
              }
              onOpenQr={() => {
                setSessaoAtual(s.id);
                setQrSession(s);
              }}
            />
          ))}
        </ul>
        )}
      </div>


      <NewSessionDialog
        open={openNew}
        onOpenChange={setOpenNew}
        sessoes={sessoes}
        onCreated={carregar}
      />

      <QrFlow
        sessao={qrSession}
        onClose={() => setQrSession(null)}
        onConnected={carregar}
      />
    </Card>
  );
}

/* ---------- linha por sessão ---------- */

function SessionRow({
  sessao,
  onChanged,
  onRemoveLocal,
  onOpenQr,
  compact,
}: {
  sessao: Sessao;
  onChanged: () => void;
  onRemoveLocal: () => void;
  onOpenQr: () => void;
  compact?: boolean;
}) {
  const state = normalizeState(sessao);
  const meta = STATE_LABEL[state];
  const [busy, setBusy] = useState<null | "disc" | "del" | "grp">(null);
  const [grupos, setGrupos] = useState<Grupo[] | null>(null);
  const [showGroups, setShowGroups] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const loadGrupos = useCallback(async () => {
    setBusy("grp");
    try {
      const r = await apiFetch(`/grupos/${sessao.id}`);
      const list: Grupo[] = Array.isArray(r.data)
        ? r.data
        : Array.isArray(r.data?.grupos)
          ? r.data.grupos
          : Array.isArray(r.data?.data)
            ? r.data.data
            : [];
      setGrupos(list);
    } catch {
      setGrupos([]);
    } finally {
      setBusy(null);
    }
  }, [sessao.id]);

  const toggleGroups = async () => {
    const next = !showGroups;
    setShowGroups(next);
    if (next && grupos === null) await loadGrupos();
  };

  const handleDisconnect = async () => {
    setBusy("disc");
    try {
      // Tenta o endpoint compatível com /conectar
      let r = await apiFetch("/desconectar", {
        method: "POST",
        body: { id: sessao.id },
      });
      if (r.status === 404 || r.status === 405) {
        // Fallback comum
        r = await apiFetch(`/sessoes/${sessao.id}/desconectar`, {
          method: "POST",
        });
      }
      if (r.ok) {
        toast.success("Sessão desconectada.");
        onChanged();
      } else if (r.status === 404 || r.status === 405) {
        toast.message("Endpoint de desconexão indisponível no backend.");
      } else {
        toast.error(r.data?.message || r.data?.error || `Erro ${r.status}`);
      }
    } catch (err: any) {
      toast.error(err?.message || "Erro de rede");
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async () => {
    setConfirmOpen(false);
    setBusy("del");
    try {
      const r = await apiFetch(`/sessoes/${sessao.id}`, { method: "DELETE" });
      if (r.ok) {
        toast.success("Conexão excluída.");
        onChanged();
      } else if (r.status === 404 || r.status === 405) {
        onRemoveLocal();
        toast.success("Conexão removida.");
      } else {
        toast.error(r.data?.message || r.data?.error || `Erro ${r.status}`);
      }
    } catch {
      onRemoveLocal();
      toast.success("Conexão removida.");
    } finally {
      setBusy(null);
    }
  };

  const connected = state === "connected";

  // Flag local "Participa dos envios" — não toca no backend nem na conexão.
  const participaKey = `sessao_participa_envios:${sessao.id}`;
  const [participa, setParticipa] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const v = localStorage.getItem(participaKey);
    return v === null ? true : v === "1";
  });
  const handleParticipaChange = (v: boolean) => {
    setParticipa(v);
    try {
      localStorage.setItem(participaKey, v ? "1" : "0");
    } catch {
      /* ignore */
    }
    toast.success(
      v
        ? `${sessao.nome || sessao.id} participará dos envios`
        : `${sessao.nome || sessao.id} ficará fora dos envios`,
    );
  };

  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        {/* identidade */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "inline-flex h-2 w-2 rounded-full",
                connected
                  ? "bg-success shadow-[0_0_0_3px_color-mix(in_oklab,var(--success)_25%,transparent)]"
                  : state === "connecting" || state === "qr_ready"
                    ? "bg-warning animate-pulse"
                    : "bg-muted-foreground/50",
              )}
            />
            <span className="truncate text-sm font-medium">
              {sessao.nome || sessao.id}
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-medium",
                meta.tone,
              )}
            >
              {meta.label}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="font-mono">{sessao.id}</span>
            {sessao.tipo && <span>· {sessao.tipo}</span>}
            {grupos !== null && (
              <span>
                · <Users className="inline h-3 w-3" /> {grupos.length}{" "}
                {grupos.length === 1 ? "grupo" : "grupos"}
              </span>
            )}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Switch
              id={`participa-${sessao.id}`}
              checked={participa}
              onCheckedChange={handleParticipaChange}
            />
            <Label
              htmlFor={`participa-${sessao.id}`}
              className="cursor-pointer text-[11px] text-muted-foreground"
            >
              Participa dos envios
            </Label>
          </div>
        </div>

        {/* ações — mobile-friendly: ícones */}
        <div className="flex items-center gap-1">
          {connected ? (
            <Button
              size="sm"
              variant="outline"
              onClick={handleDisconnect}
              disabled={busy !== null}
              title="Desconectar"
            >
              {busy === "disc" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plug className="h-3.5 w-3.5" />
              )}
              {!compact && <span className="ml-1 hidden sm:inline">Desconectar</span>}
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={onOpenQr}
              className="bg-gradient-primary hover:opacity-90"
              title="Conectar via QR"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span className="ml-1 hidden sm:inline">Conectar</span>
            </Button>
          )}

          <Button
            size="sm"
            variant="outline"
            onClick={toggleGroups}
            disabled={busy === "grp"}
            title="Ver grupos"
          >
            {busy === "grp" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 transition-transform",
                  showGroups && "rotate-180",
                )}
              />
            )}
            <Users className="ml-1 h-3.5 w-3.5" />
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setConfirmOpen(true)}
            disabled={busy !== null}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            title="Excluir"
          >
            {busy === "del" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>

      {/* grupos inline */}
      {showGroups && (
        <div className="mt-3 rounded-lg border border-border bg-muted/30 p-2">
          {grupos === null ? (
            <div className="flex items-center justify-center py-4 text-xs text-muted-foreground">
              <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              Carregando grupos...
            </div>
          ) : grupos.length === 0 ? (
            <div className="py-4 text-center text-xs text-muted-foreground">
              Nenhum grupo carregado. Conecte a sessão primeiro.
            </div>
          ) : (
            <ul className="fila-scroll max-h-48 space-y-0.5 overflow-auto pr-1 text-xs">
              {grupos.map((g, idx) => (
                <li
                  key={g.id || g.jid || idx}
                  className="flex items-center justify-between rounded-md px-2 py-1 hover:bg-background/50"
                >
                  <span className="truncate">
                    {g.nome || g.name || g.subject || g.id || g.jid}
                  </span>
                  {g.participants ? (
                    <span className="ml-2 shrink-0 text-[10px] text-muted-foreground">
                      {g.participants} membros
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* confirmação de exclusão */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir conexão?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação remove <strong>{sessao.nome || sessao.id}</strong> do
              painel. Os grupos vinculados em Destinos podem ser afetados. Não é
              possível desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

/* ---------- nova conexão ---------- */

function NewSessionDialog({
  open,
  onOpenChange,
  sessoes,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  sessoes: Sessao[];
  onCreated: () => void;
}) {
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState("whatsapp");
  const [creating, setCreating] = useState(false);
  const idTecnico = useMemo(() => nextSessaoId(sessoes), [sessoes]);

  const submit = async () => {
    if (!nome.trim()) {
      toast.error("Informe o nome da conexão");
      return;
    }
    setCreating(true);
    try {
      const r = await apiFetch("/sessoes", {
        method: "POST",
        body: { id: idTecnico, nome: nome.trim(), tipo },
      });
      if (!r.ok) {
        toast.error(r.data?.message || r.data?.error || `Erro ${r.status}`);
        return;
      }
      toast.success(`Conexão criada (${idTecnico})`);
      setNome("");
      setTipo("whatsapp");
      onOpenChange(false);
      onCreated();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao criar");
    } finally {
      setCreating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nova conexão</DialogTitle>
          <DialogDescription>
            O QR Code aparece depois ao clicar em <strong>Conectar</strong>.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="nome">Nome</Label>
            <Input
              id="nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: MEUCLARO2"
              autoFocus
            />
            <p className="text-[11px] text-muted-foreground">
              ID técnico: <span className="font-mono">{idTecnico}</span>
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tipo">Tipo</Label>
            <Select value={tipo} onValueChange={setTipo}>
              <SelectTrigger id="tipo">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                <SelectItem value="telegram">Telegram</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={creating}
          >
            Cancelar
          </Button>
          <Button
            onClick={submit}
            disabled={creating}
            className="bg-gradient-primary hover:opacity-90"
          >
            {creating && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
            Criar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- QR responsivo (Sheet no mobile, Dialog no desktop) ---------- */

function QrFlow({
  sessao,
  onClose,
  onConnected,
}: {
  sessao: Sessao | null;
  onClose: () => void;
  onConnected: () => void;
}) {
  const isMobile = useIsMobile();
  const open = !!sessao;
  const sessionId = sessao?.id || "";

  const [qrImage, setQrImage] = useState<string | null>(null);
  const [conectado, setConectado] = useState(false);
  const [info, setInfo] = useState("Iniciando...");
  const [starting, setStarting] = useState(false);
  const startedRef = useRef(false);
  const notifiedRef = useRef(false);

  useEffect(() => {
    if (!open || !sessionId) return;
    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | null = null;

    setQrImage(null);
    setConectado(false);
    setInfo("Iniciando sessão...");
    notifiedRef.current = false;
    startedRef.current = false;

    const stopPolling = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };

    const startConnect = async () => {
      if (startedRef.current) return;
      startedRef.current = true;
      setStarting(true);
      try {
        const r = await apiFetch("/conectar", {
          method: "POST",
          body: { id: sessionId },
        });
        if (cancelled) return;
        if (!r.ok && r.status !== 200 && r.status !== 201) {
          setInfo(`Erro ao iniciar (${r.status})`);
        } else {
          setInfo("Aguardando QR...");
        }
      } catch {
        if (!cancelled) setInfo("Falha de rede ao iniciar.");
      } finally {
        if (!cancelled) setStarting(false);
      }
    };

    const tick = async () => {
      try {
        const s = await fetchSessionStatus(sessionId);
        if (cancelled) return;
        const isConn = s.conectado || isWhatsappSessionOnline(s.raw);
        if (isConn) {
          setConectado(true);
          setQrImage(null);
          setInfo("Conectado com sucesso ✅");
          if (!notifiedRef.current) {
            notifiedRef.current = true;
            onConnected();
            toast.success(`${sessao?.nome || sessionId} conectado`);
          }
          stopPolling();
          setTimeout(() => {
            if (!cancelled) onClose();
          }, 1200);
          return;
        }
      } catch {
        /* ignore */
      }

      try {
        const token = getToken();
        const headers: Record<string, string> = token
          ? { Authorization: `Bearer ${token}` }
          : {};
        const res = await fetch(`${API_BASE_URL}/qr/${sessionId}`, { headers });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (data?.qr) {
          setQrImage(data.qr);
          setInfo("Escaneie o QR Code com o WhatsApp.");
        } else if (!qrImage) {
          setInfo(statusMessage(data?.status));
        }
      } catch {
        /* ignore */
      }
    };

    startConnect().then(() => {
      if (cancelled) return;
      tick();
      interval = setInterval(tick, 3000);
    });

    return () => {
      cancelled = true;
      stopPolling();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sessionId]);

  const body = (
    <div className="flex flex-col items-center gap-3 py-2">
      {conectado ? (
        <div className="flex h-[260px] w-[260px] items-center justify-center rounded-xl border border-success/40 bg-success/10 text-center text-sm font-medium text-success">
          <PlugZap className="mr-2 h-5 w-5" />
          Conectado ✅
        </div>
      ) : qrImage ? (
        <img
          src={qrImage}
          width={260}
          height={260}
          alt="QR Code WhatsApp"
          className="rounded-xl border border-border bg-white p-2"
        />
      ) : (
        <div className="flex h-[260px] w-[260px] items-center justify-center rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          {starting ? "Iniciando..." : "Aguardando QR..."}
        </div>
      )}
      <p className="flex items-center gap-1.5 text-center text-[11px] text-muted-foreground">
        <Activity className="h-3 w-3" />
        {info}
      </p>
    </div>
  );

  const heading = `Conectar ${sessao?.nome || sessionId}`;
  const sub = (
    <>
      Escaneie com o WhatsApp do dispositivo. ID:{" "}
      <span className="font-mono">{sessionId}</span>
    </>
  );

  if (isMobile) {
    return (
      <Sheet
        open={open}
        onOpenChange={(v) => {
          if (!v) onClose();
        }}
      >
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader className="text-left">
            <SheetTitle>{heading}</SheetTitle>
            <SheetDescription>{sub}</SheetDescription>
          </SheetHeader>
          {body}
          <div className="pb-2">
            <Button
              variant="outline"
              className="w-full"
              onClick={onClose}
            >
              <X className="mr-1 h-4 w-4" />
              Fechar
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription>{sub}</DialogDescription>
        </DialogHeader>
        {body}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            <X className="mr-1 h-4 w-4" />
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
