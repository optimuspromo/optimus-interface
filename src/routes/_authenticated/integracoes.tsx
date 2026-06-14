import { createFileRoute } from "@tanstack/react-router";
import { Plug } from "lucide-react";
import { MarketplacesPanel } from "@/components/marketplaces-panel";

export const Route = createFileRoute("/_authenticated/integracoes")({
  component: IntegracoesPage,
});

function IntegracoesPage() {
  return (
    <div className="relative min-h-full p-4 sm:p-6 md:p-8 animate-fade-in">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-glow" />
      <div className="relative mx-auto max-w-7xl space-y-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight flex items-center gap-2">
            <Plug className="h-6 w-6 sm:h-7 sm:w-7 text-primary" /> Integrações
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Conecte e gerencie suas integrações com os marketplaces.
          </p>
        </div>
        <MarketplacesPanel />
      </div>
    </div>
  );
}
