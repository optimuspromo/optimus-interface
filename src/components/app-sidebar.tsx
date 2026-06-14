import { useEffect } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Send,
  Clock,
  Bot,
  MessageSquare,
  Target,
  ShoppingBag,
  Plug,
  Sparkles,
  Settings,
  ShieldCheck,
  Tag,
  Zap,
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useSettings } from "@/lib/settings-context";
import { usePermissoes } from "@/lib/permissoes";
import { cn } from "@/lib/utils";

type Item = {
  key: string;
  title: string;
  url?: string;
  icon: typeof LayoutDashboard;
  soon?: boolean;
  bloqueado?: boolean;
};

const operacao: Item[] = [
  { key: "dashboard", title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { key: "campanhas", title: "Campanhas", url: "/campanhas", icon: Send },
  { key: "fila-envio", title: "Fila", url: "/fila-envio", icon: Clock },
  { key: "automacao", title: "Automação", url: "/automacao", icon: Bot },
];

const conexoes: Item[] = [
  { key: "sessoes", title: "Sessões", url: "/sessoes", icon: MessageSquare },
  { key: "destinos", title: "Destinos", url: "/destinos", icon: Target },
  { key: "mensageiro", title: "Mensageiro", url: "/mensageiro", icon: Bot },
  { key: "integracoes", title: "Integrações", url: "/integracoes", icon: Plug },
  { key: "marketplaces", title: "Marketplaces", url: "/marketplaces", icon: ShoppingBag },
  { key: "ofertas", title: "Ofertas", url: "/ofertas", icon: Tag },
];

const avancado: Item[] = [
  { key: "cupons-ia", title: "Cupons / IA", url: "/cupons-ia", icon: Sparkles },
  { key: "configuracoes", title: "Configurações", url: "/configuracoes", icon: Settings },
  { key: "admin", title: "Admin Master", url: "/admin", icon: ShieldCheck },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const currentPath = useRouterState({
    select: (router) => router.location.pathname,
  });
  const { settings } = useSettings();
  const perm = usePermissoes();
  const recursosRecebidos = perm.recursos;
  const legacyCanDisparos = (perm.can as Record<string, unknown>).disparos;

  useEffect(() => {
    console.log("[Diagnóstico Campanhas][Menu lateral]", {
      planoAtual: perm.plano,
      recursosRecebidos,
      recursosCampanhas: recursosRecebidos?.campanhas,
      canCampanhas: perm.can.campanhas,
      canDisparos: legacyCanDisparos,
      menuCampanhasSettings: settings.menus.campanhas,
      mostrarCampanhasNoMenu: perm.can.campanhas && settings.menus.campanhas !== false,
      isAdminMaster: perm.isAdminMaster,
      carregando: perm.carregando,
    });
  }, [
    perm.plano,
    recursosRecebidos,
    recursosRecebidos?.campanhas,
    perm.can.campanhas,
    legacyCanDisparos,
    settings.menus.campanhas,
    perm.isAdminMaster,
    perm.carregando,
  ]);

  const isActive = (path?: string) => !!path && currentPath === path;

  const decorate = (items: Item[]): Item[] =>
    items
      .map((i) => {
        // Apenas admin_master vê o Admin Master
        if (i.key === "admin" && !perm.can.admin) return null;
        // Cupons / IA: precisa do recurso cupomInteligente
        if (i.key === "cupons-ia") {
          if (!perm.can.cuponsIA) return null;
        }
        // Configurações: apenas admin master (aparência global do sistema)
        if (i.key === "configuracoes" && !perm.can.configuracoesGlobais) {
          return null;
        }
        // Campanhas: ocultar se plano não permitir
        if (i.key === "campanhas" && !perm.can.campanhas) {
          return null;
        }
        // Mensageiro: ocultar se plano não permitir
        if (i.key === "mensageiro" && !perm.can.mensageiro) {
          return null;
        }
        // Marketplaces: exclusivo Admin Master (painel global da plataforma)
        if (i.key === "marketplaces" && !perm.can.marketplaces) {
          return null;
        }
        // Integrações: precisa do recurso integracoes/linkOptimus (ou admin)
        if (i.key === "integracoes" && !perm.can.integracoes) {
          return null;
        }

        return i;
      })
      .filter((i): i is Item => i !== null)
      .filter((i) => {
        // Campanhas: se plano libera (ou admin), não permitir que settings.menus esconda
        if (i.key === "campanhas") {
          const podeVerCampanhas =
            perm.isAdminMaster || perm.recursos?.campanhas === true;
          if (podeVerCampanhas) return true;
        }
        // Mensageiro: se plano libera (ou admin), não permitir que settings.menus esconda
        if (i.key === "mensageiro") {
          const podeVerMensageiro =
            perm.isAdminMaster || perm.recursos?.mensageiro === true;
          if (podeVerMensageiro) return true;
        }
        return settings.menus[i.key] !== false;
      });

  const renderItem = (item: Item) => {
    const active = isActive(item.url);
    const Icon = item.icon;
    const content = (
      <div className="flex w-full items-center gap-2">
        <Icon
          className={cn(
            "h-4 w-4 shrink-0 transition-colors",
            active ? "text-primary" : "text-sidebar-foreground/70",
          )}
        />
        {!collapsed && (
          <>
            <span className="truncate">{item.title}</span>
            {item.soon && (
              <span className="ml-auto rounded-full bg-sidebar-accent px-1.5 py-0.5 text-[10px] font-medium text-sidebar-accent-foreground/70">
                em breve
              </span>
            )}
            {item.bloqueado && (
              <span
                className="ml-auto rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                title="Recurso não disponível no seu plano"
              >
                Indisponível no seu plano
              </span>
            )}
          </>
        )}
      </div>
    );
    
    return (
      <SidebarMenuItem key={item.key}>
        <SidebarMenuButton
          asChild={!item.soon && !item.bloqueado && !!item.url}
          isActive={active}
          disabled={item.soon || item.bloqueado}
          tooltip={item.bloqueado ? "Indisponível no seu plano" : item.title}
          className={cn(
            "data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground",
            "data-[active=true]:shadow-[inset_2px_0_0_0_var(--sidebar-primary)]",
            (item.soon || item.bloqueado) && "opacity-50 cursor-not-allowed",
          )}
        >
          {item.soon || item.bloqueado || !item.url ? (
            content
          ) : (
            <Link to={item.url}>{content}</Link>
          )}
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  const sections: { label: string; items: Item[] }[] = [
    { label: "Operação", items: decorate(operacao) },
    { label: "Conexões", items: decorate(conexoes) },
    { label: "Avançado", items: decorate(avancado) },
  ];

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-2 px-2 py-2">
          {settings.logoIconUrl ? (
            <img
              src={settings.logoIconUrl}
              alt="logo"
              className="h-8 w-8 rounded-md object-contain"
            />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-primary text-primary-foreground shadow-glow">
              <Zap className="h-4 w-4" />
            </div>
          )}
          {!collapsed && (
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-sm font-semibold text-sidebar-foreground">
                {settings.projectName || "Optimus Promo"}
              </span>
              <span className="truncate text-[10px] uppercase tracking-wider text-sidebar-foreground/50">
                Painel operacional
              </span>
            </div>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent>
        {sections.map(
          (s) =>
            s.items.length > 0 && (
              <SidebarGroup key={s.label}>
                {!collapsed && <SidebarGroupLabel>{s.label}</SidebarGroupLabel>}
                <SidebarGroupContent>
                  <SidebarMenu>{s.items.map(renderItem)}</SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ),
        )}
      </SidebarContent>
      {!collapsed && (
        <SidebarFooter className="border-t border-sidebar-border">
          <div className="flex items-center gap-2 px-2 py-2 text-[11px] text-sidebar-foreground/60">
            <span className="status-dot bg-success text-success" />
            <span>Sistema online</span>
          </div>
        </SidebarFooter>
      )}
    </Sidebar>
  );
}
