-- Migration: parcours guides
--
-- Le contenu des parcours vit dans le code (src/lib/paths/catalog.ts) et
-- s'appuie sur des exercices systeme. Pour les retrouver sans dependre de
-- leur nom (traduit, modifiable), chacun recoit une cle stable `system_key`.
--
-- `path_enrollments` : les parcours commences, un par parcours et par
-- personne (recommencer remet `started_at` a maintenant). L'avancement se
-- deduit des sessions (un jour joue avec un exercice du parcours = un jour
-- fait) : rien d'autre n'est stocke.
--
-- Un compte Free suit un parcours a la fois : il peut en commencer un s'il
-- n'en a aucun. Pro et Band : sans limite (has_paid_plan, migration
-- 20261202).

ALTER TABLE exercises ADD COLUMN IF NOT EXISTS system_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS exercises_system_key_idx ON exercises (system_key) WHERE system_key IS NOT NULL;

UPDATE exercises e SET system_key = k.key
FROM (VALUES
  ('Gamme pentatonique mineure', 'guitar-pentatonic'),
  ('Alternate picking', 'guitar-alternate-picking'),
  ('Hammer-ons et pull-offs', 'guitar-hammer-pull'),
  ('Bends et vibratos', 'guitar-bends'),
  ('Fondamentale en croches, calée au clic', 'bass-root-eighths'),
  ('Fondamentale, quinte, octave', 'bass-root-fifth-octave'),
  ('Alternance index-majeur', 'bass-finger-alternation'),
  ('Pentatonique mineure en boîte', 'bass-pentatonic'),
  ('Ghost notes et étouffés', 'bass-ghost-notes'),
  ('Single stroke roll', 'drums-single-stroke'),
  ('Double stroke roll', 'drums-double-stroke'),
  ('Paradiddle', 'drums-paradiddle'),
  ('Groove rock de base', 'drums-rock-groove'),
  ('Gamme de Do majeur, mains séparées puis ensemble', 'keys-c-major'),
  ('Hanon n°1', 'keys-hanon-1'),
  ('Arpèges de triades', 'keys-triads'),
  ('Basse en octaves, accords à droite', 'keys-octave-bass'),
  ('Lecture à vue quotidienne', 'keys-sight-reading'),
  ('Clic sur 2 et 4', 'all-click-2-4'),
  ('Mesures muettes', 'all-silent-bars'),
  ('Subdivisions', 'all-subdivisions')
) AS k(name, key)
WHERE e.id = (
  SELECT id FROM exercises WHERE is_system AND name = k.name ORDER BY created_at LIMIT 1
)
AND e.system_key IS NULL;

CREATE TABLE IF NOT EXISTS path_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  path_id TEXT NOT NULL CHECK (path_id ~ '^[a-z0-9-]{1,60}$'),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, path_id)
);

CREATE INDEX IF NOT EXISTS path_enrollments_user_idx ON path_enrollments (user_id);

ALTER TABLE path_enrollments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read their paths" ON path_enrollments;
CREATE POLICY "Users read their paths"
  ON path_enrollments FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users start a path" ON path_enrollments;
CREATE POLICY "Users start a path"
  ON path_enrollments FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND (
      has_paid_plan(auth.uid())
      OR NOT EXISTS (SELECT 1 FROM path_enrollments p WHERE p.user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users restart their paths" ON path_enrollments;
CREATE POLICY "Users restart their paths"
  ON path_enrollments FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users leave their paths" ON path_enrollments;
CREATE POLICY "Users leave their paths"
  ON path_enrollments FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());
