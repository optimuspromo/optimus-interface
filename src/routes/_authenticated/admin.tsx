import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ShieldCheck,
  Users,
  Package,
  RefreshCw,
  Loader2,
  Search,
  Pencil,
  Plus,
  Save,
  Mail,
  Coins,
  Crown,
  Lock,
  CheckCircle2,
  XCircle,
  ShoppingBag,
  Sparkles,
  BarChart3,
  Link2,
  AlertCircle,
  Trash2,
  Megaphone,
  Bot,
  FileText,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import { auth } from "@/lib/auth";
import { API_BASE_URL } from "@/services/api";
import { getUsuarioInfoSync, PLANO_LABEL } from "@/lib/usuario";

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminMasterPage,
});

// ============= Tipos =============
type PlanoNome = "free" | "pro" | "premium" | "admin" | string;
type Papel = "user" | "admin_master" | string;

interface Usuario {
  id?: string;
  _id?: string;
  user?: string;
  username?: string;
  nome?: string;
  email?: string;
  plano?: PlanoNome;
  papel?: Papel;
  role?: Papel;
  creditos?: number;
  credits?: number;
  ativo?: boolean;
  active?: boolean;
  status?: string;
}

interface PlanoLimites {
  sessoes?: number;
  destinos?: number;
  enviosDia?: number;
  creditos?: number;
}
interface PlanoRecursos {
  linkOptimus?: boolean;
  analytics?: boolean;
  cupomInteligente?: boolean;
  campanhas?: boolean;
  mensageiro?: boolean;
  templatePersonalizado?: boolean;
}
interface Plano {
  nome: string;
  marketplaces?: string[];
  limites?: PlanoLimites;
  recursos?: PlanoRecursos;
}

const MARKETPLACES_PADRAO = [
  "shopee",
  "amazon",
  "mercadolivre",
  "aliexpress",
  "magalu",
  "awin",
  "kabum",
];

function planoVazio(): Plano {
  return {
    nome: "",
    marketplaces: [],
    limites: { sessoes: 1, destinos: 1, enviosDia: 50, creditos: 0 },
    recursos: { linkOptimus: false, analytics: false, cupomInteligente: false, campanhas: false, mensageiro: false, templatePersonalizado: false },
  };
}

// ============= Helpers =============
function uid(u: Usuario): string {
  return String(u.id ?? u._id ?? u.user ?? u.email ?? u.username ?? Math.random());
}
function uName(u: Usuario): string {
  return String(u.nome ?? u.username ?? u.user ?? u.email ?? "—");
}
function uEmail(u: Usuario): string {
  return String(u.email ?? "—");
}
function uPlano(u: Usuario): PlanoNome {
  return (u.plano ?? "free") as PlanoNome;
}
function uPapel(u: Usuario): Papel {
  return (u.papel ?? u.role ?? "user") as Papel;
}
function uCreditos(u: Usuario): number {
  return Number(u.creditos ?? u.credits ?? 0);
}
function uAtivo(u: Usuario): boolean {
  if (typeof u.ativo === "boolean") return u.ativo;
  if (typeof u.active === "boolean") return u.active;
  if (typeof u.status === "string")
    return ["ativo", "active", "enabled", "on"].includes(u.status.toLowerCase());
  return true;
}

