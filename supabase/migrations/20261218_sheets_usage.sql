-- Migration: les partitions PDF dans le compteur d'usage
--
-- Les PDF d'un morceau restent sur l'appareil du musicien
-- (src/lib/offline/song-sheets.ts) : rien n'est stocke ici. Seule la liste des
-- fonctions comptees change, avec `sheets` en plus (memes listes que
-- src/lib/usage-features.ts). Droits inchanges.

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
       'loops', 'sheets', 'takes', 'tabs', 'audio', 'album_reco', 'live', 'live_chat', 'month_recap', 'export', 'band',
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
