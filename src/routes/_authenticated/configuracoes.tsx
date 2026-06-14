import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Upload, Trash2, Link2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useSettings } from "@/lib/settings-context";
import { appSettingsApi, type AppSettings } from "@/lib/app-settings-api";
import { auth } from "@/lib/auth";
import { API_BASE_URL } from "@/services/api";

const API_CONFIG_URL = `${API_BASE_URL}/config`;

interface LinksOptimusCfg {
  ativo: boolean;
  dominio: string;
  formato: string;
  rastrearCliques: boolean;
}

const DEFAULT_LINKS_OPTIMUS: LinksOptimusCfg = {
  ativo: false,
  dominio: "https://automacao-promocoes-production.up.railway.app",
  formato: "/r",
  rastrearCliques: true,
};

interface LinkGerado {
  codigo?: string;
  marketplace?: string;
  cliques?: number;
  criadoEm?: string | number;
  ultimoClique?: string | number | null;
}

function fmtData(v: string | number | null | undefined): string {
  if (!v) return "—";
  const d = new Date(v);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR");
}

export const Route = createFileRoute("/_authenticated/configuracoes")({
  component: ConfiguracoesPage,
});

const MENU_ITEMS: Array<{ key: string; label: string }> = [
  { key: "dashboard", label: "Dashboard" },
  { key: "sessoes", label: "Sessões" },
  { key: "qrcode", label: "QR Code" },
  { key: "grupos", label: "Grupos" },
  { key: "automacao", label: "Automação" },
  { key: "campanhas", label: "Campanhas" },
  { key: "ofertas", label: "Ofertas" },
  { key: "ofertas-nova", label: "Nova Oferta" },
  { key: "fila-envio", label: "Fila de Envio" },
  { key: "integracoes", label: "Integrações" },
  { key: "configuracoes", label: "Configurações" },
];

const BUTTON_ITEMS: Array<{ key: string; label: string }> = [
  { key: "novaOferta", label: "Botão Nova Oferta" },
  { key: "enviar", label: "Botão Enviar" },
  { key: "fila", label: "Botão Fila" },
  { key: "editar", label: "Botão Editar" },
  { key: "excluir", label: "Botão Excluir" },
  { key: "testarConexao", label: "Botão Testar conexão" },
  { key: "deletarIntegracao", label: "Botão Deletar integração" },
];

