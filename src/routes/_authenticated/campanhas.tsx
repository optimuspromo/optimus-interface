import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Send,
  Loader2,
  Megaphone,
  RefreshCw,
  MessageSquare,
  Users,
  Sparkles,
  Trash2,
  CheckSquare,
  Filter,
  Upload,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import api, { API_BASE_URL } from "@/services/api";
import { auth } from "@/lib/auth";
import { useCreditos } from "@/hooks/use-creditos";
import { usePermissoes } from "@/lib/permissoes";

export const Route = createFileRoute("/_authenticated/campanhas")({
  component: CampanhasPage,
});

const MAX_MESSAGE = 4000;
const IMAGE_MAX_INPUT_BYTES = 10 * 1024 * 1024;
const IMAGE_MAX_SIDE = 1600;
const IMAGE_MAX_BASE64_BYTES = 1.5 * 1024 * 1024;
const IMAGE_QUALITIES = [0.82, 0.8, 0.78, 0.75];
const TELEGRAM_IMAGE_TOO_LARGE = "Imagem muito grande para Telegram. Use uma imagem menor.";

interface OptimizedCampaignImage {
  previewUrl: string;
  base64: string;
  base64Bytes: number;
  mime: "image/webp" | "image/jpeg";
}

const readBlobAsDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Falha ao ler imagem otimizada"));
    reader.readAsDataURL(blob);
  });

const toBlob = (canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Falha ao comprimir imagem"));
    }, mime, quality);
  });

const stripDataUrlPrefix = (value: string) => value.trim().replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "").replace(/\s/g, "");

const optimizeCampaignImage = (file: File): Promise<OptimizedCampaignImage> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = async () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(width, height));
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) throw new Error("Canvas indisponível");

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const supportsWebp = canvas.toDataURL("image/webp", 0.8).startsWith("data:image/webp");
        const mimes: Array<"image/webp" | "image/jpeg"> = supportsWebp
          ? ["image/webp", "image/jpeg"]
          : ["image/jpeg"];

        for (const mime of mimes) {
          for (const quality of IMAGE_QUALITIES) {
            const blob = await toBlob(canvas, mime, quality);
            const previewUrl = await readBlobAsDataUrl(blob);
            const base64 = stripDataUrlPrefix(previewUrl);
            const base64Bytes = new Blob([base64]).size;

            if (base64Bytes <= IMAGE_MAX_BASE64_BYTES) {
              resolve({ previewUrl, base64, base64Bytes, mime });
              return;
            }
          }
        }

        reject(new Error(TELEGRAM_IMAGE_TOO_LARGE));
      } catch (error) {
        reject(error instanceof Error ? error : new Error("Falha ao processar a imagem"));
      } finally {
        URL.revokeObjectURL(url);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Falha ao carregar imagem"));
    };

    img.src = url;
  });

type TipoDestino = "whatsapp" | "telegram";

interface Destino {
  id: string;
  nome: string;
  tipo: TipoDestino;
  participantes?: number;
  gruposWhatsapp?: string[];
  telegramDestinos?: string[];
}

interface EnvioResult {
  enviados?: number;
  erros?: number;
  creditosConsumidos?: number;
  detalhes?: any;
  [k: string]: any;
}