// ============= Page =============
function AdminMasterPage() {
  const usuario = useMemo(() => getUsuarioInfoSync(), []);

  if (!usuario.isAdminMaster) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/15 text-destructive">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-semibold">Acesso restrito</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          Esta área é exclusiva para usuários com papel{" "}
          <code className="rounded bg-muted px-1 py-0.5 text-xs">admin_master</code>.
        </p>
        <Button asChild variant="outline" size="sm">
          <Link to="/dashboard">Voltar ao Dashboard</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="relative min-h-full p-4 sm:p-6 md:p-10 animate-fade-in">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-glow" />

      <div className="relative mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              Admin Master
            </div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Gestão de usuários & planos
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Controle de quem usa o Optimus e o que cada plano libera.
            </p>
          </div>
          <Badge variant="outline" className="gap-1">
            <Crown className="h-3 w-3" /> {PLANO_LABEL.admin}
          </Badge>
        </header>

        <Tabs defaultValue="usuarios" className="w-full">
          <TabsList className="grid w-full grid-cols-2 sm:w-auto">
            <TabsTrigger value="usuarios" className="gap-1.5">
              <Users className="h-4 w-4" /> Usuários
            </TabsTrigger>
            <TabsTrigger value="planos" className="gap-1.5">
              <Package className="h-4 w-4" /> Planos
            </TabsTrigger>
          </TabsList>

          <TabsContent value="usuarios" className="mt-4">
            <UsuariosSection />
          </TabsContent>

          <TabsContent value="planos" className="mt-4">
            <PlanosSection />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

// ============= USUÁRIOS =============
function UsuariosSection() {
  const usuarioAtual = useMemo(() => getUsuarioInfoSync(), []);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busca, setBusca] = useState("");
  const [editing, setEditing] = useState<Usuario | null>(null);
  const [creating, setCreating] = useState(false);

  const authHdrs = useCallback((): Record<string, string> => {
    const t = auth.getToken();
    return t ? { Authorization: `Bearer ${t}` } : {};
  }, []);

  const fetchUsuarios = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE_URL}/admin/usuarios`, {
        headers: authHdrs(),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json().catch(() => null);
      const list: Usuario[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.usuarios)
          ? data.usuarios
          : Array.isArray(data?.users)
            ? data.users
            : [];
      setUsuarios(list);
    } catch (err: any) {
      setError(err?.message || "Erro ao listar usuários");
    } finally {
      setLoading(false);
    }
  }, [authHdrs]);

  useEffect(() => {
    fetchUsuarios();
  }, [fetchUsuarios]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return usuarios;
    return usuarios.filter(
      (u) =>
        uName(u).toLowerCase().includes(q) ||
        uEmail(u).toLowerCase().includes(q) ||
        String(uPlano(u)).toLowerCase().includes(q),
    );
  }, [usuarios, busca]);

  const isSelf = useCallback(
    (u: Usuario): boolean => {
      const me = String(usuarioAtual.username ?? "").toLowerCase();
      if (!me) return false;
      return (
        me === String(u.username ?? "").toLowerCase() ||
        me === String(u.user ?? "").toLowerCase() ||
        me === String(u.email ?? "").toLowerCase() ||
        me === String(u.nome ?? "").toLowerCase()
      );
    },
    [usuarioAtual.username],
  );

  const salvarUsuario = async (u: Usuario) => {
    const isCreate = creating;
    const id = uid(u);
    const url = isCreate
      ? `${API_BASE_URL}/admin/usuarios`
      : `${API_BASE_URL}/admin/usuarios/${encodeURIComponent(id)}`;
    const method = isCreate ? "POST" : "PUT";
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", ...authHdrs() },
        body: JSON.stringify(u),
      });
      if (!res.ok) throw new Error(await res.text().catch(() => "Erro"));
      toast.success(isCreate ? "Usuário criado" : "Usuário atualizado");
      setEditing(null);
      setCreating(false);
      fetchUsuarios();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar");
    }
  };

  const excluirUsuario = async (u: Usuario) => {
    if (isSelf(u)) {
      toast.error("Você não pode excluir a si mesmo.");
      return;
    }
    if (!confirm(`Excluir usuário "${uName(u)}"? Esta ação não pode ser desfeita.`)) {
      return;
    }
    const id = uid(u);
    // Remoção otimista para feedback imediato.
    setUsuarios((prev) => prev.filter((x) => uid(x) !== id));
    try {
      const res = await fetch(
        `${API_BASE_URL}/admin/usuarios/${encodeURIComponent(id)}`,
        { method: "DELETE", headers: authHdrs() },
      );
      if (!res.ok && res.status !== 404) {
        throw new Error(await res.text().catch(() => `HTTP ${res.status}`));
      }
      toast.success(`Usuário "${uName(u)}" excluído`);
      fetchUsuarios();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao excluir usuário");
      fetchUsuarios();
    }
  };

  return (
    <Card className="overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar nome, email ou plano..."
            className="pl-8"
          />
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={fetchUsuarios}
          aria-label="Atualizar"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
          />
        </Button>
        <Button
          size="sm"
          className="bg-gradient-primary shadow-glow"
          onClick={() => {
            setCreating(true);
            setEditing({
              nome: "",
              email: "",
              plano: "free",
              papel: "user",
              creditos: 0,
              ativo: true,
            });
          }}
        >
          <Plus className="mr-1 h-4 w-4" /> Novo
        </Button>
      </div>

      {error && (
        <div className="m-3 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando usuários...
        </div>
      ) : filtrados.length === 0 ? (
        <div className="py-10 text-center text-sm text-muted-foreground">
          Nenhum usuário encontrado.
        </div>
      ) : (
        <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtrados.map((u) => (
            <UsuarioCard
              key={uid(u)}
              usuario={u}
              onEdit={() => setEditing(u)}
              onDelete={() => excluirUsuario(u)}
              canDelete={!isSelf(u)}
            />
          ))}
        </div>
      )}

      {/* Drawer edição */}
      <UsuarioEditDrawer
        open={!!editing}
        usuario={editing}
        creating={creating}
        onClose={() => {
          setEditing(null);
          setCreating(false);
        }}
        onSave={salvarUsuario}
      />
    </Card>
  );
}

function UsuarioCard({
  usuario,
  onEdit,
  onDelete,
  canDelete,
}: {
  usuario: Usuario;
  onEdit: () => void;
  onDelete: () => void;
  canDelete: boolean;
}) {
  const ativo = uAtivo(usuario);
  const papel = uPapel(usuario);
  const isAdmin = /admin/i.test(papel);

  return (
    <div className="group flex flex-col gap-3 rounded-lg border border-border bg-card p-3 transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-semibold">{uName(usuario)}</p>
            {isAdmin && (
              <Crown className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="Admin" />
            )}
          </div>
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
            <Mail className="h-3 w-3 shrink-0" /> {uEmail(usuario)}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
            ativo
              ? "bg-success/15 text-success"
              : "bg-muted text-muted-foreground"
          }`}
        >
          {ativo ? (
            <CheckCircle2 className="h-3 w-3" />
          ) : (
            <XCircle className="h-3 w-3" />
          )}
          {ativo ? "Ativo" : "Inativo"}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Badge variant="secondary" className="text-[10px] capitalize">
          {String(uPlano(usuario))}
        </Badge>
        <Badge variant="outline" className="text-[10px]">
          {papel}
        </Badge>
        <Badge variant="outline" className="gap-1 text-[10px]">
          <Coins className="h-3 w-3" /> {uCreditos(usuario)}
        </Badge>
      </div>

      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onEdit}
          className="flex-1 justify-center"
        >
          <Pencil className="mr-1.5 h-3.5 w-3.5" /> Editar
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={onDelete}
          disabled={!canDelete}
          title={canDelete ? "Excluir usuário" : "Você não pode excluir a si mesmo"}
          className="text-destructive hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
          aria-label="Excluir usuário"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function UsuarioEditDrawer({
  open,
  usuario,
  creating,
  onClose,
  onSave,
}: {
  open: boolean;
  usuario: Usuario | null;
  creating: boolean;
  onClose: () => void;
  onSave: (u: Usuario) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Usuario | null>(usuario);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(usuario);
  }, [usuario]);

  if (!draft) return null;

  const set = <K extends keyof Usuario>(k: K, v: Usuario[K]) =>
    setDraft((d) => (d ? { ...d, [k]: v } : d));

  const handle = async () => {
    const nome = String(draft.nome ?? draft.username ?? "").trim();
    const email = String(draft.email ?? "").trim();
    const senha = String((draft as any).senha ?? "").trim();
    if (!nome) return toast.error("Nome é obrigatório");
    if (!email) return toast.error("Email é obrigatório");
    if (creating && !senha) return toast.error("Senha é obrigatória");
    setSaving(true);
    await onSave(draft);
    setSaving(false);
  };

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="bottom"
        className="max-h-[92vh] overflow-y-auto sm:max-w-lg sm:mx-auto sm:rounded-t-2xl"
      >
        <SheetHeader className="text-left">
          <SheetTitle>
            {creating ? "Novo usuário" : `Editar ${uName(draft)}`}
          </SheetTitle>
          <SheetDescription>
            {creating
              ? "Será enviado para POST /admin/usuarios."
              : "Será enviado para PUT /admin/usuarios/:id."}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4 py-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="nome">Nome</Label>
              <Input
                id="nome"
                value={draft.nome ?? draft.username ?? ""}
                onChange={(e) => set("nome", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={draft.email ?? ""}
                onChange={(e) => set("email", e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Plano</Label>
              <Select
                value={String(uPlano(draft))}
                onValueChange={(v) => set("plano", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="free">Free</SelectItem>
                  <SelectItem value="pro">Pro</SelectItem>
                  <SelectItem value="premium">Premium</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Papel</Label>
              <Select
                value={String(uPapel(draft))}
                onValueChange={(v) => set("papel", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">user</SelectItem>
                  <SelectItem value="admin_master">admin_master</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="creds">Créditos</Label>
            <Input
              id="creds"
              type="number"
              min={0}
              value={uCreditos(draft)}
              onChange={(e) => set("creditos", Number(e.target.value) || 0)}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 p-3">
            <div>
              <p className="text-sm font-medium">Usuário ativo</p>
              <p className="text-xs text-muted-foreground">
                Inativos não conseguem fazer login.
              </p>
            </div>
            <Switch
              checked={uAtivo(draft)}
              onCheckedChange={(v) => set("ativo", v)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="senha">
              Senha {creating ? <span className="text-destructive">*</span> : <span className="text-xs text-muted-foreground">(deixe em branco para manter)</span>}
            </Label>
            <Input
              id="senha"
              type="password"
              placeholder={creating ? "senha inicial" : "nova senha (opcional)"}
              value={(draft as any).senha ?? ""}
              onChange={(e) =>
                setDraft((d) =>
                  d ? ({ ...d, senha: e.target.value } as any) : d,
                )
              }
            />
          </div>
        </div>

        <SheetFooter className="flex-row gap-2">
          <Button
            variant="outline"
            className="flex-1"
            onClick={onClose}
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button
            className="flex-1 bg-gradient-primary shadow-glow"
            onClick={handle}
            disabled={saving}
          >
            {saving ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-4 w-4" />
            )}
            Salvar
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

// ============= PLANOS =============
function PlanosSection() {
  const [planos, setPlanos] = useState<Plano[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Plano | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteSupported, setDeleteSupported] = useState(true);

  const authHdrs = useCallback((): Record<string, string> => {
    const t = auth.getToken();
    return t ? { Authorization: `Bearer ${t}` } : {};
  }, []);

  const fetchPlanos = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE_URL}/admin/planos`, {
        headers: authHdrs(),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json().catch(() => null);
      const list: Plano[] = Array.isArray(data?.lista)
        ? data.lista
        : Array.isArray(data)
          ? data
          : Array.isArray(data?.planos)
            ? data.planos
            : Array.isArray(data?.plans)
              ? data.plans
              : [];
      setPlanos(list);
    } catch (err: any) {
      setError(err?.message || "Erro ao carregar planos");
      setPlanos([]);
    } finally {
      setLoading(false);
    }
  }, [authHdrs]);

  useEffect(() => {
    fetchPlanos();
  }, [fetchPlanos]);

  const salvar = async (p: Plano) => {
    if (!String(p.nome ?? "").trim()) {
      toast.error("Nome do plano é obrigatório");
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/admin/planos`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHdrs() },
        body: JSON.stringify(p),
      });
      if (!res.ok) throw new Error(await res.text().catch(() => "Erro"));
      toast.success(`Plano "${p.nome}" salvo`);
      setEditing(null);
      setCreating(false);
      window.dispatchEvent(new CustomEvent("optimus:planos-atualizados"));
      fetchPlanos();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar plano");
    }
  };

  const excluir = async (p: Plano) => {
    if (!confirm(`Excluir plano "${p.nome}"?`)) return;
    try {
      const res = await fetch(
        `${API_BASE_URL}/admin/planos/${encodeURIComponent(p.nome)}`,
        { method: "DELETE", headers: authHdrs() },
      );
      if (res.status === 404 || res.status === 405) {
        setDeleteSupported(false);
        toast.warning("Endpoint DELETE /admin/planos/:nome não disponível no backend");
        return;
      }
      if (!res.ok) throw new Error(await res.text().catch(() => "Erro"));
      toast.success(`Plano "${p.nome}" excluído`);
      fetchPlanos();
    } catch (err: any) {
      toast.error(err?.message || "Erro ao excluir plano");
    }
  };

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3">
        <div>
          <h2 className="text-sm font-semibold">Planos disponíveis</h2>
          <p className="text-xs text-muted-foreground">
            Limites, marketplaces liberados, créditos mensais e recursos.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={fetchPlanos}
            aria-label="Atualizar"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button
            size="sm"
            className="bg-gradient-primary shadow-glow"
            onClick={() => {
              setCreating(true);
              setEditing(planoVazio());
            }}
          >
            <Plus className="mr-1 h-4 w-4" /> Novo plano
          </Button>
        </div>
      </div>

      {error && (
        <div className="m-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-400">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {!deleteSupported && (
        <div className="m-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-400">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Backend ainda não expõe <code>DELETE /admin/planos/:nome</code>. Botão de
            exclusão fica visível mas inativo até o endpoint existir.
          </p>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
        </div>
      ) : planos.length === 0 ? (
        <div className="py-10 text-center text-sm text-muted-foreground">
          Nenhum plano cadastrado. Clique em "Novo plano".
        </div>
      ) : (
        <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
          {planos.map((p) => (
            <PlanoCard
              key={p.nome}
              plano={p}
              onEdit={() => {
                setCreating(false);
                setEditing(p);
              }}
              onDelete={() => excluir(p)}
            />
          ))}
        </div>
      )}

      <PlanoEditDrawer
        open={!!editing}
        plano={editing}
        creating={creating}
        onClose={() => {
          setEditing(null);
          setCreating(false);
        }}
        onSave={salvar}
      />
    </Card>
  );
}

function PlanoCard({
  plano,
  onEdit,
  onDelete,
}: {
  plano: Plano;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const limites = plano.limites ?? {};
  const recursos = plano.recursos ?? {};
  const marketplaces = Array.isArray(plano.marketplaces) ? plano.marketplaces : [];

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3 transition-shadow hover:shadow-md">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Package className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold capitalize">{plano.nome}</p>
            <p className="text-[11px] text-muted-foreground">
              {marketplaces.length} marketplace{marketplaces.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>
        {/admin/i.test(plano.nome) && (
          <Badge variant="outline" className="gap-1 text-[10px]">
            <Crown className="h-3 w-3" /> Master
          </Badge>
        )}
      </div>

      {/* Limites — mostra exatamente o que veio do backend (aceita variações de chave) */}
      <div className="grid grid-cols-2 gap-1.5">
        <Limite label="Sessões" value={pickNum(limites, ["sessoes", "sessions"])} />
        <Limite label="Destinos" value={pickNum(limites, ["destinos", "destinations"])} />
        <Limite
          label="Envios/dia"
          value={pickNum(limites, ["enviosDia", "enviosPorDia", "envios_por_dia", "envios"])}
        />
        <Limite
          label="Créditos/mês"
          value={pickNum(
            { ...limites, ...(plano as any) },
            ["creditos", "creditosMensais", "creditos_mensais", "creditsMonthly"],
          )}
        />
      </div>

      {/* Marketplaces liberados — apenas os salvos no plano */}
      <div className="flex flex-wrap gap-1">
        {marketplaces.length === 0 ? (
          <span className="text-[10px] text-muted-foreground">
            Nenhum marketplace liberado
          </span>
        ) : (
          marketplaces.map((m) => (
            <span
              key={m}
              className="inline-flex items-center gap-0.5 rounded-full border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[10px] capitalize text-primary"
            >
              <ShoppingBag className="h-2.5 w-2.5" /> {m}
            </span>
          ))
        )}
      </div>

      {/* Recursos */}
      <div className="flex flex-wrap gap-1.5 text-[10px]">
        <Recurso ok={recursos.linkOptimus} label="Link Optimus" icon={Link2} />
        <Recurso ok={recursos.analytics} label="Analytics" icon={BarChart3} />
        <Recurso ok={recursos.cupomInteligente} label="Cupom IA" icon={Sparkles} />
        <Recurso ok={recursos.campanhas} label="Campanhas" icon={Megaphone} />
        <Recurso ok={recursos.mensageiro} label="Mensageiro" icon={Bot} />
        <Recurso ok={recursos.templatePersonalizado} label="Template Personalizado" icon={FileText} />
      </div>

      <Separator />

      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="flex-1" onClick={onEdit}>
          <Pencil className="mr-1.5 h-3.5 w-3.5" /> Editar
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={onDelete}
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          aria-label="Excluir plano"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function pickNum(obj: any, keys: string[]): number | undefined {
  if (!obj) return undefined;
  for (const k of keys) {
    const v = obj[k];
    if (v === null || v === undefined || v === "") continue;
    const n = typeof v === "number" ? v : Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function Limite({ label, value }: { label: string; value?: number }) {
  // Mostra exatamente o valor do backend.
  // - número (inclusive 0): exibe como tal
  // - undefined/null/NaN: "—" (não definido) em vez de "∞"
  const display =
    typeof value === "number" && Number.isFinite(value) ? value : "—";
  return (
    <div className="rounded-md border border-border bg-muted/30 p-2 text-center">
      <p className="text-[9px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="text-sm font-semibold">{display}</p>
    </div>
  );
}

function Recurso({
  ok,
  label,
  icon: Icon,
}: {
  ok?: boolean;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
        ok
          ? "bg-success/15 text-success"
          : "bg-muted text-muted-foreground/60"
      }`}
    >
      <Icon className="h-2.5 w-2.5" />
      {label}
      {ok ? (
        <CheckCircle2 className="h-2.5 w-2.5" />
      ) : (
        <XCircle className="h-2.5 w-2.5 opacity-60" />
      )}
    </span>
  );
}

function PlanoEditDrawer({
  open,
  plano,
  creating,
  onClose,
  onSave,
}: {
  open: boolean;
  plano: Plano | null;
  creating: boolean;
  onClose: () => void;
  onSave: (p: Plano) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Plano | null>(plano);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(plano);
  }, [plano]);

  if (!draft) return null;

  const setLim = <K extends keyof PlanoLimites>(k: K, v: PlanoLimites[K]) =>
    setDraft((d) =>
      d ? { ...d, limites: { ...(d.limites ?? {}), [k]: v } } : d,
    );
  const setRec = <K extends keyof PlanoRecursos>(k: K, v: PlanoRecursos[K]) =>
    setDraft((d) =>
      d ? { ...d, recursos: { ...(d.recursos ?? {}), [k]: v } } : d,
    );
  const toggleMkt = (m: string) =>
    setDraft((d) => {
      if (!d) return d;
      const list = d.marketplaces ?? [];
      return {
        ...d,
        marketplaces: list.includes(m)
          ? list.filter((x) => x !== m)
          : [...list, m],
      };
    });

  const handle = async () => {
    setSaving(true);
    await onSave(draft);
    setSaving(false);
  };

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="bottom"
        className="max-h-[92vh] overflow-y-auto sm:max-w-xl sm:mx-auto sm:rounded-t-2xl"
      >
        <SheetHeader className="text-left">
          <SheetTitle className="capitalize">
            {creating ? "Novo plano" : `Editar plano: ${draft.nome}`}
          </SheetTitle>
          <SheetDescription>
            Enviado para <code className="text-xs">POST /admin/planos</code>.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 py-4">
          {/* Nome */}
          <div className="space-y-1.5">
            <Label htmlFor="plano-nome">Nome do plano</Label>
            <Input
              id="plano-nome"
              value={draft.nome}
              placeholder="ex: free, pro, premium"
              disabled={!creating}
              onChange={(e) =>
                setDraft((d) => (d ? { ...d, nome: e.target.value } : d))
              }
            />
            {!creating && (
              <p className="text-[11px] text-muted-foreground">
                O nome é a chave do plano e não pode ser alterado depois de criado.
              </p>
            )}
          </div>

          {/* Limites */}
          <section className="space-y-2">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">
              Limites
            </Label>
            <div className="grid gap-2 sm:grid-cols-2">
              <NumberField
                label="Sessões"
                value={draft.limites?.sessoes}
                onChange={(v) => setLim("sessoes", v)}
              />
              <NumberField
                label="Destinos"
                value={draft.limites?.destinos}
                onChange={(v) => setLim("destinos", v)}
              />
              <NumberField
                label="Envios/dia"
                value={draft.limites?.enviosDia}
                onChange={(v) => setLim("enviosDia", v)}
              />
              <NumberField
                label="Créditos/mês"
                value={draft.limites?.creditos}
                onChange={(v) => setLim("creditos", v)}
              />

            </div>
          </section>

          {/* Marketplaces */}
          <section className="space-y-2">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">
              Marketplaces liberados
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {Array.from(
                new Set([
                  ...MARKETPLACES_PADRAO,
                  ...((draft.marketplaces ?? []) as string[]),
                ]),
              ).map((m) => {
                const active = (draft.marketplaces ?? []).includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMkt(m)}
                    className={`rounded-full border px-3 py-1 text-xs capitalize transition-colors ${
                      active
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-border bg-background text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Recursos */}
          <section className="space-y-2">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">
              Recursos
            </Label>
            <div className="space-y-2">
              <RecursoToggle
                icon={Link2}
                label="Link Optimus"
                desc="Encurtador e rastreamento de cliques."
                checked={!!draft.recursos?.linkOptimus}
                onChange={(v) => setRec("linkOptimus", v)}
              />
              <RecursoToggle
                icon={BarChart3}
                label="Analytics"
                desc="Métricas detalhadas de envios e cliques."
                checked={!!draft.recursos?.analytics}
                onChange={(v) => setRec("analytics", v)}
              />
              <RecursoToggle
                icon={Sparkles}
                label="Cupom Inteligente"
                desc="Geração de copy e cupons por IA."
                checked={!!draft.recursos?.cupomInteligente}
                onChange={(v) => setRec("cupomInteligente", v)}
              />
              <RecursoToggle
                icon={Megaphone}
                label="Campanhas"
                desc="Envio manual de campanhas promocionais para grupos e canais configurados."
                checked={!!draft.recursos?.campanhas}
                onChange={(v) => setRec("campanhas", v)}
              />
              <RecursoToggle
                icon={Bot}
                label="Mensageiro"
                desc="Mensagens automáticas de boas-vindas e despedida para grupos WhatsApp."
                checked={!!draft.recursos?.mensageiro}
                onChange={(v) => setRec("mensageiro", v)}
              />
              <RecursoToggle
                icon={FileText}
                label="Template Personalizado de Ofertas"
                desc="Permite ao usuário criar mensagens de ofertas com template customizado e placeholders."
                checked={!!draft.recursos?.templatePersonalizado}
                onChange={(v) => setRec("templatePersonalizado", v)}
              />
            </div>
          </section>
        </div>

        <SheetFooter className="flex-row gap-2">
          <Button
            variant="outline"
            className="flex-1"
            onClick={onClose}
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button
            className="flex-1 bg-gradient-primary shadow-glow"
            onClick={handle}
            disabled={saving}
          >
            {saving ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-4 w-4" />
            )}
            Salvar plano
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <Input
        type="number"
        min={0}
        value={value ?? 0}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
      />
    </div>
  );
}

function RecursoToggle({
  icon: Icon,
  label,
  desc,
  checked,
  onChange,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  desc: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 p-3">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-background">
          <Icon className="h-4 w-4 text-muted-foreground" />
        </div>
        <div>
          <p className="text-sm font-medium">{label}</p>
          <p className="text-xs text-muted-foreground">{desc}</p>
        </div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
