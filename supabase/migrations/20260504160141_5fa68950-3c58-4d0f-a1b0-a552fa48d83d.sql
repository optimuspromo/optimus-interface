
CREATE TABLE public.ofertas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  titulo text NOT NULL,
  preco text,
  preco_antigo text,
  imagem text,
  link text,
  link_afiliado text,
  marketplace text,
  cupom text,
  categoria text,
  grupos_destino jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'rascunho',
  enviado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_ofertas_user ON public.ofertas (user_id, created_at DESC);
CREATE INDEX idx_ofertas_user_status ON public.ofertas (user_id, status);
CREATE INDEX idx_ofertas_user_link ON public.ofertas (user_id, link);

ALTER TABLE public.ofertas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "No direct access to ofertas"
  ON public.ofertas FOR ALL
  USING (false) WITH CHECK (false);

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_ofertas_updated_at
  BEFORE UPDATE ON public.ofertas
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
