-- Migration: plans offerts, limites Free tenues par la base, suppression de compte
--
-- 1. `plan_grants` : un plan offert avec une date de fin. Premiere source :
--    l'offre de lancement (3 mois aux 200 premiers de la liste d'attente),
--    prise toute seule par le compte confirme avec le meme email.
--    `profiles.plan` reste la seule source des droits.
-- 2. Les limites du plan Free (morceaux, covers, amis, matos, albums a
--    ecouter) n'etaient verifiees que par l'app. Morceaux : 10 en cours ou
--    maitrises, plus 20 a apprendre ; ceux du repertoire d'un groupe actif
--    dont on est membre ne comptent pas. Qui depasse deja garde tout.
-- 3. Une demande d'ami ne s'accepte que par la personne qui la recoit.
-- 4. `delete_account` : ce qui appartient au groupe ou au forum reste, le
--    reste part avec le compte.

-- =============================================
-- 1. Plans offerts
-- =============================================
CREATE TABLE IF NOT EXISTS plan_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  plan user_plan NOT NULL CHECK (plan <> 'free'),
  source TEXT NOT NULL CHECK (source IN ('launch')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at TIMESTAMPTZ NOT NULL,
  -- Rappel 7 jours avant, et fin traitee par le cron (service role).
  reminded_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  UNIQUE (user_id, source),
  CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS plan_grants_open_idx ON plan_grants (ends_at) WHERE ended_at IS NULL;

ALTER TABLE plan_grants ENABLE ROW LEVEL SECURITY;

-- Lisible par soi ; aucune ecriture depuis le navigateur.
DROP POLICY IF EXISTS "Users read own plan grants" ON plan_grants;
CREATE POLICY "Users read own plan grants"
  ON plan_grants FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Le plan offert en cours, 'free' s'il n'y en a pas.
CREATE OR REPLACE FUNCTION granted_plan(p_user UUID)
RETURNS user_plan
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT max(plan) FROM plan_grants
      WHERE user_id = p_user AND ended_at IS NULL AND ends_at > now()),
    'free'::user_plan
  );
$$;

