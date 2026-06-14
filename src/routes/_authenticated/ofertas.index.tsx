import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Tag, PlusCircle, Send, Trash2, ExternalLink, Pencil, Clock, Loader2, Share2, ListPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  gerarMensagem,
  formatarPrecoSeguro,
  formatarPrecoExibicao,
  type Oferta,
} from "@/lib/ofertas";
import { ofertasApi } from "@/lib/ofertas-api";
import { destinosApi } from "@/lib/destinos-api";
import { auth } from "@/lib/auth";
import { STATUS_API_BASE } from "@/services/status";
import { getPreferredWhatsappSessionId } from "@/lib/whatsapp-sessions";

const API_FILA = "https://automacao-promocoes-production.up.railway.app/fila";

function buildFilaPayload(o: Oferta, destinos: string[], sessaoId: string) {
  const anyO = o as any;
  return {
    nome: o.titulo,
    titulo: o.titulo,
    preco: o.precoAtual,
    precoAtual: o.precoAtual,
    precoAntigo: o.precoAntigo,
    cupom: o.cupom || "",
    avisoCupom: anyO.avisoCupom || "",
    parcelamento: anyO.parcelamento || "",
    link: o.linkAfiliado || o.linkOriginal,
    linkAfiliado: o.linkAfiliado,
    imagem: o.imagem,
    marketplace: o.marketplace,
    categoria: o.categoria || "",
    gruposDestino: destinos,
    grupos: destinos,
    destinos: destinos,
    sessaoId,
    status: "pendente",
    origem: "manual",
    manual: true,
  };
}

export const Route = createFileRoute("/_authenticated/ofertas/")({
  component: OfertasPage,
});

