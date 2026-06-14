import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Send, Save, Wand2, MessageSquare, Download, Loader2, Clock } from "lucide-react";

import { importarProduto, gerarLinkAwin, MARKETPLACES_META, type MarketplaceId } from "@/lib/integracoes";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  detectMarketplace,
  toMarketplaceId,
  gerarMensagem,
  type Marketplace,
  type OfertaStatus,
} from "@/lib/ofertas";
import { CATEGORIAS, normalizarCategoria } from "@/lib/categorias";
import { ofertasApi } from "@/lib/ofertas-api";
import { destinosApi } from "@/lib/destinos-api";
import {
  fetchSessionStatus,
  statusMessage,
  STATUS_API_BASE,
} from "@/services/status";
import { getPreferredWhatsappSessionId, isWhatsappSessionOnline } from "@/lib/whatsapp-sessions";

export const Route = createFileRoute("/_authenticated/ofertas/nova")({
  component: NovaOfertaPage,
});

const MARKETPLACES: Marketplace[] = ["Shopee", "Amazon", "Mercado Livre", "AliExpress", "Magalu", "Awin", "KaBuM", "Outro"];

const ID_TO_LABEL: Record<string, Marketplace> = {
  shopee: "Shopee",
  amazon: "Amazon",
  mercadolivre: "Mercado Livre",
  aliexpress: "AliExpress",
  magalu: "Magalu",
  awin: "Awin",
  kabum: "KaBuM",
};
const STATUSES: OfertaStatus[] = ["rascunho", "enviada", "agendada"];

