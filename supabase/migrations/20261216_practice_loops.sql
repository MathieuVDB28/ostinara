-- Migration: boucle et ralenti, et un avant / apres offert en Free
--
-- 1. `song_loops` : les passages qu'un musicien travaille sur un morceau. Le
--    fichier audio ajoute reste sur son appareil ; seules les boucles suivent
--    le compte. Enregistrer une boucle : Pro et Band. Lire et effacer les
--    siennes reste possible apres un retour en Free.
-- 2. Prises privees : un compte Free en garde 2, sur un seul morceau.
-- 3. Le compteur d'usage connait la fonction `loops`.

CREATE TABLE IF NOT EXISTS song_loops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES profiles(id) ON DELETE CASCADE,
  song_id UUID NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  -- Ce qui se joue : `file` (le fichier de l'appareil), ou `take:<id>`,
  -- `cover:<id>`, `recording:<id>`.
  source TEXT NOT NULL CHECK (source ~ '^(file|(take|cover|recording):[0-9a-f-]{36})$'),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  start_seconds NUMERIC(9, 2) NOT NULL CHECK (start_seconds >= 0),
  end_seconds NUMERIC(9, 2) NOT NULL,
  speed SMALLINT NOT NULL DEFAULT 100 CHECK (speed BETWEEN 40 AND 120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_seconds - start_seconds >= 0.5)
);
CREATE INDEX IF NOT EXISTS song_loops_song_idx ON song_loops (song_id, start_seconds);
CREATE INDEX IF NOT EXISTS song_loops_user_idx ON song_loops (user_id);

ALTER TABLE song_loops ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read their loops" ON song_loops;
CREATE POLICY "Users read their loops"
  ON song_loops FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS "Users delete their loops" ON song_loops;
CREATE POLICY "Users delete their loops"
  ON song_loops FOR DELETE TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS "Paid users save loops" ON song_loops;
CREATE POLICY "Paid users save loops"
  ON song_loops FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND has_paid_plan(auth.uid())
    AND EXISTS (SELECT 1 FROM songs s WHERE s.id = song_id AND s.user_id = auth.uid())
  );

-- === Prises : 2 en Free, sur un seul morceau ===
CREATE OR REPLACE FUNCTION can_add_take(p_song UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    has_paid_plan(auth.uid())
    OR (
      (SELECT count(*) FROM song_takes WHERE user_id = auth.uid()) < 2
      AND NOT EXISTS (SELECT 1 FROM song_takes WHERE user_id = auth.uid() AND song_id <> p_song)
    )
  );
$$;
REVOKE ALL ON FUNCTION can_add_take(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION can_add_take(UUID) TO authenticated;

DROP POLICY IF EXISTS "Paid users add takes" ON song_takes;
DROP POLICY IF EXISTS "Users add takes within their plan" ON song_takes;
CREATE POLICY "Users add takes within their plan"
  ON song_takes FOR INSERT
  WITH CHECK (user_id = auth.uid() AND can_add_take(song_id));

-- === Compteur d'usage : `loops` en plus ===
CREATE OR REPLACE FUNCTION track_usage(p_event TEXT, p_feature TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_event IS NULL OR p_feature IS NULL
     OR NOT p_event = ANY (ARRAY['limit', 'upsell_view', 'upsell_click', 'pricing', 'checkout', 'subscribed'])
     OR NOT p_feature = ANY (ARRAY[
       'songs', 'learn', 'instruments', 'covers', 'friends', 'albums', 'gear', 'setups', 'gear_wishlist',
       'goals', 'goal_tempo', 'paths', 'planned', 'recurrence', 'agenda', 'stats', 'tempo_curve', 'tempo_ramp',
       'loops', 'takes', 'tabs', 'audio', 'album_reco', 'live', 'live_chat', 'month_recap', 'export', 'band',
       'offer', 'account', 'direct'
     ]) THEN
    RETURN;
  END IF;
  -- Un abonnement pris se compte cote serveur seulement.
  IF p_event IN ('checkout', 'subscribed') AND COALESCE(auth.role(), '') <> 'service_role' THEN
    RETURN;
  END IF;

  INSERT INTO usage_counters AS c (day, event, feature, total)
  VALUES ((now() AT TIME ZONE 'Europe/Paris')::DATE, p_event, p_feature, 1)
  ON CONFLICT (day, event, feature) DO UPDATE SET total = c.total + 1;
END;
$$;
