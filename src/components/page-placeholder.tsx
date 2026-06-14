interface PagePlaceholderProps {
  title: string;
  description?: string;
}

export function PagePlaceholder({ title, description }: PagePlaceholderProps) {
  return (
    <div className="relative p-6 md:p-10 animate-fade-in">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-glow" />
      <div className="relative">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          {description && (
            <p className="text-sm text-muted-foreground">{description}</p>
          )}
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="card-modern hover-lift p-5"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <div className="h-9 w-9 rounded-lg bg-gradient-primary shadow-glow" />
              <h3 className="mt-4 text-sm font-medium text-foreground">
                Card exemplo {i}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Substitua por conteúdo real desta seção.
              </p>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-xl border border-dashed border-border bg-card/40 p-12 text-center backdrop-blur-sm">
          <p className="text-sm text-muted-foreground">
            Conteúdo de <span className="text-foreground font-medium">{title}</span> em breve.
          </p>
        </div>
      </div>
    </div>
  );
}
