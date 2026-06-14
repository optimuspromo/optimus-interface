import { useEffect, useState } from "react";
import {
  Send,
  Plus,
  Trash2,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { API_BASE_URL } from "@/services/api";

interface TelegramDestino {
  nome: string;
  botToken: string;
  chatId: string;
  ativo: boolean;
  _saved?: boolean;
  _showToken?: boolean;
}

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

async function tgFetch(method: string, body?: any) {
  const token = getToken();
  const res = await fetch(`${API_BASE_URL}/telegram`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* */
  }
  return { ok: res.ok, status: res.status, data };
}

export function TelegramSection() {
  const [loading, setLoading] = useState(true);
  const [destinos, setDestinos] = useState<TelegramDestino[]>([]);
  const [saving, setSaving] = useState(false);

  const carregar = async () => {
    setLoading(true);
    try {
      const { ok, data } = await tgFetch("GET");
      if (ok && data) {
        const list: TelegramDestino[] = Array.isArray(data.destinos)
          ? data.destinos.map((d: any) => ({
              nome: d.nome || "",
              botToken: d.botToken || "",
              chatId: d.chatId || "",
              ativo: d.ativo !== false,
              _saved: Boolean(d.botToken),
            }))
          : [];
        setDestinos(list);
      }
    } catch {
      /* sem config ainda */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregar();
  }, []);

  const persist = async (nextDestinos: TelegramDestino[], successMsg?: string) => {
    setSaving(true);
    try {
      const payload = {
        ativo: nextDestinos.some((d) => d.ativo),
        destinos: nextDestinos.map((d) => ({
          nome: d.nome,
          botToken: d.botToken,
          chatId: d.chatId,
          ativo: d.ativo,
        })),
      };
      const { ok, status } = await tgFetch("POST", payload);
      if (!ok) throw new Error(`HTTP ${status}`);
      if (successMsg) toast.success(successMsg);
      setDestinos(
        nextDestinos.map((d) => ({
          ...d,
          _saved: Boolean(d.botToken),
          _showToken: false,
        })),
      );
      return true;
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar Telegram");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const adicionar = () => {
    setDestinos((prev) => [
      ...prev,
      { nome: "", botToken: "", chatId: "", ativo: true, _saved: false, _showToken: true },
    ]);
  };

  const atualizar = (idx: number, patch: Partial<TelegramDestino>) => {
    setDestinos((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  };

  const toggleAtivoCard = async (idx: number, value: boolean) => {
    const next = destinos.map((d, i) => (i === idx ? { ...d, ativo: value } : d));
    setDestinos(next);
    // só persiste se já estiver salvo (tem botToken)
    if (next[idx].botToken) {
      await persist(next, value ? "Destino ativado" : "Destino desativado");
    }
  };

  const salvarUm = async (idx: number) => {
    const d = destinos[idx];
    if (!d.nome.trim() || !d.botToken.trim() || !d.chatId.trim()) {
      toast.error("Preencha nome, bot token e chat ID");
      return;
    }
    await persist(destinos, "Destino salvo");
  };

  const excluir = async (idx: number) => {
    const next = destinos.filter((_, i) => i !== idx);
    const ok = await persist(next, "Destino removido");
    if (ok) setDestinos(next);
  };

  const testar = async (idx: number) => {
    const d = destinos[idx];
    if (!d.botToken || !d.chatId) {
      toast.error("Configure bot token e chat ID antes de testar");
      return;
    }
    try {
      const token = getToken();
      const res = await fetch(`${API_BASE_URL}/telegram/testar`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          destino: {
            botToken: d.botToken,
            chatId: d.chatId,
          },
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast.success("Mensagem de teste enviada");
    } catch (err: any) {
      toast.error(err?.message || "Falha ao testar envio");
    }
  };

  return (
    <section className="relative mt-12">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 shadow-lg shadow-blue-500/30">
            <Send className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">Telegram</h2>
            <p className="text-sm text-muted-foreground">
              Envie automações para canais e grupos do Telegram
            </p>
          </div>
        </div>

        <Button
          size="sm"
          onClick={adicionar}
          className="bg-gradient-to-r from-sky-500 to-blue-600 text-white hover:opacity-90"
        >
          <Plus className="mr-1 h-4 w-4" />
          Adicionar Telegram
        </Button>
      </div>

      <div className="mb-4 flex max-w-xl items-start gap-2 rounded-lg border border-blue-500/30 bg-blue-500/5 px-3 py-2 text-xs leading-relaxed text-blue-200">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-400" />
        <p>
          O <strong>bot precisa ser administrador</strong> no grupo/canal. Crie o bot pelo{" "}
          <span className="font-mono">@BotFather</span> para obter o token.
        </p>
      </div>

      {loading ? (
        <div className="flex max-w-[460px] items-center justify-center rounded-xl border border-dashed border-border bg-card/40 p-12">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : destinos.length === 0 ? (
        <div className="max-w-[460px] rounded-xl border border-dashed border-border bg-card/40 p-8 text-center">
          <Send className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">
            Nenhum destino Telegram configurado. Clique em "Adicionar Telegram" para começar.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,420px))] justify-start gap-4">
          {destinos.map((d, idx) => {
            const configurado = Boolean(d._saved && d.botToken);
            return (
              <div
                key={idx}
                className="group relative overflow-hidden rounded-2xl border border-blue-500/20 bg-gradient-to-br from-blue-950/40 via-card to-card p-5 shadow-md transition hover:border-blue-500/40 hover:shadow-blue-500/10"
              >
                <div className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-blue-500/10 blur-2xl" />
                <div className="relative flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400">
                      <Send className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {d.nome || "Novo destino"}
                      </p>
                      <span
                        className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          configurado
                            ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30"
                            : "bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30"
                        }`}
                      >
                        {configurado ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" /> Configurado
                          </>
                        ) : (
                          <>
                            <AlertCircle className="h-3 w-3" /> Pendente
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Switch
                      checked={d.ativo}
                      onCheckedChange={(v) => toggleAtivoCard(idx, v)}
                    />
                  </div>
                </div>

                <div className="relative mt-4 space-y-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Nome</Label>
                    <Input
                      value={d.nome}
                      onChange={(e) => atualizar(idx, { nome: e.target.value })}
                      placeholder="Ex: Canal Principal"
                      className="h-9 text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Bot Token</Label>
                    {configurado && !d._showToken ? (
                      <div className="flex h-9 items-center justify-between gap-2 rounded-md border border-input bg-muted/30 px-3 text-sm text-muted-foreground">
                        <span className="font-mono tracking-wider">•••••••• configurado</span>
                        <button
                          type="button"
                          onClick={() => atualizar(idx, { _showToken: true, botToken: "" })}
                          className="text-xs text-blue-400 hover:underline"
                        >
                          Alterar
                        </button>
                      </div>
                    ) : (
                      <div className="relative">
                        <Input
                          value={d.botToken}
                          onChange={(e) => atualizar(idx, { botToken: e.target.value })}
                          placeholder="123456:ABC-DEF..."
                          type={d._showToken ? "text" : "password"}
                          className="h-9 pr-9 font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => atualizar(idx, { _showToken: !d._showToken })}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                          {d._showToken ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Chat ID</Label>
                    <Input
                      value={d.chatId}
                      onChange={(e) => atualizar(idx, { chatId: e.target.value })}
                      placeholder="-100XXXXXXXXXX"
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="relative mt-4 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => salvarUm(idx)}
                    disabled={saving}
                    className="bg-blue-600 text-white hover:bg-blue-500"
                  >
                    {saving ? (
                      <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="mr-1 h-3.5 w-3.5" />
                    )}
                    Salvar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => testar(idx)}>
                    <Send className="mr-1 h-3.5 w-3.5" />
                    Testar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => excluir(idx)}
                    className="ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