async function fetchDestinos(): Promise<Destino[]> {
  try {
    const token = auth.getToken();
    const res = await fetch(`${API_BASE_URL}/destinos`, {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const lista: any[] = Array.isArray(data)
      ? data
      : Array.isArray(data?.destinos)
        ? data.destinos
        : [];
    return lista
      .map((d: any): Destino => {
        const tipo: TipoDestino = d?.tipo === "telegram" ? "telegram" : "whatsapp";
        const gruposWhatsapp: string[] = Array.isArray(d?.gruposWhatsapp)
          ? d.gruposWhatsapp
              .map((g: any) =>
                typeof g === "string"
                  ? g
                  : g?.id?._serialized || g?.id || g?.jid || g?.chatId || "",
              )
              .filter(Boolean)
          : [];
        const telegramDestinos: string[] = Array.isArray(d?.telegramDestinos)
          ? d.telegramDestinos.map(String).filter(Boolean)
          : [];
        const participantes =
          Number(d?.participantes ?? d?.totalParticipantes ?? d?.membros) ||
          (tipo === "whatsapp" ? gruposWhatsapp.length : telegramDestinos.length);
        return {
          id: String(d?.id ?? d?._id ?? d?.nome ?? Math.random()),
          nome: String(d?.nome ?? "Sem nome"),
          tipo,
          participantes,
          gruposWhatsapp,
          telegramDestinos,
        };
      })
      .filter((d) => Boolean(d.id));
  } catch {
    return [];
  }
}

function CampanhasPage() {
  const perm = usePermissoes();
  const [titulo, setTitulo] = useState("");
  const [message, setMessage] = useState("");
  const [imagemUrl, setImagemUrl] = useState("");
  const [imagemPayload, setImagemPayload] = useState("");
  const [destinos, setDestinos] = useState<Destino[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loadingDestinos, setLoadingDestinos] = useState(true);
  const [sending, setSending] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { creditos, refresh: refreshCreditos, setCreditos } = useCreditos();

  const planoBloqueado = !perm.carregando && !perm.can.campanhas;
  const recursosRecebidos = perm.recursos;
  const legacyCanDisparos = (perm.can as Record<string, unknown>).disparos;

  useEffect(() => {
    console.log("[Diagnóstico Campanhas][Rota /campanhas]", {
      planoAtual: perm.plano,
      recursosRecebidos,
      recursosCampanhas: recursosRecebidos?.campanhas,
      canCampanhas: perm.can.campanhas,
      canDisparos: legacyCanDisparos,
      isAdminMaster: perm.isAdminMaster,
      carregando: perm.carregando,
      planoBloqueado,
    });
  }, [
    perm.plano,
    recursosRecebidos,
    recursosRecebidos?.campanhas,
    perm.can.campanhas,
    legacyCanDisparos,
    perm.isAdminMaster,
    perm.carregando,
    planoBloqueado,
  ]);



  const handleCampaignImageFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Arquivo precisa ser uma imagem");
      return;
    }
    if (file.size > IMAGE_MAX_INPUT_BYTES) {
      toast.error("Imagem muito grande (máx. 10MB)");
      return;
    }
    setUploadingImg(true);
    try {
      const optimized = await optimizeCampaignImage(file);
      setImagemUrl(optimized.previewUrl);
      setImagemPayload(optimized.base64);
    } catch (error) {
      setImagemPayload("");
      setImagemUrl("");
      toast.error(error instanceof Error ? error.message : "Falha ao processar a imagem");
    } finally {
      setUploadingImg(false);
    }
  };

  const carregar = async () => {
    setLoadingDestinos(true);
    const list = await fetchDestinos();
    setDestinos(list);
    setLoadingDestinos(false);
    refreshCreditos();
  };

  useEffect(() => {
    carregar();
  }, []);

  const selecionados = useMemo(
    () => destinos.filter((d) => selected.has(d.id)),
    [destinos, selected],
  );

  const participantesEstimados = useMemo(
    () => selecionados.reduce((acc, d) => acc + (d.participantes || 0), 0),
    [selecionados],
  );

  const creditosEstimados = selecionados.length;

  const toggleDestino = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selecionarTodos = () => setSelected(new Set(destinos.map((d) => d.id)));
  const limparSelecao = () => setSelected(new Set());
  const filtrarSoWhats = () =>
    setSelected(new Set(destinos.filter((d) => d.tipo === "whatsapp").map((d) => d.id)));
  const filtrarSoTg = () =>
    setSelected(new Set(destinos.filter((d) => d.tipo === "telegram").map((d) => d.id)));

  const handleSend = async () => {
    const text = message.trim();
    if (!text) {
      toast.error("A mensagem não pode estar vazia");
      return;
    }
    if (text.length > MAX_MESSAGE) {
      toast.error(`Mensagem muito longa (máx. ${MAX_MESSAGE} caracteres)`);
      return;
    }
    if (selecionados.length === 0) {
      toast.error("Selecione pelo menos um destino");
      return;
    }

    setSending(true);
    try {
      let finalImagemUrl = "";
      if (imagemPayload) {
        const base64Bytes = new Blob([imagemPayload]).size;
        if (base64Bytes > IMAGE_MAX_BASE64_BYTES) {
          toast.error(TELEGRAM_IMAGE_TOO_LARGE);
          setSending(false);
          return;
        }
        finalImagemUrl = imagemPayload;
      } else if (imagemUrl.trim()) {
        finalImagemUrl = imagemUrl.startsWith("data:") ? stripDataUrlPrefix(imagemUrl) : imagemUrl.trim();
        if (imagemUrl.startsWith("data:") && new Blob([finalImagemUrl]).size > IMAGE_MAX_BASE64_BYTES) {
          toast.error(TELEGRAM_IMAGE_TOO_LARGE);
          setSending(false);
          return;
        }
      }

      const payload: Record<string, any> = {
        mensagem: text,
        destinosIds: selecionados.map((d) => d.id),
      };
      if (finalImagemUrl) payload.imagemUrl = finalImagemUrl;
      if (titulo.trim()) payload.titulo = titulo.trim();

      const res = await api.post("/campanhas/enviar", payload);
      const data: EnvioResult = res.data ?? {};
      const enviados = Number(data.enviados ?? 0);
      const erros = Number(data.erros ?? 0);
      const consumidos = Number(data.creditosConsumidos ?? selecionados.length);

      toast.success(
        `Campanha enviada — ${enviados} enviados${erros ? `, ${erros} erros` : ""} · ${consumidos} créditos`,
      );

      // Atualiza créditos localmente e revalida com backend
      if (creditos !== null) setCreditos(Math.max(0, creditos - consumidos));
      refreshCreditos();
      setMessage("");
      setTitulo("");
      setImagemUrl("");
      setImagemPayload("");
      setSelected(new Set());
    } catch (err: any) {
      const status = err?.response?.status ?? 0;
      const data = err?.response?.data ?? {};
      const erro = data?.erro || data?.error || data?.message || err?.message || "Falha ao enviar";
      toast.error(status ? `Erro ${status}: ${erro}` : erro);
    } finally {
      setSending(false);
    }
  };

  if (planoBloqueado) {
    return (
      <div className="relative min-h-full p-6 md:p-10 animate-fade-in">
        <div className="mx-auto max-w-2xl">
          <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-semibold text-foreground">
              Recurso indisponível no seu plano
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              A funcionalidade de Campanhas não está habilitada para o seu plano atual.
              Entre em contato com o administrador para liberar o acesso.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-full p-6 md:p-10 animate-fade-in">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-glow" />

      <div className="relative mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary/60 shadow-glow">
              <Megaphone className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-foreground">
                Campanhas
              </h1>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                Crie e envie campanhas promocionais para seus grupos e canais.
              </p>
            </div>
          </div>
        </div>

        {/* Banner */}
        <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-5">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-semibold text-foreground">
                Envie ofertas, cupons, promoções e comunicados
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                para seus grupos do WhatsApp e canais do Telegram de forma rápida e profissional.
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          {/* Coluna esquerda — conteúdo */}
          <div className="space-y-6">
            <section className="rounded-2xl border border-border bg-card p-5 md:p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                  1
                </span>
                <h2 className="text-lg font-semibold text-foreground">Conteúdo da Campanha</h2>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="titulo">Título da campanha (opcional)</Label>
                    <Input
                      id="titulo"
                      value={titulo}
                      onChange={(e) => setTitulo(e.target.value)}
                      placeholder="Ex.: Shopee 7.7 – Muitos Cupons"
                      disabled={sending}
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="message">Mensagem</Label>
                      <span className="text-xs text-muted-foreground">
                        {message.length} / {MAX_MESSAGE}
                      </span>
                    </div>
                    <Textarea
                      id="message"
                      value={message}
                      onChange={(e) => setMessage(e.target.value.slice(0, MAX_MESSAGE))}
                      placeholder="Digite a mensagem que será enviada aos destinos..."
                      rows={8}
                      disabled={sending}
                      className="resize-none"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Imagem da campanha (opcional)</Label>
                  <div
                    onClick={() => !sending && fileInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) handleCampaignImageFile(file);
                    }}
                    className={`relative flex aspect-square cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed bg-muted/30 transition ${
                      dragOver ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"
                    }`}
                  >
                    {imagemUrl.trim() ? (
                      <>
                        <img
                          src={imagemUrl}
                          alt="Pré-visualização da imagem"
                          className="h-full w-full object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = "none";
                          }}
                        />
                        <div className="absolute right-2 top-2 flex gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              fileInputRef.current?.click();
                            }}
                          >
                            <RefreshCw className="mr-1 h-3.5 w-3.5" />
                            Trocar
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setImagemUrl("");
                              setImagemPayload("");
                              if (fileInputRef.current) fileInputRef.current.value = "";
                            }}
                          >
                            <Trash2 className="mr-1 h-3.5 w-3.5" />
                            Remover
                          </Button>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-muted-foreground">
                        {uploadingImg ? (
                          <Loader2 className="h-8 w-8 animate-spin" />
                        ) : (
                          <Upload className="h-8 w-8" />
                        )}
                        <p className="text-xs font-medium text-foreground">
                          Clique ou arraste uma imagem
                        </p>
                        <p className="text-[10px]">PNG, JPG ou WEBP — até 10MB (otimizado automaticamente)</p>
                      </div>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleCampaignImageFile(file);
                    }}
                  />
                  <div className="space-y-1.5">
                    <Label htmlFor="imagem" className="text-xs text-muted-foreground">
                      Ou cole uma URL pública da imagem
                    </Label>
                    <Input
                      id="imagem"
                      value={imagemUrl.startsWith("data:") ? "" : imagemUrl}
                      onChange={(e) => {
                        setImagemUrl(e.target.value);
                        setImagemPayload("");
                      }}
                      placeholder="https://..."
                      disabled={sending || imagemUrl.startsWith("data:")}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Preview */}
            <section className="rounded-2xl border border-border bg-card p-5 md:p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-emerald-400" />
                <h2 className="text-sm font-semibold text-foreground">Pré-visualização da mensagem</h2>
              </div>
              <div className="flex justify-start">
                <div className="max-w-sm overflow-hidden rounded-xl rounded-tl-sm bg-emerald-500/10 ring-1 ring-emerald-500/20 shadow-md">
                  {imagemUrl.trim() && (
                    <img
                      src={imagemUrl}
                      alt=""
                      className="aspect-video w-full object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.display = "none";
                      }}
                    />
                  )}
                  <div className="p-3">
                    {titulo.trim() && (
                      <p className="mb-1 text-sm font-semibold text-foreground">{titulo}</p>
                    )}
                    <p className="whitespace-pre-wrap text-sm text-foreground/90">
                      {message.trim() || (
                        <span className="text-muted-foreground">
                          A mensagem da campanha aparecerá aqui...
                        </span>
                      )}
                    </p>
                    <p className="mt-2 text-right text-[10px] text-muted-foreground">
                      {new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Coluna direita — destinos */}
          <aside className="space-y-4">
            <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                    2
                  </span>
                  <h2 className="text-lg font-semibold text-foreground">Destinos</h2>
                </div>
                <Button variant="outline" size="sm" onClick={carregar} disabled={loadingDestinos}>
                  <RefreshCw className={`mr-1 h-3.5 w-3.5 ${loadingDestinos ? "animate-spin" : ""}`} />
                  Atualizar
                </Button>
              </div>
              <p className="mb-3 text-xs text-muted-foreground">
                Selecione os destinos da campanha
              </p>

              <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                {loadingDestinos && (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  </div>
                )}
                {!loadingDestinos && destinos.length === 0 && (
                  <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center">
                    <p className="text-xs text-muted-foreground">
                      Nenhum destino configurado. Cadastre em Destinos.
                    </p>
                  </div>
                )}
                {destinos.map((d) => {
                  const checked = selected.has(d.id);
                  const isWa = d.tipo === "whatsapp";
                  return (
                    <label
                      key={d.id}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 transition ${
                        checked
                          ? "border-primary/40 bg-primary/5"
                          : "border-border bg-card hover:bg-muted/40"
                      }`}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleDestino(d.id)}
                      />
                      <div
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                          isWa
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-blue-500/15 text-blue-400"
                        }`}
                      >
                        {isWa ? (
                          <MessageSquare className="h-3.5 w-3.5" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <span className="flex-1 truncate text-sm font-medium text-foreground">
                        {d.nome}
                      </span>
                      {d.participantes ? (
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          {d.participantes} {isWa ? "grupos" : "destinos"}
                        </span>
                      ) : null}
                    </label>
                  );
                })}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="outline" size="sm" onClick={selecionarTodos}>
                  <CheckSquare className="mr-1 h-3.5 w-3.5" />
                  Todos
                </Button>
                <Button variant="outline" size="sm" onClick={filtrarSoWhats}>
                  <Filter className="mr-1 h-3.5 w-3.5" />
                  Só WhatsApp
                </Button>
                <Button variant="outline" size="sm" onClick={filtrarSoTg}>
                  <Filter className="mr-1 h-3.5 w-3.5" />
                  Só Telegram
                </Button>
                <Button variant="outline" size="sm" onClick={limparSelecao}>
                  <Trash2 className="mr-1 h-3.5 w-3.5" />
                  Limpar
                </Button>
              </div>
            </section>

            <section className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
              <div className="flex items-center gap-3">
                <Users className="h-5 w-5 text-primary" />
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground">Selecionados</p>
                  <p className="text-lg font-semibold text-foreground">
                    {selecionados.length}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      destinos
                    </span>
                  </p>
                </div>
                <Badge variant="secondary">{participantesEstimados}</Badge>
              </div>
            </section>
          </aside>
        </div>

        {/* Footer barra de envio */}
        <div className="sticky bottom-4 z-10 rounded-2xl border border-border bg-card/95 p-4 shadow-lg backdrop-blur">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-5 text-sm">
            <div>
              <p className="text-lg font-semibold text-foreground">{selecionados.length}</p>
              <p className="text-[11px] text-muted-foreground">Destinos selecionados</p>
            </div>
            <div>
              <p className="text-lg font-semibold text-foreground">
                {participantesEstimados.toLocaleString("pt-BR")}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Participantes estimados
              </p>
            </div>
            <div>
              <p className="text-lg font-semibold text-foreground">{creditosEstimados}</p>
              <p className="text-[11px] text-muted-foreground">
                Créditos estimados
              </p>
            </div>
            {creditos !== null && (
              <>
                <div>
                  <p className="text-lg font-semibold text-primary">
                    {creditos.toLocaleString("pt-BR")}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Créditos disponíveis
                  </p>
                </div>
                <div>
                  <p
                    className={`text-lg font-semibold ${
                      creditos - creditosEstimados < 0
                        ? "text-destructive"
                        : "text-foreground"
                    }`}
                  >
                    {Math.max(0, creditos - creditosEstimados).toLocaleString("pt-BR")}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Saldo após envio
                  </p>
                </div>
              </>
            )}
          </div>
            <Button
              onClick={handleSend}
              disabled={sending || selecionados.length === 0 || !message.trim()}
              size="lg"
              className="bg-gradient-primary shadow-glow hover:opacity-90"
            >
              {sending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Enviando...
                </>
              ) : (
                <>
                  <Send className="mr-2 h-4 w-4" />
                  Enviar Campanha
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
