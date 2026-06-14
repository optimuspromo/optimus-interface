import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2, RefreshCw, Search, Users, AlertCircle, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { getSessaoAtual, setSessaoAtual } from "@/lib/sessao-atual";
import { destinosApi } from "@/lib/destinos-api";
// id real da sessão é resolvido via /sessoes em runtime (sem reconstruir)

const API_BASE = "https://automacao-promocoes-production.up.railway.app";

function authHeaders(extra: Record<string, string> = {}) {
  const token =
    typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export const Route = createFileRoute("/_authenticated/grupos")({
  validateSearch: (s: Record<string, unknown>) => ({
    id: typeof s.id === "string" ? s.id : undefined,
  }),
  component: GruposPage,
});

interface Grupo {
  id: string;
  name: string;
  participants?: number;
  raw: any;
}

function extractGroups(data: any): Grupo[] {
  if (!data) return [];
  // Resposta de /grupos/:id pode vir como array direto ou objeto com .grupos
  const list: any[] = Array.isArray(data)
    ? data
    : Array.isArray(data?.grupos)
    ? data.grupos
    : Array.isArray(data?.groups)
    ? data.groups
    : Array.isArray(data?.data)
    ? data.data
    : Array.isArray(data?.result)
    ? data.result
    : [];

  return list.map((g, i) => {
    const rawId =
      (typeof g?.id === "string" ? g.id : g?.id?._serialized) ||
      g?.gid ||
      g?.jid ||
      g?.chatId ||
      String(i);
    const rawName =
      g?.nome ?? g?.name ?? g?.subject ?? g?.title ?? g?.groupName ?? "";
    const name =
      typeof rawName === "string" && rawName.trim().length > 0
        ? rawName
        : "Grupo sem nome";
    const participants =
      g?.participants?.length ??
      g?.size ??
      g?.participantsCount ??
      g?.membersCount;
    return { id: String(rawId), name, participants, raw: g };
  });
}

function GruposPage() {
  const search = Route.useSearch();
  // SESSION_ID começa vazio — só assume valor após confirmar via GET /sessoes
  const [SESSION_ID, setSessionId] = useState<string>("");
  // Sem cache local — seleção persiste no backend via /destinos/:id

  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");

  const [reconectando, setReconectando] = useState(false);

  // Resolve a sessão real do backend (sem reconstruir id no frontend)
  const resolveSession = async (): Promise<string> => {
    try {
      const { fetchWhatsappSessions, isWhatsappSessionOnline } = await import(
        "@/lib/whatsapp-sessions"
      );
      const sessions = await fetchWhatsappSessions();
      console.log("[grupos] SESSOES RECEBIDAS:", sessions);
      if (sessions.length === 0) return "";
      let escolhida: any = null;
      if (search.id) {
        escolhida = sessions.find((s) => s.id === search.id) || null;
      }
      if (!escolhida) {
        const stored = getSessaoAtual();
        escolhida = sessions.find((s) => s.id === stored) || null;
      }
      if (!escolhida) {
        escolhida = sessions.find(isWhatsappSessionOnline) || sessions[0];
      }
      console.log("[grupos] SESSAO ESCOLHIDA:", escolhida);
      console.log("[grupos] ID ENVIADO PARA /grupos:", escolhida?.id);
      return escolhida?.id || "";
    } catch (e) {
      console.error("[grupos] erro resolveSession", e);
      return "";
    }
  };

  const ensureConectado = async (token: string, sid: string) => {
    try {
      await fetch(`${API_BASE}/conectar`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: sid }),
      });
    } catch {
      /* ignore */
    }
  };

  const fetchGrupos = async (
    sidArg?: string,
    opts: { silent?: boolean } = {},
  ) => {
    const token = localStorage.getItem("token");
    if (!token) {
      setError("Usuário não autenticado, faça login novamente");
      setGrupos([]);
      return;
    }
    const sid = sidArg || SESSION_ID;
    if (!sid) return;
    if (!opts.silent) setLoading(true);
    setError("");
    try {
      // Confia no id real retornado por /sessoes — vai direto em /grupos/:id
      const url = `${API_BASE}/grupos/${sid}`;
      console.log("[grupos] GET", url);
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      console.log("[grupos] status", res.status);
      if (!res.ok) {
        if (res.status === 400 || res.status === 404 || res.status === 409) {
          // sessão ainda inicializando — tenta conectar e fica em retry
          setReconectando(true);
          await ensureConectado(token, sid);
          return;
        }
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      console.log("[grupos] response body", data);
      const lista = extractGroups(data);
      console.log("[grupos] grupos extraídos:", lista.length, lista);
      setGrupos(lista);
      setReconectando(lista.length === 0);
    } catch (err: any) {
      setError(err?.message || "Erro ao buscar grupos");
    } finally {
      if (!opts.silent) setLoading(false);
    }
  };

  // 1) Resolve o id real da sessão (uma vez, ou quando search.id muda)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const sid = await resolveSession();
      if (cancelled || !sid) return;
      setSessaoAtual(sid);
      setSessionId(sid);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.id]);

  // 2) Carrega seleção (backend) + grupos quando o id real chega
  useEffect(() => {
    if (!SESSION_ID) return;
    let cancelled = false;
    (async () => {
      try {
        const saved = await destinosApi.get(SESSION_ID);
        if (!cancelled) setSelecionados(new Set(saved.map(String)));
      } catch {
        if (!cancelled) setSelecionados(new Set());
      }
    })();
    fetchGrupos(SESSION_ID);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [SESSION_ID]);

  // 3) Polling de retry se a sessão ainda não devolveu grupos
  useEffect(() => {
    if (!reconectando || !SESSION_ID) return;
    const id = setInterval(() => {
      fetchGrupos(SESSION_ID, { silent: true });
    }, 3000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reconectando, SESSION_ID]);

  const toggleSelect = (id: string) => {
    setSelecionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSalvar = async () => {
    const token = localStorage.getItem("token");
    console.log("TOKEN:", token);
    if (!token) {
      toast.error("Usuário não autenticado, faça login novamente");
      return;
    }
    setSaving(true);
    try {
      const destinos = Array.from(selecionados);
      const res = await fetch(`${API_BASE}/destinos/${SESSION_ID}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ destinos }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast.success(`${destinos.length} destino(s) salvo(s) com sucesso`);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar destinos");
    } finally {
      setSaving(false);
    }
  };

  const filtered = grupos.filter((g) =>
    g.name.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="relative min-h-full p-6 md:p-10 animate-fade-in">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-glow" />

      <div className="relative mx-auto max-w-3xl">
        <div className="mb-6 flex items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-foreground">
              Grupos
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Selecione os grupos que receberão as mensagens (sessão {SESSION_ID}).
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => fetchGrupos(SESSION_ID)}
            disabled={loading}
            aria-label="Atualizar"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <div className="card-modern p-5 backdrop-blur-sm animate-scale-in">
          <div className="mb-4 flex items-center justify-between gap-3">
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
              {grupos.length} {grupos.length === 1 ? "grupo" : "grupos"} ·{" "}
              {selecionados.size} selecionado(s)
            </span>
            <Button
              type="button"
              onClick={handleSalvar}
              disabled={saving || selecionados.size === 0}
              className="bg-gradient-primary shadow-glow hover:opacity-90"
            >
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Salvar destinos
            </Button>
          </div>

          {grupos.length > 0 && (
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filtrar por nome..."
                className="pl-9"
              />
            </div>
          )}

          {reconectando && grupos.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" />
              <p className="text-sm">Reconectando WhatsApp automaticamente...</p>
            </div>
          ) : loading && grupos.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin" />
              <p className="text-sm">Carregando grupos...</p>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <AlertCircle className="h-8 w-8 text-destructive" />
              <p className="text-sm text-destructive">{error}</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center text-muted-foreground">
              <Users className="h-8 w-8" />
              <p className="text-sm">
                {grupos.length === 0
                  ? "Nenhum grupo encontrado para esta sessão."
                  : "Nenhum grupo corresponde ao filtro."}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {filtered.map((g) => {
                const checked = selecionados.has(g.id);
                return (
                  <li
                    key={g.id}
                    className="flex items-center gap-3 py-3 hover-lift rounded-md px-2"
                  >
                    <Checkbox
                      id={`grp-${g.id}`}
                      checked={checked}
                      onCheckedChange={() => toggleSelect(g.id)}
                    />
                    <label
                      htmlFor={`grp-${g.id}`}
                      className="min-w-0 flex-1 cursor-pointer"
                    >
                      <p className="truncate text-sm font-medium text-foreground">
                        {g.name}
                      </p>
                      <p className="truncate font-mono text-xs text-muted-foreground">
                        {g.id}
                      </p>
                    </label>
                    {typeof g.participants === "number" && (
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                        {g.participants} membros
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