REVOKE ALL ON FUNCTION granted_plan(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION granted_plan(UUID) TO service_role;

-- L'offre de lancement. 200 places et 3 mois : memes valeurs que EARLY_BIRD
-- (src/lib/waitlist.ts). Rend une ligne seulement quand l'offre vient d'etre
-- prise. Un compte qui a deja un plan au moins egal ne la consomme pas.
CREATE OR REPLACE FUNCTION claim_launch_offer()
RETURNS TABLE (granted user_plan, until TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_email TEXT;
  v_plan user_plan;
  v_current user_plan;
  v_joined TIMESTAMPTZ;
  v_until TIMESTAMPTZ;
BEGIN
  IF v_user IS NULL OR EXISTS (SELECT 1 FROM plan_grants g WHERE g.user_id = v_user AND g.source = 'launch') THEN
    RETURN;
  END IF;

  SELECT lower(u.email) INTO v_email
    FROM auth.users u WHERE u.id = v_user AND u.email_confirmed_at IS NOT NULL;
  IF v_email IS NULL THEN RETURN; END IF;

  SELECT CASE WHEN w.plan = 'free' THEN 'pro'::user_plan ELSE w.plan END, w.created_at
    INTO v_plan, v_joined
    FROM waitlist w WHERE lower(w.email) = v_email;
  IF v_plan IS NULL THEN RETURN; END IF;
  IF (SELECT count(*) FROM waitlist w WHERE w.created_at <= v_joined) > 200 THEN RETURN; END IF;

  SELECT COALESCE(p.plan, 'free') INTO v_current FROM profiles p WHERE p.id = v_user FOR UPDATE;
  IF v_current IS NULL OR v_current >= v_plan THEN RETURN; END IF;

  INSERT INTO plan_grants (user_id, plan, source, ends_at)
  VALUES (v_user, v_plan, 'launch', now() + INTERVAL '3 months')
  ON CONFLICT (user_id, source) DO NOTHING
  RETURNING ends_at INTO v_until;
  IF v_until IS NULL THEN RETURN; END IF;

  UPDATE profiles SET plan = v_plan WHERE id = v_user;
  RETURN QUERY SELECT v_plan, v_until;
END;
$$;

REVOKE ALL ON FUNCTION claim_launch_offer() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION claim_launch_offer() TO authenticated;

-- Une place Band rendue : on retombe sur son plan offert s'il court encore.
CREATE OR REPLACE FUNCTION apply_band_plan_seat()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'active' THEN
      UPDATE profiles SET plan = granted_plan(OLD.member_id) WHERE id = OLD.member_id;
    END IF;
    RETURN OLD;
  END IF;

  IF NEW.status = 'active' AND OLD.status = 'pending' THEN
    UPDATE profiles SET plan = 'band' WHERE id = NEW.member_id;
    -- Ses autres invitations n'ont plus d'objet : elles liberent les places.
    DELETE FROM band_plan_seats
      WHERE member_id = NEW.member_id AND status = 'pending' AND id <> NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

-- =============================================
-- 2. Limites du plan Free
-- =============================================
-- Un morceau du repertoire d'un groupe actif dont p_user est membre.
CREATE OR REPLACE FUNCTION is_my_band_song(p_user UUID, p_title TEXT, p_artist TEXT, p_deezer_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM band_members m
      JOIN band_songs b ON b.band_id = m.band_id
     WHERE m.user_id = p_user
       AND (b.song_key = song_match_key(p_title, p_artist)
            OR (p_deezer_id IS NOT NULL AND b.deezer_id = p_deezer_id))
       AND band_is_active(m.band_id)
  );
$$;

REVOKE ALL ON FUNCTION is_my_band_song(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION check_free_song_quota()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_learn BOOLEAN := COALESCE(NEW.status, 'want_to_learn') = 'want_to_learn';
  v_count INTEGER;
BEGIN
  -- En cours -> maitrise (et retour) : le morceau garde sa place.
  IF TG_OP = 'UPDATE' AND v_learn = (COALESCE(OLD.status, 'want_to_learn') = 'want_to_learn') THEN
    RETURN NEW;
  END IF;
  -- Compte en cours de suppression : ses morceaux partent, rien a limiter.
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = NEW.user_id)
     OR has_paid_plan(NEW.user_id)
     OR is_my_band_song(NEW.user_id, NEW.title, NEW.artist, NEW.deezer_id) THEN
    RETURN NEW;
  END IF;

  -- Deux ajouts simultanes ne passent pas ensemble sous la limite.
  PERFORM pg_advisory_xact_lock(hashtextextended('free_songs:' || NEW.user_id::text, 0));

  SELECT count(*) INTO v_count
    FROM songs s
   WHERE s.user_id = NEW.user_id
     AND s.id <> NEW.id
     AND (COALESCE(s.status, 'want_to_learn') = 'want_to_learn') = v_learn
     AND NOT is_my_band_song(s.user_id, s.title, s.artist, s.deezer_id);

  IF v_learn AND v_count >= 20 THEN
    RAISE EXCEPTION 'free_learn_limit' USING ERRCODE = '42501';
  ELSIF NOT v_learn AND v_count >= 10 THEN
    RAISE EXCEPTION 'free_song_limit' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_free_song_quota ON songs;
CREATE TRIGGER check_free_song_quota
  BEFORE INSERT OR UPDATE OF status ON songs
  FOR EACH ROW EXECUTE FUNCTION check_free_song_quota();

-- Les tables ou une ligne = une unite de la limite (passee au trigger).
CREATE OR REPLACE FUNCTION check_free_quota()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  IF has_paid_plan(NEW.user_id) THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('free_' || TG_TABLE_NAME || ':' || NEW.user_id::text, 0));
  EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = $1', TG_TABLE_NAME)
    INTO v_count USING NEW.user_id;
  IF v_count >= TG_ARGV[0]::INTEGER THEN
    RAISE EXCEPTION 'free_quota' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_free_quota ON covers;
CREATE TRIGGER check_free_quota BEFORE INSERT ON covers
  FOR EACH ROW EXECUTE FUNCTION check_free_quota('3');
DROP TRIGGER IF EXISTS check_free_quota ON gear_items;
CREATE TRIGGER check_free_quota BEFORE INSERT ON gear_items
  FOR EACH ROW EXECUTE FUNCTION check_free_quota('5');
DROP TRIGGER IF EXISTS check_free_quota ON gear_setups;
CREATE TRIGGER check_free_quota BEFORE INSERT ON gear_setups
  FOR EACH ROW EXECUTE FUNCTION check_free_quota('1');
DROP TRIGGER IF EXISTS check_free_quota ON gear_wishlist;
CREATE TRIGGER check_free_quota BEFORE INSERT ON gear_wishlist
  FOR EACH ROW EXECUTE FUNCTION check_free_quota('10');
DROP TRIGGER IF EXISTS check_free_quota ON album_wishlist;
CREATE TRIGGER check_free_quota BEFORE INSERT ON album_wishlist
  FOR EACH ROW EXECUTE FUNCTION check_free_quota('20');

-- =============================================
-- 3. Amis : 5 en Free, et on n'accepte que ce qu'on recoit
-- =============================================
CREATE OR REPLACE FUNCTION check_friendship_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.requester_id IS DISTINCT FROM OLD.requester_id
       OR NEW.addressee_id IS DISTINCT FROM OLD.addressee_id THEN
      RAISE EXCEPTION 'friendship_not_allowed' USING ERRCODE = '42501';
    END IF;
    IF NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.status <> 'accepted' THEN
      RETURN NEW;
    END IF;
    IF OLD.status <> 'pending' OR auth.uid() IS DISTINCT FROM OLD.addressee_id THEN
      RAISE EXCEPTION 'friendship_not_allowed' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.status <> 'pending' THEN
    RETURN NEW;
  END IF;

  -- La limite de celui qui demande ou accepte, comme dans l'app.
  IF NOT has_paid_plan(auth.uid()) THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('free_friends:' || auth.uid()::text, 0));
    IF (SELECT count(*) FROM friendships
         WHERE status = 'accepted' AND auth.uid() IN (requester_id, addressee_id)) >= 5 THEN
      RAISE EXCEPTION 'free_quota' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_friendship_write ON friendships;
