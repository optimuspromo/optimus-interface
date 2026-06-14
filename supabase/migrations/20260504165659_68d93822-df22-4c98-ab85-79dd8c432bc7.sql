
CREATE TABLE public.app_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL UNIQUE,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "No direct access to app_settings"
ON public.app_settings FOR ALL
USING (false) WITH CHECK (false);

CREATE TRIGGER touch_app_settings_updated_at
BEFORE UPDATE ON public.app_settings
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

INSERT INTO storage.buckets (id, name, public)
VALUES ('branding', 'branding', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Branding public read"
ON storage.objects FOR SELECT
USING (bucket_id = 'branding');

CREATE POLICY "Branding public write"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'branding');

CREATE POLICY "Branding public update"
ON storage.objects FOR UPDATE
USING (bucket_id = 'branding');

CREATE POLICY "Branding public delete"
ON storage.objects FOR DELETE
USING (bucket_id = 'branding');