function OfertasPage() {
  const [ofertas, setOfertas] = useState<Oferta[]>([]);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [addingToFilaId, setAddingToFilaId] = useState<string | null>(null);
  const [lastError, setLastError] = useState<any>(null);
  const [excluindoTodas, setExcluindoTodas] = useState(false);
  const [enfileirandoTodas, setEnfileirandoTodas] = useState(false);

  const handleShareWhatsApp = (o: Oferta) => {
    const msg = gerarMensagem(o);
    const url = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleEnfileirarTodas = async () => {
    if (ofertas.length === 0) {
      toast.info("Nenhuma oferta para enfileirar");
      return;
    }
    if (!window.confirm(`Adicionar todas as ${ofertas.length} oferta(s) à fila?`)) return;
    setEnfileirandoTodas(true);
    const token = auth.getToken();
    const sessaoId = await getPreferredWhatsappSessionId();
    const destinosFallback = await destinosApi.get(sessaoId);
    let ok = 0;
    let fail = 0;
    try {
      for (const o of ofertas) {
        try {
          const destinos = o.gruposDestino?.length ? o.gruposDestino : destinosFallback;
          const res = await fetch(API_FILA, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(buildFilaPayload(o, destinos, sessaoId)),
          });
          if (res.ok) {
            ok++;
            try { await ofertasApi.setStatus(o.id, "na_fila"); } catch { /* ignore */ }
          } else {
            fail++;
          }
        } catch {
          fail++;
        }
      }
      await reload();
      toast.success(`${ok} oferta(s) adicionada(s) à fila${fail ? `, ${fail} falharam` : ""}`);
    } finally {
      setEnfileirandoTodas(false);
    }
  };

  const handleExcluirTodas = async () => {
    if (ofertas.length === 0) {
      toast.info("Nenhuma oferta para excluir");
      return;
    }
    if (!window.confirm(`Excluir TODAS as ${ofertas.length} oferta(s) cadastradas? Essa ação não pode ser desfeita.`)) return;
    setExcluindoTodas(true);
    try {
      for (const o of ofertas) {
        try { await ofertasApi.remove(o.id); } catch { /* continua */ }
      }
      toast.success("Todas as ofertas foram excluídas");
      await reload();
    } finally {
      setExcluindoTodas(false);
    }
  };

  const normalizeKey = (o: Oferta) => {
    const raw = (o.linkOriginal || o.linkAfiliado || (o as any).link || o.titulo || "")
      .toString()
      .trim()
      .toLowerCase();
    return raw.replace(/\s+/g, " ");
  };

  const dedupe = (list: Oferta[]): Oferta[] => {
    const map = new Map<string, Oferta>();
    for (const o of list) {
      const k = normalizeKey(o) || o.id;
      const prev = map.get(k);
      if (!prev) map.set(k, o);
      else map.set(k, { ...prev, ...o }); // atualiza item existente
    }
    return Array.from(map.values());
  };

  const reload = async () => {
    try {
      setOfertas(dedupe(await ofertasApi.list()));
    } catch (e: any) {
      toast.error(e?.message || "Falha ao carregar ofertas");
    }
  };
  useEffect(() => { void reload(); }, []);

  // Destinos vêm sempre do backend (GET /destinos/:id) — sem cache local.

  const handleDelete = async (id: string) => {
    try {
      await ofertasApi.remove(id);
      await reload();
      toast.success("Oferta excluída");
    } catch (e: any) {
      toast.error(e?.message || "Falha ao excluir");
    }
  };

  const handleSend = async (o: Oferta) => {
    setSendingId(o.id);
    setLastError(null);
    try {
      const token = auth.getToken() || localStorage.getItem("token");
      if (!token) {
        toast.error("Faça login novamente");
        return;
      }

      const headers: HeadersInit = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      };

      const sessaoId = await getPreferredWhatsappSessionId();
      const destinos = o.gruposDestino?.length ? o.gruposDestino : await destinosApi.get(sessaoId);
      const mensagem = gerarMensagem(o);
      const anyO = o as any;

      // Envio direto pelo WhatsApp — independente da fila
      const body = {
        nome: o.titulo,
        titulo: o.titulo,
        preco: o.precoAtual,
        precoAtual: o.precoAtual,
        precoAntigo: o.precoAntigo,
        cupom: o.cupom || "",
        avisoCupom: anyO.avisoCupom || "",
        parcelamento: anyO.parcelamento || "",
        link: o.linkAfiliado || o.linkOriginal,
        linkAfiliado: o.linkAfiliado,
        imagem: o.imagem,
        marketplace: o.marketplace,
        categoria: o.categoria || "",
        sessaoId,
        destinos,
        gruposDestino: destinos,
        grupos: destinos,
        mensagem,
      };

      const sendRes = await fetch(`${STATUS_API_BASE}/enviar-manual`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      const data = await sendRes.json().catch(() => ({}));
      if (sendRes.ok) {
        try { await ofertasApi.setStatus(o.id, "enviada"); } catch { /* ignore */ }
        await reload();
        toast.success("Oferta enviada");
      } else {
        const errMsg = data?.erro || data?.error || data?.message || "falha ao enviar";
        setLastError({ httpStatus: sendRes.status, data });
        toast.error(`Erro ${sendRes.status}: ${errMsg}`);
      }
    } catch (err: any) {
      setLastError({ message: err?.message, stack: err?.stack });
      toast.error(err?.message || "Falha ao enviar");
    } finally {
      setSendingId(null);
    }
  };

  const handleAddToFila = async (o: Oferta) => {
    setAddingToFilaId(o.id);
    try {
      const token = auth.getToken();
      const sessaoId = await getPreferredWhatsappSessionId();
      const destinos = o.gruposDestino?.length ? o.gruposDestino : await destinosApi.get(sessaoId);
      const res = await fetch(API_FILA, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(buildFilaPayload(o, destinos, sessaoId)),
      });
      const data = await res.json().catch(() => ({} as any));
      const jaNaFila = data?.jaEstaNaFila === true || data?.statusFila === "na_fila";
      const ignorada = data?.ignorada === true;

      if (res.ok || jaNaFila) {
        // atualiza estado local imediatamente
        setOfertas((prev) =>
          prev.map((it) =>
            it.id === o.id
              ? ({ ...it, status: "na_fila", jaEstaNaFila: true, statusFila: "na_fila" } as any)
              : it,
          ),
        );
        try { await ofertasApi.setStatus(o.id, "na_fila"); } catch { /* ignore */ }
        if (ignorada) {
          toast.info("Essa oferta já está na fila.");
        } else {
          toast.success("Oferta adicionada à fila com sucesso");
        }
      } else {
        toast.error(data?.message || data?.error || "Erro ao adicionar à fila");
      }
    } catch (err: any) {
      toast.error(err?.message || "Falha ao adicionar à fila");
    } finally {
      setAddingToFilaId(null);
    }
  };

  return (
    <div className="relative min-h-full p-6 md:p-10 animate-fade-in">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-glow" />
      <div className="relative mx-auto max-w-6xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight flex items-center gap-2">
              <Tag className="h-7 w-7 text-primary" /> Ofertas
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Gerencie suas ofertas e dispare promoções para o WhatsApp.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleEnfileirarTodas}
              disabled={enfileirandoTodas || ofertas.length === 0}
            >
              {enfileirandoTodas ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <ListPlus className="mr-2 h-4 w-4" />
              )}
              ➕ Colocar todas na fila
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={handleExcluirTodas}
              disabled={excluindoTodas || ofertas.length === 0}
            >
              {excluindoTodas ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="mr-2 h-4 w-4" />
              )}
              🗑️ Excluir todas
            </Button>
            <Button asChild size="sm" className="bg-gradient-primary shadow-glow hover:opacity-90">
              <Link to="/ofertas/nova">
                <PlusCircle className="mr-2 h-4 w-4" /> Nova Oferta
              </Link>
            </Button>
          </div>
        </div>

        {ofertas.length === 0 ? (
          <div className="card-modern p-12 text-center">
            <Tag className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="mt-4 text-sm text-muted-foreground">
              Nenhuma oferta cadastrada ainda.
            </p>
            <Button asChild className="mt-4">
              <Link to="/ofertas/nova">Criar primeira oferta</Link>
            </Button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {ofertas.map((o) => (
              <article key={o.id} className="card-modern overflow-hidden flex flex-col animate-scale-in">
                {o.imagem ? (
                  <img
                    src={o.imagem}
                    alt={o.titulo}
                    className="h-32 w-full object-cover"
                    onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
                  />
                ) : (
                  <div className="h-32 w-full bg-gradient-subtle flex items-center justify-center text-muted-foreground text-xs">
                    sem imagem
                  </div>
                )}
                <div className="p-3 flex flex-col gap-1.5 flex-1">
                  {(() => {
                    const anyO = o as any;
                    const naFila = o.status === "na_fila" || anyO.jaEstaNaFila === true || anyO.statusFila === "na_fila";
                    return (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">{o.marketplace}</Badge>
                        {naFila ? (
                          <Badge className="text-[10px] px-1.5 py-0 border border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/10">
                            📥 Na fila
                          </Badge>
                        ) : (
                          <Badge variant={o.status === "enviada" ? "default" : "outline"} className="text-[10px] px-1.5 py-0">
                            {o.status}
                          </Badge>
                        )}
                      </div>
                    );
                  })()}
                  <h3 className="text-sm font-medium leading-snug line-clamp-2 min-h-[2.5rem]">{o.titulo}</h3>
                  <div className="flex items-baseline gap-2 text-xs">
                    {o.precoAntigo && o.precoAntigo !== o.precoAtual && (
                      <span className="text-muted-foreground line-through">{formatarPrecoExibicao(o.precoAntigo)}</span>
                    )}
                    <span className="text-base font-semibold text-primary">{formatarPrecoExibicao(o.precoAtual) || "Por: —"}</span>
                  </div>
                  {o.cupom && (
                    <p className="text-[11px] text-muted-foreground truncate">🎟 <span className="font-mono">{o.cupom}</span></p>
                  )}
                  <div className="mt-auto flex items-center gap-1 pt-2 flex-wrap">
                    <Button
                      size="sm"
                      onClick={() => handleSend(o)}
                      disabled={sendingId === o.id}
                      className="h-7 px-2 text-xs flex-1 bg-gradient-primary hover:opacity-90"
                    >
                      <Send className="mr-1 h-3 w-3" />
                      {sendingId === o.id ? "..." : "Enviar"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleAddToFila(o)}
                      disabled={
                        addingToFilaId === o.id ||
                        o.status === "na_fila" ||
                        (o as any).jaEstaNaFila === true ||
                        (o as any).statusFila === "na_fila"
                      }
                      title={o.status === "na_fila" ? "Já está na fila" : "Adicionar à fila"}
                      className="h-7 px-2 text-xs"
                    >
                      {addingToFilaId === o.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Clock className="h-3 w-3" />
                      )}
                      <span className="ml-1">
                        {o.status === "na_fila" || (o as any).jaEstaNaFila ? "Já está na fila" : "Adicionar à fila"}
                      </span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleShareWhatsApp(o)}
                      title="Compartilhar no WhatsApp"
                      className="h-7 px-2 text-xs text-emerald-500 hover:text-emerald-400"
                    >
                      <Share2 className="h-3 w-3" />
                    </Button>
                    <Button size="sm" variant="outline" asChild className="h-7 px-2">
                      <Link to="/ofertas/editar/$id" params={{ id: o.id }}>
                        <Pencil className="h-3 w-3" />
                      </Link>
                    </Button>
                    {o.linkAfiliado && (
                      <Button size="sm" variant="outline" asChild className="h-7 px-2">
                        <a href={o.linkAfiliado} target="_blank" rel="noreferrer">
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => handleDelete(o.id)} className="h-7 px-2">
                      <Trash2 className="h-3 w-3 text-destructive" />
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {lastError && (
          <div className="card-modern mt-6 p-4">
            <div className="mb-2 text-sm font-medium text-destructive">Erro completo da API</div>
            <pre className="overflow-auto rounded-md bg-muted p-3 text-xs">
{JSON.stringify(lastError, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
