import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, useCallback } from "react";
import {
  Plus, Trash2, QrCode, RefreshCw, Loader2, Plug, Activity,
  Smartphone, X, ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { API_BASE_URL } from "@/services/api";
import { setSessaoAtual } from "@/lib/sessao-atual";
import { fetchSessionStatus, statusMessage } from "@/services/status";
import { TelegramSection } from "@/components/telegram-section";
import { extractWhatsappSessions, isWhatsappSessionOnline } from "@/lib/whatsapp-sessions";
import { usePermissoes } from "@/lib/permissoes";


export const Route = createFileRoute("/_authenticated/sessoes")({
  component: SessoesPage,
});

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
  try { data = await res.json(); } catch { data = null; }
  return { ok: res.ok, status: res.status, data };
}

function normalizeBackendState(s: Sessao): ConnState {
  if (isWhatsappSessionOnline(s)) return "connected";
  const raw = String(s.status || "").toLowerCase();
  if (!raw) return s.conectado === false ? "disconnected" : "unknown";
  if (raw === "open" || raw === "ready" || raw === "online" || raw.includes("connected"))
    return "connected";
  if (raw.includes("qr")) return "qr_ready";
  if (raw.includes("connecting") || raw.includes("loading"))
    return "connecting";
  if (raw.includes("disconnect") || raw.includes("close") || raw.includes("offline") || raw.includes("logout"))
    return "disconnected";
  return "unknown";
}

