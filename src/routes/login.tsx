import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { auth } from "@/lib/auth";
import { useSettings } from "@/lib/settings-context";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>) => ({
    redirect: (search.redirect as string) || "/dashboard",
  }),
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    if (auth.isAuthenticated()) {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: LoginPage,
});

function LoginPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { settings } = useSettings();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!user || !pass) {
      setError("Preencha todos os campos");
      return;
    }
    setLoading(true);
    try {
      await auth.login(user, pass);
      navigate({ to: search.redirect || "/dashboard" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao fazer login");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4">
      {/* Ambient glow */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-glow" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[40rem] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />

      <div className="relative w-full max-w-sm animate-scale-in">
        <div className="mb-6 flex flex-col items-center gap-3 pt-12 sm:pt-20">
          {settings.logoFullUrl ? (
            <img
              src={settings.logoFullUrl}
              alt={settings.projectName}
              className="w-[320px] sm:w-[480px] max-w-full h-auto object-contain"
            />
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-primary shadow-glow">
              <Zap className="h-5 w-5 text-primary-foreground" />
            </div>
          )}
          {settings.showTitleOnLogin && (
            <div className="text-center">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {settings.projectName || "Bem-vindo de volta"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Entre na sua conta para continuar
              </p>
            </div>
          )}
        </div>

        <div className="card-modern p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="user">Usuário</Label>
              <Input
                id="user"
                type="text"
                autoComplete="username"
                value={user}
                onChange={(e) => setUser(e.target.value)}
                placeholder="admin"
                disabled={loading}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pass">Senha</Label>
              <Input
                id="pass"
                type="password"
                autoComplete="current-password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                placeholder="••••••••"
                disabled={loading}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-primary shadow-glow hover:opacity-90"
            >
              {loading ? "Entrando..." : (settings.primaryButtonText || "Entrar")}
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Ao continuar você aceita nossos termos de uso.
        </p>
      </div>
    </div>
  );
}