function NovaOfertaPage() {
  const navigate = useNavigate();
  const [marketplace, setMarketplace] = useState<Marketplace>("Shopee");
  const [titulo, setTitulo] = useState("");
  const [precoAntigo, setPrecoAntigo] = useState("");
  const [precoAtual, setPrecoAtual] = useState("");
  const [cupom, setCupom] = useState("");
  const [linkOriginal, setLinkOriginal] = useState("");
  const [linkAfiliado, setLinkAfiliado] = useState("");
  const [imagem, setImagem] = useState("");
  const [categoria, setCategoria] = useState("");
  const [status, setStatus] = useState<OfertaStatus>("rascunho");
  const [gruposDestino, setGruposDestino] = useState("");
  const [avisoCupom, setAvisoCupom] = useState("");
  const [parcelamento, setParcelamento] = useState("");
  const [isAwin, setIsAwin] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [importMarketplace, setImportMarketplace] = useState<MarketplaceId>("shopee");
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState(false);

  const handleImportar = async () => {
    if (!importUrl.trim()) {
      toast.error("Informe o link do produto");
      return;
    }
    setImporting(true);
    try {
      // Awin: usar exclusivamente os campos retornados pelo /awin/gerar-link.
      if (importMarketplace === "awin") {
        const g = await gerarLinkAwin(importUrl.trim());
        console.log("[/awin/gerar-link] resposta completa:", g);
        if (!g.ok || !g.data?.linkAfiliado) {
          toast.error("Não foi possível gerar o link afiliado Awin.");
          setImporting(false);
          return;
        }
        const d: any = g.data || {};
        setTitulo(d.titulo ? String(d.titulo) : "Produto importado de Awin");
        setPrecoAtual(d.precoAtual ? String(d.precoAtual) : "");
        setPrecoAntigo("");
        setImagem(d.imagem ? String(d.imagem) : "");
        setLinkAfiliado(String(d.linkAfiliado));
        setLinkOriginal(d.urlOriginal ? String(d.urlOriginal) : importUrl.trim());
        setCupom("");
        setCategoria("KaBuM");
        setAvisoCupom(d.avisoCupom ? String(d.avisoCupom) : "💳 Com desconto à vista no PIX.");
        setParcelamento(d.parcelamento ? String(d.parcelamento) : "");
        setIsAwin(true);
        setMarketplace("Awin");
        toast.success("Link afiliado Awin gerado");
        setImporting(false);
        return;
      }
      setIsAwin(false);
      const r = await importarProduto(importMarketplace, importUrl.trim());
      if (!r.ok) {
        const msg = r.data?.erro || r.data?.error || r.data?.message || "falha";
        toast.error(`Erro ${r.status}: ${msg}`, {
          description: JSON.stringify(r.data).slice(0, 240),
        });
        return;
      }
      const d = r.data || {};
      const isFallback =
        d.fallback === true ||
        d.isFallback === true ||
        d.source === "fallback" ||
        d.origem === "fallback" ||
        d.status === "fallback";
      // Regra global de preço: precoAtual → preco → priceMin (+ priceMax vira faixa)
      const dAny: any = d;
      let precoAtualResp: string | undefined;
      if (dAny.precoAtual != null && dAny.precoAtual !== "") precoAtualResp = String(dAny.precoAtual);
      else if (dAny.preco != null && dAny.preco !== "") precoAtualResp = String(dAny.preco);
      else if (dAny.priceMin != null && dAny.priceMin !== "") {
        if (dAny.priceMax != null && dAny.priceMax !== "" && String(dAny.priceMax) !== String(dAny.priceMin)) {
          precoAtualResp = `${dAny.priceMin} a ${dAny.priceMax}`;
        } else {
          precoAtualResp = String(dAny.priceMin);
        }
      }
      const temPrecoReal = Boolean(precoAtualResp) || Boolean(d.precoAntigo);

      if (d.titulo) setTitulo(String(d.titulo));
      // Cupom só é preenchido se backend retornar cupom real; caso contrário, limpa.
      setCupom(d.cupom ? String(d.cupom) : "");
      if (d.linkOriginal) setLinkOriginal(String(d.linkOriginal));
      else if (importUrl) setLinkOriginal(importUrl);
      if (d.linkAfiliado) setLinkAfiliado(String(d.linkAfiliado));
      if (d.imagem) setImagem(String(d.imagem));
      if (d.categoria) setCategoria(normalizarCategoria(d.categoria));
      setParcelamento(d.parcelamento ? String(d.parcelamento) : "");

      // Mercado Livre: nunca preencher preço fake. Se vier fallback ou sem preço real,
      // deixar os campos de preço vazios para edição manual.
      const ehMercadoLivre = importMarketplace === "mercadolivre";
      if (ehMercadoLivre && (isFallback || !temPrecoReal)) {
        setPrecoAntigo("");
        setPrecoAtual("");
      } else {
        if (d.precoAntigo) setPrecoAntigo(String(d.precoAntigo));
        if (precoAtualResp) setPrecoAtual(precoAtualResp);
      }

      // Definir marketplace do formulário a partir da URL OU do importMarketplace escolhido.
      // Nunca cair em "Shopee" só porque era o valor inicial.
      const detectedFromUrl = detectMarketplace(importUrl || String(d.linkOriginal || ""));
      const detectedFromResp = detectMarketplace(String(d.marketplace || ""));
      const finalMp: Marketplace =
        detectedFromUrl !== "Outro"
          ? detectedFromUrl
          : detectedFromResp !== "Outro"
            ? detectedFromResp
            : (ID_TO_LABEL[importMarketplace] || "Outro");
      setMarketplace(finalMp);

      if (ehMercadoLivre && (isFallback || !temPrecoReal)) {
        toast.warning("Dados não encontrados automaticamente. Verifique integração Mercado Livre.", {
          description: "Preencha os campos manualmente antes de enviar.",
        });
      } else {
        toast.success("Produto importado — revise e envie");
      }
    } catch (err: any) {
      toast.error(err?.message || "Falha ao importar");
    } finally {
      setImporting(false);
    }
  };

  const auto = (link: string) => {
    setLinkOriginal(link);
    if (link) setMarketplace(detectMarketplace(link));
  };

  const dadosOferta = useMemo(
    () => ({
      marketplace,
      titulo,
      precoAntigo,
      precoAtual,
      cupom,
      linkOriginal,
      linkAfiliado,
      imagem,
      categoria,
      status,
      avisoCupom,
      parcelamento,
      gruposDestino: gruposDestino
        .split(/[,\n]/)
        .map((g) => g.trim())
        .filter(Boolean),
    }),
    [marketplace, titulo, precoAntigo, precoAtual, cupom, linkOriginal, linkAfiliado, imagem, categoria, status, gruposDestino, avisoCupom, parcelamento],
  );

  const handleGerar = () => {
    if (!titulo || !precoAtual) {
      toast.error("Informe ao menos título e preço atual");
      return;
    }
    setPreview(gerarMensagem(dadosOferta));
  };

  const handleSalvar = async (): Promise<string | null> => {
    if (!titulo || !precoAtual) {
      toast.error("Informe ao menos título e preço atual");
      return null;
    }
    try {
      const detected = detectMarketplace(dadosOferta.linkOriginal || dadosOferta.linkAfiliado || "");
      const mpFinal: Marketplace = detected !== "Outro" ? detected : (dadosOferta.marketplace as Marketplace);
      const payload = { ...dadosOferta, marketplace: mpFinal };
      const o = await ofertasApi.create(payload);
      toast.success("Oferta salva");
      return o.id;
    } catch (e: any) {
      toast.error(e?.message || "Falha ao salvar");
      return null;
    }
  };

  const handleEnviar = async () => {
    const mensagem = preview || gerarMensagem(dadosOferta);
    if (!titulo || !precoAtual) {
      toast.error("Informe ao menos título e preço atual");
      return;
    }
    setSending(true);
    try {
      const token = localStorage.getItem("token");
      if (!token) {
        toast.error("Faça login novamente");
        return;
      }
      const sessaoId = await getPreferredWhatsappSessionId();
      const st = await fetchSessionStatus(sessaoId);
      if (!st.conectado && !isWhatsappSessionOnline(st.raw)) {
        toast.error(statusMessage(st.status), { description: "Vá para QR Code para reconectar" });
        return;
      }
      const destinosManuais = dadosOferta.gruposDestino;
      let destinos = destinosManuais;
      if (!destinos.length) {
        try {
          destinos = await destinosApi.get(sessaoId);
        } catch { /* ignore */ }
      }
      const ofertaPayload = {
        ...dadosOferta,
        marketplace: isAwin ? "awin" : toMarketplaceId(detectMarketplace(dadosOferta.linkOriginal || dadosOferta.linkAfiliado || "") !== "Outro" ? detectMarketplace(dadosOferta.linkOriginal || dadosOferta.linkAfiliado || "") : dadosOferta.marketplace),
        loja: isAwin ? "KaBuM" : toMarketplaceId(dadosOferta.marketplace),
        categoria: isAwin ? "KaBuM" : (dadosOferta.categoria || ""),
        avisoCupom: isAwin ? "💳 Com desconto à vista no PIX." : (dadosOferta.avisoCupom || ""),
        link: dadosOferta.linkAfiliado || dadosOferta.linkOriginal,
        preco: dadosOferta.precoAtual,
        mensagem,
        destinos,
        gruposDestino: destinos,
        grupos: destinos,
        sessaoId,
      };
      const res = await fetch(`${STATUS_API_BASE}/enviar-manual`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(ofertaPayload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        try { await ofertasApi.create({ ...dadosOferta, status: "enviada" }); } catch { /* ignore */ }
        toast.success("Oferta enviada para o WhatsApp");
        navigate({ to: "/ofertas" });
      } else {
        const errMsg = data?.erro || data?.error || data?.message || "falha ao enviar";
        toast.error(`Erro ${res.status}: ${errMsg}`, {
          description: JSON.stringify(data).slice(0, 240),
        });
      }
    } catch (err: any) {
      toast.error(err?.message || "Falha ao enviar");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="relative min-h-full p-6 md:p-10 animate-fade-in">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-glow" />
      <div className="relative mx-auto max-w-5xl">
        <div className="mb-6">
          <h1 className="text-3xl font-semibold tracking-tight">Nova Oferta</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Cole o link, preencha os dados e dispare a oferta para o WhatsApp.
          </p>
        </div>


        <section className="card-modern p-5 mb-6 animate-scale-in">
          <div className="flex items-center gap-2 mb-3">
            <Download className="h-4 w-4 text-primary" />
            <h2 className="font-medium">Importar por API</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-[180px_1fr_auto] items-end">
            <div className="space-y-1.5">
              <Label>Marketplace</Label>
              <Select value={importMarketplace} onValueChange={(v) => setImportMarketplace(v as MarketplaceId)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MARKETPLACES_META.map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="import-url">Link do produto</Label>
              <Input
                id="import-url"
                placeholder="https://..."
                value={importUrl}
                onChange={(e) => {
                  const v = e.target.value;
                  setImportUrl(v);
                  if (/shopee\.com|shope\.ee/i.test(v)) setImportMarketplace("shopee");
                  else if (/aliexpress\.com|aliexpress\.us|a\.aliexpress\.com|s\.click\.aliexpress/i.test(v)) setImportMarketplace("aliexpress");
                  else if (/kabum\.com|awin1\.com|tidd\.ly/i.test(v)) setImportMarketplace("awin");
                }}
              />
            </div>
            <Button type="button" onClick={handleImportar} disabled={importing} className="bg-gradient-primary shadow-glow hover:opacity-90">
              {importing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              Buscar produto
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Os campos abaixo serão preenchidos automaticamente. Você pode editá-los antes de salvar.
          </p>
        </section>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <form
            className="card-modern p-6 space-y-4 animate-scale-in"
            onSubmit={(e) => { e.preventDefault(); handleGerar(); }}
          >
            <div className="space-y-2">
              <Label htmlFor="link-original">Link original *</Label>
              <Input
                id="link-original"
                placeholder="https://shopee.com.br/..."
                value={linkOriginal}
                onChange={(e) => auto(e.target.value)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Marketplace</Label>
                <Select value={marketplace} onValueChange={(v) => setMarketplace(v as Marketplace)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MARKETPLACES.map((m) => (<SelectItem key={m} value={m}>{m}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as OfertaStatus)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => (<SelectItem key={s} value={s}>{s}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="titulo">Título *</Label>
              <Input id="titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Fone Bluetooth XYZ" />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="preco-antigo">Preço antigo</Label>
                <Input id="preco-antigo" value={precoAntigo} onChange={(e) => setPrecoAntigo(e.target.value)} placeholder="199,90" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="preco-atual">Preço atual *</Label>
                <Input id="preco-atual" value={precoAtual} onChange={(e) => setPrecoAtual(e.target.value)} placeholder="89,90" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cupom">Cupom</Label>
                <Input id="cupom" value={cupom} onChange={(e) => setCupom(e.target.value)} placeholder="Opcional" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="link-afiliado">Link afiliado</Label>
              <Input id="link-afiliado" value={linkAfiliado} onChange={(e) => setLinkAfiliado(e.target.value)} placeholder="https://..." />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="imagem">Imagem (URL)</Label>
                <Input id="imagem" value={imagem} onChange={(e) => setImagem(e.target.value)} placeholder="https://..." />
              </div>
              <div className="space-y-2">
                <Label htmlFor="categoria">Categoria</Label>
                <Select value={categoria || "Diversos"} onValueChange={(v) => setCategoria(v)}>
                  <SelectTrigger id="categoria"><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIAS.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="grupos">Grupos destino (IDs separados por vírgula)</Label>
              <Textarea
                id="grupos"
                rows={2}
                value={gruposDestino}
                onChange={(e) => setGruposDestino(e.target.value)}
                placeholder="120000000@g.us, 120000001@g.us"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="submit" variant="outline">
                <Wand2 className="mr-2 h-4 w-4" /> Gerar mensagem
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={async () => { const id = await handleSalvar(); if (id) navigate({ to: "/ofertas" }); }}
              >
                <Save className="mr-2 h-4 w-4" /> Salvar
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                   if (!titulo || !precoAtual) {
                     toast.error("Informe ao menos título e preço atual");
                     return;
                   }
                   await ofertasApi.create({ ...dadosOferta, status: "na_fila" });

                   // Enviar ao backend Railway
                   try {
                     const sessaoId = await getPreferredWhatsappSessionId();
                     const token = localStorage.getItem("token");
                     const res = await fetch("https://automacao-promocoes-production.up.railway.app/fila", {
                       method: "POST",
                       headers: {
                         "Content-Type": "application/json",
                         ...(token ? { Authorization: `Bearer ${token}` } : {}),
                       },
                         body: JSON.stringify({
                          nome: titulo,
                          titulo,
                          preco: precoAtual,
                          precoAtual,
                          precoAntigo,
                          cupom: cupom || "",
                          avisoCupom: isAwin ? "💳 Com desconto à vista no PIX." : ((dadosOferta as any).avisoCupom || ""),
                          parcelamento: (dadosOferta as any).parcelamento || "",
                          link: linkAfiliado || linkOriginal,
                          linkAfiliado,
                          imagem,
                          marketplace: isAwin ? "awin" : toMarketplaceId(detectMarketplace(linkOriginal || linkAfiliado || "") !== "Outro" ? detectMarketplace(linkOriginal || linkAfiliado || "") : marketplace),
                          loja: isAwin ? "KaBuM" : toMarketplaceId(marketplace),
                          categoria: isAwin ? "KaBuM" : (dadosOferta.categoria || ""),
                          gruposDestino: dadosOferta.gruposDestino,
                          grupos: dadosOferta.gruposDestino,
                          destinos: dadosOferta.gruposDestino,
                          grupoDestino: dadosOferta.gruposDestino,
                           sessaoId,
                           status: "pendente",
                           origem: "manual",
                           manual: true,
                         }),
                     });
                     if (res.ok) {
                       toast.success("Oferta adicionada à fila automática com sucesso");
                     } else {
                       toast.error("Erro ao enviar para fila automática");
                     }
                   } catch {
                     toast.error("Falha de conexão com o backend da fila");
                   }

                   navigate({ to: "/fila-envio" });
                 }}
              >
                <Clock className="mr-2 h-4 w-4" /> Adicionar à fila
              </Button>
              <Button
                type="button"
                onClick={handleEnviar}
                disabled={sending}
                className="bg-gradient-primary shadow-glow hover:opacity-90"
              >
                <Send className="mr-2 h-4 w-4" />
                {sending ? "Enviando..." : "Enviar agora"}
              </Button>
            </div>
          </form>

          <aside className="space-y-4">
            {imagem && (
              <div className="card-modern overflow-hidden">
                <img
                  src={imagem}
                  alt="Pré-visualização"
                  className="w-full h-48 object-cover"
                  onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
                />
              </div>
            )}
            <div className="card-modern p-4">
              <div className="flex items-center gap-2 text-sm font-medium mb-2">
                <MessageSquare className="h-4 w-4 text-primary" /> Pré-visualização
              </div>
              <pre className="whitespace-pre-wrap text-sm font-sans text-foreground/90 min-h-32">
                {preview || gerarMensagem(dadosOferta)}
              </pre>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
