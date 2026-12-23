-- Migration: paroles et accords
--
-- 1. `song_charts` : ma feuille sur un morceau de ma biblio. A part de `songs`,
--    que mes amis lisent : une feuille ne se lit que par soi.
-- 2. `band_song_charts` : la feuille commune d'un morceau du repertoire. Tout
--    membre la lit, meme en lecture seule ; tout membre d'un groupe actif
--    l'ecrit. A part de `band_songs` : corriger un accord ne bloque pas qui est
--    en train de modifier la fiche, et la liste du repertoire reste legere.
-- 3. `chart_settings` : mes reglages de lecture (transposition, duree du
--    defilement, ma feuille plutot que celle du groupe), pour moi seul.
-- 4. Le compteur d'usage connait le mode scene (`stage`).
--
-- Le texte est saisi par les musiciens, accords entre crochets
-- (src/lib/chart.ts) ; rien n'est cherche en ligne.

CREATE TABLE IF NOT EXISTS song_charts (
  song_id UUID PRIMARY KEY REFERENCES songs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 20000),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS song_charts_user_idx ON song_charts (user_id);

CREATE TABLE IF NOT EXISTS band_song_charts (
  band_song_id UUID PRIMARY KEY REFERENCES band_songs(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 20000),
  -- Le compte part, la feuille reste au groupe.
  updated_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS band_song_charts_updated_by_idx ON band_song_charts (updated_by);

CREATE TABLE IF NOT EXISTS chart_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  song_id UUID REFERENCES songs(id) ON DELETE CASCADE,
  band_song_id UUID REFERENCES band_songs(id) ON DELETE CASCADE,
  transpose SMALLINT NOT NULL DEFAULT 0 CHECK (transpose BETWEEN -11 AND 11),
  scroll_seconds INTEGER CHECK (scroll_seconds BETWEEN 20 AND 3600),
  prefer_mine BOOLEAN NOT NULL DEFAULT false,
  CHECK (num_nonnulls(song_id, band_song_id) = 1),
  UNIQUE (user_id, song_id),
  UNIQUE (user_id, band_song_id)
);
CREATE INDEX IF NOT EXISTS chart_settings_song_idx ON chart_settings (song_id) WHERE song_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS chart_settings_band_song_idx ON chart_settings (band_song_id) WHERE band_song_id IS NOT NULL;

-- === Qui et quand ===
CREATE OR REPLACE FUNCTION touch_song_chart()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS touch_song_chart ON song_charts;
CREATE TRIGGER touch_song_chart
  BEFORE INSERT OR UPDATE ON song_charts
  FOR EACH ROW EXECUTE FUNCTION touch_song_chart();

CREATE OR REPLACE FUNCTION touch_band_song_chart()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Un compte qu'on supprime vide `updated_by` : ce n'est pas une modification.
  IF TG_OP = 'UPDATE' AND NEW.content IS NOT DISTINCT FROM OLD.content THEN
    NEW.updated_at := OLD.updated_at;
    RETURN NEW;
  END IF;
  NEW.updated_at := now();
  NEW.updated_by := COALESCE(auth.uid(), NEW.updated_by);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS touch_band_song_chart ON band_song_charts;
CREATE TRIGGER touch_band_song_chart
  BEFORE INSERT OR UPDATE ON band_song_charts
  FOR EACH ROW EXECUTE FUNCTION touch_band_song_chart();

-- === Droits ===
ALTER TABLE song_charts ENABLE ROW LEVEL SECURITY;
ALTER TABLE band_song_charts ENABLE ROW LEVEL SECURITY;
ALTER TABLE chart_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their charts" ON song_charts;
CREATE POLICY "Users manage their charts"
  ON song_charts FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM songs s WHERE s.id = song_id AND s.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Band members read band charts" ON band_song_charts;
CREATE POLICY "Band members read band charts"
  ON band_song_charts FOR SELECT TO authenticated
  USING (is_band_member(band_song_band(band_song_id), auth.uid()));

DROP POLICY IF EXISTS "Band members write band charts" ON band_song_charts;
CREATE POLICY "Band members write band charts"
  ON band_song_charts FOR ALL TO authenticated
  USING (is_band_member(band_song_band(band_song_id), auth.uid()) AND band_is_active(band_song_band(band_song_id)))
  WITH CHECK (is_band_member(band_song_band(band_song_id), auth.uid()) AND band_is_active(band_song_band(band_song_id)));

DROP POLICY IF EXISTS "Users manage their chart settings" ON chart_settings;
CREATE POLICY "Users manage their chart settings"
  ON chart_settings FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND (song_id IS NULL OR EXISTS (SELECT 1 FROM songs s WHERE s.id = song_id AND s.user_id = auth.uid()))
    AND (band_song_id IS NULL OR is_band_member(band_song_band(band_song_id), auth.uid()))
  );

-- === Compteur d'usage : memes listes que src/lib/usage-features.ts ===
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
       'loops', 'sheets', 'stage', 'takes', 'tabs', 'audio', 'album_reco', 'live', 'live_chat', 'month_recap', 'export', 'band',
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
