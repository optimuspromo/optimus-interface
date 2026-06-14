-- Remover políticas permissivas de escrita para o bucket branding
DROP POLICY IF EXISTS "Branding public write" ON storage.objects;
DROP POLICY IF EXISTS "Branding public update" ON storage.objects;
DROP POLICY IF EXISTS "Branding public delete" ON storage.objects;

-- Criar políticas restritas a usuários autenticados
CREATE POLICY "Branding authenticated write"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'branding');

CREATE POLICY "Branding authenticated update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'branding')
  WITH CHECK (bucket_id = 'branding');

CREATE POLICY "Branding authenticated delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'branding');