CREATE TRIGGER check_friendship_write
  BEFORE INSERT OR UPDATE ON friendships
  FOR EACH ROW EXECUTE FUNCTION check_friendship_write();

-- =============================================
-- 4. Suppression de compte
-- =============================================
-- Forum : les textes restent, sans auteur.
ALTER TABLE forum_topics ALTER COLUMN author_id DROP NOT NULL;
ALTER TABLE forum_topics DROP CONSTRAINT IF EXISTS forum_topics_author_id_fkey;
ALTER TABLE forum_topics ADD CONSTRAINT forum_topics_author_id_fkey
  FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE forum_replies ALTER COLUMN author_id DROP NOT NULL;
ALTER TABLE forum_replies DROP CONSTRAINT IF EXISTS forum_replies_author_id_fkey;
ALTER TABLE forum_replies ADD CONSTRAINT forum_replies_author_id_fkey
  FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE SET NULL;

-- Sans auteur, « est-ce le mien ? » vaut NULL et non faux : l'equipe aurait pu
-- reecrire le texte d'un compte supprime.
CREATE OR REPLACE FUNCTION keep_orphan_forum_text()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') OR OLD.author_id IS NOT NULL THEN
    RETURN NEW;
  END IF;
  NEW.body := OLD.body;
  NEW.edited_at := OLD.edited_at;
  IF TG_TABLE_NAME = 'forum_topics' THEN
    NEW.title := OLD.title;
    NEW.instruments := OLD.instruments;
    NEW.images := OLD.images;
    NEW.locale := OLD.locale;
    NEW.solved_reply_id := OLD.solved_reply_id;
    NEW.solved_at := OLD.solved_at;
  END IF;
  RETURN NEW;