const STATE_CONFIG: Record<ConnState, { label: string; badge: string; dot: string }> = {
  connected: { label: "Conectado", badge: "bg-success/15 text-success", dot: "bg-success" },
  disconnected: { label: "Desconectado", badge: "bg-muted text-muted-foreground", dot: "bg-muted-foreground" },
  connecting: { label: "Aguardando QR", badge: "bg-warning/15 text-warning", dot: "bg-warning" },
  qr_ready: { label: "Aguardando QR", badge: "bg-primary/15 text-primary", dot: "bg-primary" },
  unknown: { label: "Desconhecido", badge: "bg-muted text-muted-foreground", dot: "bg-muted-foreground" },
  error: { label: "Erro", badge: "bg-destructive/15 text-destructive", dot: "bg-destructive" },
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

function SessoesPage() {
  const navigate = useNavigate();
  const perm = usePermissoes();

  const [sessoes, setSessoes] = useState<Sessao[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [openNew, setOpenNew] = useState(false);
  const [novoNome, setNovoNome] = useState("");
  const [novoTipo, setNovoTipo] = useState("whatsapp");
  const [creating, setCreating] = useState(false);
  const [qrSession, setQrSession] = useState<Sessao | null>(null);

  const handleAuthError = useCallback(() => {
    toast.error("Sessão expirada. Faça login novamente.");
    if (typeof window !== "undefined") localStorage.removeItem("token");
    navigate({ to: "/login" });
  }, [navigate]);

  const carregar = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const r = await apiFetch("/sessoes");
      if (r.status === 401) { handleAuthError(); return; }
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
            return { ...s, status: st.status ?? s.status, conectado: st.conectado || isWhatsappSessionOnline(s) };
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
  }, [handleAuthError]);

  useEffect(() => {
    carregar();
    const i = setInterval(carregar, 8000);
    return () => clearInterval(i);
  }, [carregar]);

  const criarSessao = async () => {
    const nome = novoNome.trim();
    if (!nome) { toast.error("Informe o nome da conexão"); return; }
    setCreating(true);
    try {
      const r = await apiFetch("/sessoes", {
        method: "POST",
        body: { nome, tipo: novoTipo },
      });
      if (r.status === 401) return handleAuthError();
      if (r.status === 403) {
        toast.error(r.data?.message || r.data?.error || "Limite de sessões do seu plano atingido.");
        return;
      }
      if (!r.ok) {
        toast.error(r.data?.message || r.data?.error || `Erro ${r.status}`);
        return;
      }
      const novoId = r.data?.id || r.data?.sessao?.id || "";
      toast.success(novoId ? `Conexão "${nome}" criada (${novoId})` : `Conexão "${nome}" criada`);
      setOpenNew(false);
      setNovoNome("");
      setNovoTipo("whatsapp");
      await carregar();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao criar");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="relative min-h-full p-6 md:p-10 animate-fade-in">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-glow" />

      <div className="relative">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-foreground">Conexões</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Crie e gerencie conexões WhatsApp e Telegram. Para escolher grupos e categorias, vá em{" "}
              <Link to="/destinos" className="text-primary hover:underline inline-flex items-center gap-0.5">
                Destinos Inteligentes <ArrowRight className="h-3 w-3" />
              </Link>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={carregar} disabled={loading}>
              <RefreshCw className={`mr-1 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Atualizar
            </Button>
            <Button onClick={() => setOpenNew(true)} className="bg-gradient-primary shadow-glow hover:opacity-90">
              <Plus className="mr-1 h-4 w-4" />
              Nova Conexão
            </Button>
          </div>
        </div>

        {error && (
          <div className="mt-6 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {loading && sessoes.length === 0 && (
            <div className="col-span-full flex items-center justify-center rounded-xl border border-dashed border-border bg-card/40 p-12">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          )}

          {!loading && sessoes.length === 0 && (
            <div className="col-span-full rounded-xl border border-dashed border-border bg-card/40 p-12 text-center">
              <Smartphone className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">
                Nenhuma conexão criada ainda. Clique em "Nova Conexão" para começar.
              </p>
            </div>
          )}

          {sessoes.map((s) => (
            <SessionCard
              key={s.id}
              sessao={s}
              onChanged={carregar}
              onAuthError={handleAuthError}
              onRemoveLocal={() =>
                setSessoes((curr) => curr.filter((x) => x.id !== s.id))
              }
              onOpenQr={() => {
                setSessaoAtual(s.id);
                setQrSession(s);
              }}
            />
          ))}
        </div>

        {perm.can.integracoes && <TelegramSection />}
      </div>

      {/* Modal: Nova Conexão */}
      <Dialog open={openNew} onOpenChange={setOpenNew}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova Conexão</DialogTitle>
            <DialogDescription>
              Apenas cria o card. O QR Code será gerado depois, quando você clicar em "Gerar QR Code".
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="nome">Nome da conexão</Label>
              <Input
                id="nome"
                value={novoNome}
                onChange={(e) => setNovoNome(e.target.value)}
                placeholder="Ex: MEUCLARO2"
                autoFocus
              />
              <p className="text-[11px] text-muted-foreground">
                O ID técnico será gerado automaticamente pelo servidor.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tipo">Tipo</Label>
              <Select value={novoTipo} onValueChange={setNovoTipo}>
                <SelectTrigger id="tipo"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="whatsapp">WhatsApp</SelectItem>
                  <SelectItem value="telegram">Telegram</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenNew(false)} disabled={creating}>
              Cancelar
            </Button>
            <Button onClick={criarSessao} disabled={creating} className="bg-gradient-primary hover:opacity-90">
              {creating && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Criar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: QR Code */}
      <QrModal
        sessao={qrSession}
        onClose={() => setQrSession(null)}
        onConnected={() => {
          carregar();
        }}
      />
    </div>
  );
}

function SessionCard({
  sessao,
  onChanged,
  onAuthError,
  onRemoveLocal,
  onOpenQr,
}: {
  sessao: Sessao;
  onChanged: () => void;
  onAuthError: () => void;
  onRemoveLocal: () => void;
  onOpenQr: () => void;
}) {
  const state = normalizeBackendState(sessao);
  const cfg = STATE_CONFIG[state];
  const [busy, setBusy] = useState<null | "test" | "reconnect" | "delete">(null);

  const handleTestar = async () => {
    setBusy("test");
    try {
      const s = await fetchSessionStatus(sessao.id);
      const conn = s.conectado || isWhatsappSessionOnline(s.raw);
      if (conn) toast.success(`${sessao.nome || sessao.id}: Conectado`);
      else toast.message(`${sessao.nome || sessao.id}: Desconectado`, {
        description: statusMessage(s.status),
      });
      onChanged();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao consultar status");
    } finally {
      setBusy(null);
    }
  };

  const handleReconectar = async () => {
    setBusy("reconnect");
    try {
      const r = await apiFetch("/conectar", { method: "POST", body: { id: sessao.id } });
      if (r.status === 401) return onAuthError();
      if (!r.ok) {
        toast.error(r.data?.message || r.data?.error || `Erro ${r.status}`);
        return;
      }
      toast.success("Reconexão iniciada. Abra o QR se necessário.");
      onChanged();
    } catch (err: any) {
      toast.error(err?.message || "Erro de rede");
    } finally {
      setBusy(null);
    }
  };

  const handleExcluir = async () => {
    if (!confirm(`Excluir a conexão "${sessao.nome || sessao.id}"?`)) return;
    setBusy("delete");
    try {
      // Remoção otimista — backend é a fonte da verdade no reload
      onRemoveLocal();
      const r = await apiFetch(`/sessoes/${sessao.id}`, { method: "DELETE" });
      if (r.status === 401) return onAuthError();
      if (r.ok) {
        toast.success("Conexão excluída.");
      } else {
        toast.error(r.data?.message || r.data?.error || `Erro ${r.status}`);
      }
    } catch (err: any) {
      toast.error(err?.message || "Erro de rede ao excluir");
    } finally {
      setBusy(null);
      // Sempre recarrega do backend após exclusão
      onChanged();
    }
  };


  return (
    <div className="card-modern p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-foreground">
            {sessao.nomeExibicao || sessao.nome || sessao.nomeAmigavel || sessao.idTecnico || sessao.id}
          </p>
          <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
            {sessao.idTecnico || sessao.id}{sessao.tipo ? ` · ${sessao.tipo}` : ""}
          </p>
        </div>
        <div className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${cfg.badge}`}>
          <span className="relative flex h-2 w-2">
            {state === "connecting" && (
              <span className={`absolute inset-0 animate-ping rounded-full ${cfg.dot} opacity-75`} />
            )}
            <span className={`relative inline-flex h-2 w-2 rounded-full ${cfg.dot}`} />
          </span>
          {cfg.label}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button
          size="sm"
          onClick={onOpenQr}
          className="bg-gradient-primary hover:opacity-90"
          disabled={busy !== null}
        >
          <QrCode className="mr-1 h-3.5 w-3.5" />
          Gerar QR Code
        </Button>

        <Button size="sm" variant="outline" onClick={handleTestar} disabled={busy !== null}>
          {busy === "test" ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Activity className="mr-1 h-3.5 w-3.5" />}
          Testar
        </Button>

        <Button size="sm" variant="outline" onClick={handleReconectar} disabled={busy !== null}>
          {busy === "reconnect" ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Plug className="mr-1 h-3.5 w-3.5" />}
          Reconectar
        </Button>

        <Button
          size="sm" variant="outline" onClick={handleExcluir} disabled={busy !== null}
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          {busy === "delete" ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Trash2 className="mr-1 h-3.5 w-3.5" />}
          Excluir
        </Button>
      </div>
    </div>
  );
}

function QrModal({
  sessao,
  onClose,
  onConnected,
}: {
  sessao: Sessao | null;
  onClose: () => void;
  onConnected: () => void;
}) {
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

    const stopPolling = () => { if (interval) { clearInterval(interval); interval = null; } };

    const startConnect = async () => {
      if (startedRef.current) return;
      startedRef.current = true;
      setStarting(true);
      try {
        const r = await apiFetch("/conectar", { method: "POST", body: { id: sessionId } });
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
          setTimeout(() => { if (!cancelled) onClose(); }, 1200);
          return;
        }
      } catch { /* ignore */ }

      try {
        const token = getToken();
        const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch(`${API_BASE_URL}/qr/${sessionId}`, { headers });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (data?.qr) {
          setQrImage(data.qr);
          setInfo("Escaneie o QR Code com o WhatsApp.");
        } else if (!qrImage) {
          setInfo(statusMessage(data?.status));
        }
      } catch { /* ignore */ }
    };

    startConnect().then(() => {
      if (cancelled) return;
      tick();
      interval = setInterval(tick, 3000);
    });

    return () => { cancelled = true; stopPolling(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sessionId]);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>QR Code · {sessao?.nome || sessionId}</DialogTitle>
          <DialogDescription>
            Escaneie com o WhatsApp do dispositivo. ID técnico: <span className="font-mono">{sessionId}</span>
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-3 py-2">
          {conectado ? (
            <div className="flex h-[260px] w-[260px] items-center justify-center rounded-xl border border-success/40 bg-success/10 text-center text-sm font-medium text-success">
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
          <p className="text-center text-[11px] text-muted-foreground">{info}</p>
        </div>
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
