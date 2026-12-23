-- Migration: bloquer quelqu'un, et compter ce qui mene au Pro
--
-- 1. `user_blocks` remplace le statut « blocked » de friendships, que la base
--    refusait d'ecrire et que la personne bloquee aurait pu lire. Bloquer
--    retire l'amitie et les invitations de groupe en attente ; ni l'un ni
--    l'autre ne peut redemander l'autre en ami ou l'inviter dans un groupe. La
--    personne bloquee ne voit plus la vitrine. Rien ne la previent.
-- 2. `usage_counters` : des totaux par jour, sans personne derriere.

-- =============================================
-- 1. Blocage
-- =============================================
CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX IF NOT EXISTS user_blocks_blocked_idx ON user_blocks (blocked_id);

ALTER TABLE user_blocks ENABLE ROW LEVEL SECURITY;

-- Lisible par qui bloque seulement.
DROP POLICY IF EXISTS "Users manage their blocks" ON user_blocks;
CREATE POLICY "Users manage their blocks"
  ON user_blocks FOR ALL TO authenticated
  USING (blocker_id = auth.uid())
  WITH CHECK (blocker_id = auth.uid());

CREATE OR REPLACE FUNCTION is_blocked_between(p_a UUID, p_b UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_blocks
     WHERE (blocker_id = p_a AND blocked_id = p_b) OR (blocker_id = p_b AND blocked_id = p_a)
  );
$$;
REVOKE ALL ON FUNCTION is_blocked_between(UUID, UUID) FROM PUBLIC, anon, authenticated;

-- Suis-je bloque par cette personne ? Pour les policies ci-dessous.
CREATE OR REPLACE FUNCTION blocks_me(p_owner UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM user_blocks WHERE blocker_id = p_owner AND blocked_id = auth.uid());
$$;

CREATE OR REPLACE FUNCTION apply_user_block()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM friendships
   WHERE (requester_id = NEW.blocker_id AND addressee_id = NEW.blocked_id)
      OR (requester_id = NEW.blocked_id AND addressee_id = NEW.blocker_id);
  DELETE FROM band_invitations
   WHERE status = 'pending'
     AND ((inviter_id = NEW.blocker_id AND invitee_id = NEW.blocked_id)
       OR (inviter_id = NEW.blocked_id AND invitee_id = NEW.blocker_id));
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS apply_user_block ON user_blocks;
CREATE TRIGGER apply_user_block
  AFTER INSERT ON user_blocks
  FOR EACH ROW EXECUTE FUNCTION apply_user_block();

CREATE OR REPLACE FUNCTION refuse_blocked_contact()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_TABLE_NAME = 'friendships' THEN
    IF is_blocked_between(NEW.requester_id, NEW.addressee_id) THEN
      RAISE EXCEPTION 'user_blocked' USING ERRCODE = '42501';
    END IF;
  ELSIF is_blocked_between(NEW.inviter_id, NEW.invitee_id) THEN
    RAISE EXCEPTION 'user_blocked' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS refuse_blocked_contact ON friendships;
CREATE TRIGGER refuse_blocked_contact
  BEFORE INSERT ON friendships
  FOR EACH ROW EXECUTE FUNCTION refuse_blocked_contact();
DROP TRIGGER IF EXISTS refuse_blocked_contact ON band_invitations;
CREATE TRIGGER refuse_blocked_contact
  BEFORE INSERT ON band_invitations
  FOR EACH ROW EXECUTE FUNCTION refuse_blocked_contact();

-- La vitrine se ferme pour la personne bloquee, quel que soit le droit qui
-- l'ouvrait : ces policies s'ajoutent (ET) aux autres.
DO $$
DECLARE
  v_table TEXT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['covers', 'gear_items', 'gear_wishlist', 'user_badges', 'favorite_songs', 'favorite_albums', 'favorite_gear'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Hidden from people I blocked" ON %I', v_table);
    EXECUTE format('CREATE POLICY "Hidden from people I blocked" ON %I AS RESTRICTIVE FOR SELECT USING (NOT blocks_me(user_id))', v_table);
  END LOOP;
END $$;

-- Les anciens blocages, s'il y en a. L'insertion efface la relation.
INSERT INTO user_blocks (blocker_id, blocked_id)
SELECT requester_id, addressee_id FROM friendships WHERE status = 'blocked'
ON CONFLICT DO NOTHING;

-- =============================================
-- 2. Compteur d'usage
-- =============================================
CREATE TABLE IF NOT EXISTS usage_counters (
  day DATE NOT NULL,
  event TEXT NOT NULL,
  feature TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, event, feature)
);

ALTER TABLE usage_counters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read usage" ON usage_counters;
CREATE POLICY "Admins read usage"
  ON usage_counters FOR SELECT TO authenticated
  USING (is_staff_admin());

-- Ajoute 1 au total du jour. Listes fermees : memes valeurs que
-- src/lib/usage-features.ts. Un nom inconnu est ignore.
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
       'takes', 'tabs', 'audio', 'album_reco', 'live', 'live_chat', 'month_recap', 'export', 'band', 'offer',
       'account', 'direct'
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

REVOKE ALL ON FUNCTION track_usage(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION track_usage(TEXT, TEXT) TO anon, authenticated, service_role;