END;
$$;

-- Les triggers d'un meme evenement passent par ordre alphabetique : celui-ci
-- apres forum_topics_before_update / forum_replies_before_update.
DROP TRIGGER IF EXISTS keep_orphan_forum_text ON forum_topics;
DROP TRIGGER IF EXISTS zz_keep_orphan_forum_text ON forum_topics;
CREATE TRIGGER zz_keep_orphan_forum_text
  BEFORE UPDATE ON forum_topics
  FOR EACH ROW EXECUTE FUNCTION keep_orphan_forum_text();
DROP TRIGGER IF EXISTS zz_keep_orphan_forum_text ON forum_replies;
CREATE TRIGGER zz_keep_orphan_forum_text
  BEFORE UPDATE ON forum_replies
  FOR EACH ROW EXECUTE FUNCTION keep_orphan_forum_text();

-- Tout ou rien, dans une transaction. p_transfers : { "<groupe>": "<membre>" },
-- un repreneur pour chaque groupe qui a d'autres membres. Sans plan Band, le
-- repreneur a les 30 jours de grace habituels. Les fichiers et l'abonnement
-- Stripe sont traites par l'app (src/lib/actions/account.ts).
CREATE OR REPLACE FUNCTION delete_account(p_user UUID, p_transfers JSONB DEFAULT '{}'::jsonb)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_band RECORD;
  v_heir UUID;
BEGIN
  IF EXISTS (SELECT 1 FROM blog_posts WHERE author_id = p_user) THEN
    RAISE EXCEPTION 'account_has_posts' USING ERRCODE = '42501';
  END IF;

  FOR v_band IN
    SELECT b.id FROM bands b
     WHERE b.owner_id = p_user
       AND EXISTS (SELECT 1 FROM band_members m WHERE m.band_id = b.id AND m.user_id <> p_user)
     FOR UPDATE
  LOOP
    v_heir := NULLIF(p_transfers->>(v_band.id::text), '')::uuid;
    IF v_heir IS NULL OR v_heir = p_user
       OR NOT EXISTS (SELECT 1 FROM band_members WHERE band_id = v_band.id AND user_id = v_heir) THEN
      RAISE EXCEPTION 'account_band_transfer' USING ERRCODE = '42501';
    END IF;
    UPDATE bands b
       SET owner_id = v_heir,
           plan_lapsed_at = CASE
             WHEN (SELECT plan FROM profiles WHERE id = v_heir) = 'band' THEN NULL
             ELSE COALESCE(b.plan_lapsed_at, now())
           END
     WHERE b.id = v_band.id;
    UPDATE band_members SET role = 'owner' WHERE band_id = v_band.id AND user_id = v_heir;
  END LOOP;

  -- Ce qu'il a cree pour un groupe reste au groupe, au nom du titulaire.
  UPDATE setlists s SET user_id = b.owner_id
    FROM bands b WHERE b.id = s.band_id AND s.user_id = p_user AND b.owner_id <> p_user;
  UPDATE rehearsals r SET created_by = b.owner_id
    FROM bands b WHERE b.id = r.band_id AND r.created_by = p_user AND b.owner_id <> p_user;
  UPDATE tech_riders t SET created_by = b.owner_id
    FROM bands b WHERE b.id = t.band_id AND t.created_by = p_user AND b.owner_id <> p_user;

  -- Forum : le texte reste, les photos et la fiche de matos partent.
  UPDATE forum_topics SET images = '{}', gear = NULL WHERE author_id = p_user;

  DELETE FROM waitlist
   WHERE lower(email) = (SELECT lower(email) FROM auth.users WHERE id = p_user);

  -- Ses groupes sans autre membre. Avant le profil : leur fiche technique
  -- pointe vers lui sans cascade.
  DELETE FROM bands WHERE owner_id = p_user;

  DELETE FROM auth.users WHERE id = p_user;
END;
$$;

REVOKE ALL ON FUNCTION delete_account(UUID, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION delete_account(UUID, JSONB) TO service_role;
