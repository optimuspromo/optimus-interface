import { createFileRoute } from "@tanstack/react-router";
import { AutomacaoPanel } from "@/components/automacao-panel";

export const Route = createFileRoute("/_authenticated/automacao")({
  component: AutomacaoPage,
});

function AutomacaoPage() {
  return (
    <div className="relative min-h-full p-4 sm:p-6 md:p-10 animate-fade-in">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-glow" />

      <div className="relative mx-auto max-w-4xl space-y-6">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-primary" />
            Painel operacional
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Automação
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Status geral do robô. Intervalos e filtros ficam em Destinos Inteligentes.
          </p>
        </div>

        <AutomacaoPanel />
      </div>
    </div>
  );
}
