import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  type Marketplace,
  type OfertaStatus,
} from "@/lib/ofertas";
import { CATEGORIAS, normalizarCategoria } from "@/lib/categorias";

export const Route = createFileRoute("/_authenticated/ofertas/editar/$id")({
  component: EditarOfertaPage,
});

const MARKETPLACES: Marketplace[] = ["Shopee", "Amazon", "Mercado Livre", "Outro"];
const STATUSES: OfertaStatus[] = ["rascunho", "na_fila", "enviada", "agendada", "arquivada"];

function authHeaders(): HeadersInit {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (typeof window !== "undefined") {
    const t = localStorage.getItem("token");
    if (t) h.Authorization = `Bearer ${t}`;
  }
  return h;
}

function EditarOfertaPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState(false);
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

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/ofertas/${id}`, { headers: authHeaders() });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const o = await res.json();
        setMarketplace((o.marketplace || "Outro") as Marketplace);
        setTitulo(o.titulo || "");
        setPrecoAntigo(o.preco_antigo || "");
        setPrecoAtual(o.preco || "");
        setCupom(o.cupom || "");
        setLinkOriginal(o.link || "");
        setLinkAfiliado(o.link_afiliado || "");
        setImagem(o.imagem || "");
        setCategoria(normalizarCategoria(o.categoria));
        setStatus((o.status || "rascunho") as OfertaStatus);
        setLoaded(true);
      } catch {
        toast.error("Oferta não encontrada");
        navigate({ to: "/ofertas" });
      }
    })();
  }, [id, navigate]);

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titulo || !precoAtual) {
      toast.error("Informe ao menos título e preço atual");
      return;
    }
    try {
      const res = await fetch(`/api/ofertas/${id}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({
          marketplace, titulo, precoAntigo, precoAtual, cupom,
          linkOriginal, linkAfiliado, imagem, categoria, status,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      toast.success("Oferta atualizada");
      navigate({ to: "/ofertas" });
    } catch (err: any) {
      toast.error(err?.message || "Falha ao salvar");
    }
  };

  if (!loaded) return null;

  return (
    <div className="relative min-h-full p-6 md:p-10 animate-fade-in">
      <div className="relative mx-auto max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight mb-6">Editar Oferta</h1>
        <form className="card-modern p-6 space-y-4" onSubmit={handleSalvar}>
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
            <Label>Título *</Label>
            <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Preço antigo</Label>
              <Input value={precoAntigo} onChange={(e) => setPrecoAntigo(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Preço atual *</Label>
              <Input value={precoAtual} onChange={(e) => setPrecoAtual(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Cupom</Label>
              <Input value={cupom} onChange={(e) => setCupom(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Link original</Label>
            <Input value={linkOriginal} onChange={(e) => setLinkOriginal(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Link afiliado</Label>
            <Input value={linkAfiliado} onChange={(e) => setLinkAfiliado(e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Imagem (URL)</Label>
              <Input value={imagem} onChange={(e) => setImagem(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Categoria</Label>
              <Select value={categoria || "Diversos"} onValueChange={(v) => setCategoria(v)}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {CATEGORIAS.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <Button type="submit" className="bg-gradient-primary shadow-glow hover:opacity-90">
              <Save className="mr-2 h-4 w-4" /> Salvar alterações
            </Button>
            <Button type="button" variant="outline" onClick={() => navigate({ to: "/ofertas" })}>
              Cancelar
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
