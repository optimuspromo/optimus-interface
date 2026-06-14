import { Link, useNavigate } from "@tanstack/react-router";
import { Moon, Sun, LogOut, Zap, Coins } from "lucide-react";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useTheme } from "@/hooks/use-theme";
import { useCreditos } from "@/hooks/use-creditos";
import { auth } from "@/lib/auth";
import { useSettings } from "@/lib/settings-context";
import { getUsuarioInfoSync, PLANO_LABEL } from "@/lib/usuario";

export function Topbar() {
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const { settings } = useSettings();
  const usuario = getUsuarioInfoSync();
  const planoLabel = PLANO_LABEL[usuario.plano] ?? "Free";
  const { creditos } = useCreditos();

  const handleLogout = () => {
    auth.clear();
    navigate({ to: "/login", search: { redirect: "/dashboard" } });
  };

  return (
    <>
      {settings.topBanner && (
        <div className="bg-primary/10 text-primary text-center text-xs py-1.5 px-4 border-b border-border">
          {settings.topBanner}
        </div>
      )}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/80 px-4 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <SidebarTrigger />
          <Link to="/dashboard" className="flex items-center gap-2 text-sm font-semibold text-foreground">
            {settings.logoIconUrl ? (
              <img src={settings.logoIconUrl} alt="" className="h-5 w-5 object-contain" />
            ) : (
              <Zap className="h-4 w-4 text-primary" />
            )}
            <span className="hidden sm:inline">{settings.projectName || "Painel"}</span>
          </Link>
        </div>
        <div className="flex items-center gap-2">
          {creditos !== null && (
            <Badge
              variant="secondary"
              className="inline-flex h-6 items-center gap-1 border border-primary/30 bg-primary/10 px-2 text-[11px] font-medium text-primary"
              title={`Créditos disponíveis: ${creditos.toLocaleString("pt-BR")}`}
            >
              <Coins className="h-3 w-3" />
              <span>{creditos.toLocaleString("pt-BR")}</span>
              <span className="hidden md:inline opacity-70">Créditos</span>
            </Badge>
          )}
          <Badge
            variant="secondary"
            className="hidden sm:inline-flex h-6 items-center gap-1 border border-primary/30 bg-primary/10 px-2 text-[11px] font-medium text-primary"
            title={`Plano atual: ${planoLabel}`}
          >
            <span className="hidden md:inline opacity-70">Plano:</span>
            <span>{planoLabel}</span>
          </Badge>
          <Button variant="ghost" size="icon" onClick={toggle} aria-label="Alternar tema" className="hover-lift">
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Sair" className="hover-lift">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>
    </>
  );
}
