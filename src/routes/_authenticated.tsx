import { createFileRoute, redirect, Outlet } from "@tanstack/react-router";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { Topbar } from "@/components/topbar";
import { auth } from "@/lib/auth";
import { useSettings } from "@/lib/settings-context";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: ({ location }) => {
    // Só verificar no cliente — no SSR, localStorage não existe e
    // resultaria em redirect indevido ao recarregar a página.
    if (typeof window === "undefined") return;
    if (!auth.isAuthenticated()) {
      throw redirect({
        to: "/login",
        search: { redirect: location.href },
      });
    }
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { settings } = useSettings();
  return (
    <div className="theme-optimus">
      <SidebarProvider>
        <div className="flex min-h-screen w-full bg-background text-foreground">
          <AppSidebar />
          <div className="flex min-w-0 max-w-full flex-1 flex-col">
            <Topbar />
            <main className="min-w-0 max-w-full flex-1 overflow-auto overflow-x-hidden">
              <Outlet />
            </main>
            <footer className="border-t border-border px-4 py-3 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              {settings.logoFullUrl && (
                <img src={settings.logoFullUrl} alt="" className="h-4 object-contain opacity-70" />
              )}
              <span>{settings.footerText}</span>
            </footer>
          </div>
        </div>
      </SidebarProvider>
    </div>
  );
}