function ConfiguracoesPage() {
  const { settings, loading, save, reload } = useSettings();
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);

  // ===== Links Optimus (backend /config) =====
  const [linksOptimus, setLinksOptimus] = useState<LinksOptimusCfg>(DEFAULT_LINKS_OPTIMUS);
  const [fullConfig, setFullConfig] = useState<Record<string, any>>({});
  const [loadingLinks, setLoadingLinks] = useState(true);
  const [savingLinks, setSavingLinks] = useState(false);

  const authHdrs = useCallback((): Record<string, string> => {
    const t = auth.getToken();
    return t ? { Authorization: `Bearer ${t}` } : {};
  }, []);

  const reloadConfig = useCallback(async () => {
    try {
      const res = await fetch(API_CONFIG_URL, { headers: authHdrs(), cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const cfg = data?.config ?? data ?? {};
      setFullConfig(cfg);
      const lo = cfg.linksOptimus ?? {};
      setLinksOptimus({
        ativo: Boolean(lo.ativo),
        dominio: typeof lo.dominio === "string" && lo.dominio ? lo.dominio : DEFAULT_LINKS_OPTIMUS.dominio,
        formato: typeof lo.formato === "string" && lo.formato ? lo.formato : DEFAULT_LINKS_OPTIMUS.formato,
        rastrearCliques: lo.rastrearCliques !== false,
      });
    } catch {
      /* mantém defaults */
    } finally {
      setLoadingLinks(false);
    }
  }, [authHdrs]);

  useEffect(() => {
    reloadConfig();
  }, [reloadConfig]);

  const setLO = <K extends keyof LinksOptimusCfg>(k: K, v: LinksOptimusCfg[K]) =>
    setLinksOptimus((d) => ({ ...d, [k]: v }));

  async function handleSaveLinksOptimus() {
    setSavingLinks(true);
    try {
      const payload = { ...fullConfig, linksOptimus: { ...linksOptimus } };
      const res = await fetch(API_CONFIG_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHdrs() },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(await res.text().catch(() => "Erro"));
      toast.success("Links Optimus salvo");
      await reloadConfig();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar Links Optimus");
    } finally {
      setSavingLinks(false);
    }
  }

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) =>
    setDraft((d) => ({ ...d, [k]: v }));

  const toggleMenu = (key: string, val: boolean) =>
    setDraft((d) => ({ ...d, menus: { ...d.menus, [key]: val } }));
  const toggleButton = (key: string, val: boolean) =>
    setDraft((d) => ({ ...d, buttons: { ...d.buttons, [key]: val } }));

  async function handleUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    kind: "logo-full" | "logo-icon" | "favicon",
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(kind);
    try {
      const url = await appSettingsApi.uploadFile(file, kind);
      const field =
        kind === "logo-full" ? "logoFullUrl" :
        kind === "logo-icon" ? "logoIconUrl" : "faviconUrl";
      const next = { ...draft, [field]: url };
      setDraft(next);
      // Persistir imediatamente para sobreviver a deploy / outros dispositivos
      await save({ [field]: url } as Partial<AppSettings>);
      toast.success("Imagem enviada e salva");
    } catch (err: any) {
      toast.error(err?.message || "Erro no upload");
    } finally {
      setUploading(null);
      e.target.value = "";
    }
  }

  async function handleRemoveImage(kind: "logo-full" | "logo-icon" | "favicon") {
    const field =
      kind === "logo-full" ? "logoFullUrl" :
      kind === "logo-icon" ? "logoIconUrl" : "faviconUrl";
    setDraft((d) => ({ ...d, [field]: "" }));
    try {
      await save({ [field]: "" } as Partial<AppSettings>);
      toast.success("Imagem removida");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao remover");
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      await save(draft);
      toast.success("Configurações salvas");
      await reload();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="container max-w-4xl py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Configurações</h1>
        <p className="text-sm text-muted-foreground">
          Aparência e recursos do sistema. Personalize sem precisar editar código.
        </p>
      </div>

      <Card>
        <CardHeader><CardTitle>Identidade visual</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Nome do projeto</Label>
              <Input value={draft.projectName} onChange={(e) => set("projectName", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Texto do botão principal</Label>
              <Input value={draft.primaryButtonText} onChange={(e) => set("primaryButtonText", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Cor principal</Label>
              <div className="flex gap-2">
                <Input type="color" value={draft.primaryColor} onChange={(e) => set("primaryColor", e.target.value)} className="h-9 w-16 p-1" />
                <Input value={draft.primaryColor} onChange={(e) => set("primaryColor", e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Cor secundária</Label>
              <div className="flex gap-2">
                <Input type="color" value={draft.secondaryColor} onChange={(e) => set("secondaryColor", e.target.value)} className="h-9 w-16 p-1" />
                <Input value={draft.secondaryColor} onChange={(e) => set("secondaryColor", e.target.value)} />
              </div>
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label>Banner/aviso no topo</Label>
              <Input value={draft.topBanner} onChange={(e) => set("topBanner", e.target.value)} placeholder="Ex.: Manutenção programada às 22h" />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label>Texto do rodapé</Label>
              <Input value={draft.footerText} onChange={(e) => set("footerText", e.target.value)} />
            </div>
            <div className="md:col-span-2 flex items-center justify-between rounded-md border border-border px-3 py-2">
              <div>
                <Label className="cursor-pointer">Mostrar título na tela inicial</Label>
                <p className="text-xs text-muted-foreground">Exibe o nome do projeto abaixo da logo no login.</p>
              </div>
              <Switch
                checked={draft.showTitleOnLogin}
                onCheckedChange={(v) => set("showTitleOnLogin", v)}
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3 pt-2">
            <UploadField label="Logo completa" url={draft.logoFullUrl} kind="logo-full" uploading={uploading} onChange={handleUpload} onRemove={handleRemoveImage} />
            <UploadField label="Logo reduzida / ícone" url={draft.logoIconUrl} kind="logo-icon" uploading={uploading} onChange={handleUpload} onRemove={handleRemoveImage} />
            <UploadField label="Favicon" url={draft.faviconUrl} kind="favicon" uploading={uploading} onChange={handleUpload} onRemove={handleRemoveImage} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Recursos do sistema — Menus</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {MENU_ITEMS.map((m) => (
            <div key={m.key} className="flex items-center justify-between rounded-md border border-border px-3 py-2">
              <Label className="cursor-pointer">{m.label}</Label>
              <Switch
                checked={draft.menus[m.key] !== false}
                onCheckedChange={(v) => toggleMenu(m.key, v)}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Recursos do sistema — Botões</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {BUTTON_ITEMS.map((b) => (
            <div key={b.key} className="flex items-center justify-between rounded-md border border-border px-3 py-2">
              <Label className="cursor-pointer">{b.label}</Label>
              <Switch
                checked={draft.buttons[b.key] !== false}
                onCheckedChange={(v) => toggleButton(b.key, v)}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link2 className="h-4 w-4" />
            Links Optimus
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Quando ativado, o sistema usa links próprios como <code>/r/abc123</code>. Quando desativado, usa o link afiliado original.
          </p>

          <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
            <div>
              <Label className="cursor-pointer">Usar Links Optimus</Label>
              <p className="text-xs text-muted-foreground">Substitui o link afiliado por um link próprio.</p>
            </div>
            <Switch
              checked={linksOptimus.ativo}
              onCheckedChange={(v) => setLO("ativo", v)}
              disabled={loadingLinks}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Domínio dos links</Label>
              <Input
                value={linksOptimus.dominio}
                onChange={(e) => setLO("dominio", e.target.value)}
                placeholder="https://seu-dominio.com"
                disabled={loadingLinks}
              />
            </div>
            <div className="space-y-2">
              <Label>Formato do link</Label>
              <Input
                value={linksOptimus.formato}
                onChange={(e) => setLO("formato", e.target.value)}
                placeholder="/r"
                disabled={loadingLinks}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
            <div>
              <Label className="cursor-pointer">Rastrear cliques</Label>
              <p className="text-xs text-muted-foreground">Registra cliques nos links gerados.</p>
            </div>
            <Switch
              checked={linksOptimus.rastrearCliques}
              onCheckedChange={(v) => setLO("rastrearCliques", v)}
              disabled={loadingLinks}
            />
          </div>

          <div className="flex justify-end">
            <Button onClick={handleSaveLinksOptimus} disabled={savingLinks || loadingLinks}>
              {savingLinks ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Salvar Links Optimus
            </Button>
          </div>

          {(() => {
            const linksGerados: LinkGerado[] = Array.isArray(fullConfig?.linksGerados)
              ? (fullConfig.linksGerados as LinkGerado[])
              : [];
            const total = linksGerados.length;
            const totalCliques = linksGerados.reduce(
              (acc, l) => acc + (Number(l?.cliques) || 0),
              0,
            );
            const ultimoClique = linksGerados.reduce<number | null>((acc, l) => {
              if (!l?.ultimoClique) return acc;
              const t = new Date(l.ultimoClique).getTime();
              if (isNaN(t)) return acc;
              return acc === null || t > acc ? t : acc;
            }, null);
            const ultimos = [...linksGerados]
              .sort((a, b) => {
                const ta = a?.criadoEm ? new Date(a.criadoEm).getTime() : 0;
                const tb = b?.criadoEm ? new Date(b.criadoEm).getTime() : 0;
                return tb - ta;
              })
              .slice(0, 10);
            const base = `${linksOptimus.dominio || ""}${linksOptimus.formato || ""}`;

            return (
              <div className="space-y-3 pt-2 border-t border-border">
                <h3 className="text-sm font-semibold">Estatísticas dos Links</h3>

                <div className="grid gap-3 md:grid-cols-3">
                  <div className="rounded-md border border-border px-3 py-2">
                    <p className="text-xs text-muted-foreground">Total de links gerados</p>
                    <p className="text-lg font-semibold">{total}</p>
                  </div>
                  <div className="rounded-md border border-border px-3 py-2">
                    <p className="text-xs text-muted-foreground">Total de cliques</p>
                    <p className="text-lg font-semibold">{totalCliques}</p>
                  </div>
                  <div className="rounded-md border border-border px-3 py-2">
                    <p className="text-xs text-muted-foreground">Último clique</p>
                    <p className="text-sm font-medium">{fmtData(ultimoClique)}</p>
                  </div>
                </div>

                <div className="rounded-md border border-border overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/40 text-muted-foreground">
                        <tr>
                          <th className="text-left px-3 py-2 font-medium">Link</th>
                          <th className="text-left px-3 py-2 font-medium">Marketplace</th>
                          <th className="text-right px-3 py-2 font-medium">Cliques</th>
                          <th className="text-left px-3 py-2 font-medium">Criado em</th>
                          <th className="text-left px-3 py-2 font-medium">Último clique</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ultimos.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-3 py-4 text-center text-muted-foreground">
                              Nenhum link gerado ainda.
                            </td>
                          </tr>
                        ) : (
                          ultimos.map((l, i) => {
                            const codigo = l?.codigo || "";
                            const url = codigo ? `${base}/${codigo}` : "—";
                            return (
                              <tr key={`${codigo}-${i}`} className="border-t border-border">
                                <td className="px-3 py-2">
                                  {codigo ? (
                                    <a
                                      href={url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-primary hover:underline break-all"
                                      title={url}
                                    >
                                      {codigo}
                                    </a>
                                  ) : (
                                    "—"
                                  )}
                                </td>
                                <td className="px-3 py-2">{l?.marketplace || "—"}</td>
                                <td className="px-3 py-2 text-right">{Number(l?.cliques) || 0}</td>
                                <td className="px-3 py-2">{fmtData(l?.criadoEm)}</td>
                                <td className="px-3 py-2">{fmtData(l?.ultimoClique)}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}
        </CardContent>
      </Card>



      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => setDraft(settings)} disabled={saving}>Descartar</Button>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
          Salvar configurações
        </Button>
      </div>
    </div>
  );
}

function UploadField({
  label, url, kind, uploading, onChange, onRemove,
}: {
  label: string;
  url: string;
  kind: "logo-full" | "logo-icon" | "favicon";
  uploading: string | null;
  onChange: (e: React.ChangeEvent<HTMLInputElement>, kind: "logo-full" | "logo-icon" | "favicon") => void;
  onRemove: (kind: "logo-full" | "logo-icon" | "favicon") => void;
}) {
  const isUp = uploading === kind;
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="relative flex h-24 items-center justify-center rounded-md border border-dashed border-border bg-muted/40">
        {url ? (
          <>
            <img src={url} alt="" className="max-h-20 object-contain" />
            <button
              type="button"
              onClick={() => onRemove(kind)}
              className="absolute top-1 right-1 rounded-md bg-background/80 p-1 text-destructive hover:bg-destructive hover:text-destructive-foreground"
              title="Remover imagem"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </>
        ) : (
          <span className="text-xs text-muted-foreground">sem imagem</span>
        )}
      </div>
      <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-muted">
        {isUp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        <span>{isUp ? "Enviando..." : url ? "Trocar imagem" : "Enviar imagem"}</span>
        <input type="file" accept="image/*" hidden onChange={(e) => onChange(e, kind)} />
      </label>
    </div>
  );
}
