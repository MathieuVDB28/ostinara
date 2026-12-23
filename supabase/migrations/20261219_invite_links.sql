-- Migration: inviter par lien
--
-- 1. `band_invite_links` : un lien par groupe, valable 7 jours et tant qu'il
--    reste des places. Cree, renouvele et coupe par le titulaire et les admins.
--    Il appartient au groupe : le depart de son auteur n'efface que son nom.
-- 2. `friend_invite_links` : un lien par personne, permanent, renouvelable.
--    Renouveler coupe l'ancien tout de suite.
-- 3. `get_invite` : ce que montre la page d'un lien, lisible sans compte (il
--    faut connaitre le jeton, 122 bits aleatoires). `accept_invite` : rejoindre
--    le groupe ou devenir amis, avec les memes limites que les invitations
--    (5 membres invitations en attente comprises, groupe actif, 5 amis en Free
--    des deux cotes, personnes bloquees).
--
-- Aucune ecriture directe depuis le navigateur : tout passe par les fonctions.

CREATE TABLE IF NOT EXISTS band_invite_links (
  band_id UUID PRIMARY KEY REFERENCES bands(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS friend_invite_links (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS band_invite_links_created_by_idx ON band_invite_links (created_by);

ALTER TABLE band_invite_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE friend_invite_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Band admins read the invite link" ON band_invite_links;
CREATE POLICY "Band admins read the invite link"
  ON band_invite_links FOR SELECT TO authenticated
  USING (is_band_admin_or_owner(band_id, auth.uid()));

DROP POLICY IF EXISTS "Users read their invite link" ON friend_invite_links;
CREATE POLICY "Users read their invite link"
  ON friend_invite_links FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- =============================================
-- Creer, renouveler, couper
-- =============================================
CREATE OR REPLACE FUNCTION renew_band_invite_link(p_band_id UUID)
RETURNS TABLE (link_token TEXT, link_expires_at TIMESTAMPTZ)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT is_band_admin_or_owner(p_band_id, auth.uid()) OR NOT band_is_active(p_band_id) THEN
    RAISE EXCEPTION 'invite_not_allowed' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  INSERT INTO band_invite_links AS l (band_id, token, created_by, created_at, expires_at)
  VALUES (p_band_id, replace(gen_random_uuid()::text, '-', ''), auth.uid(), now(), now() + INTERVAL '7 days')
  ON CONFLICT (band_id) DO UPDATE
    SET token = EXCLUDED.token, created_by = EXCLUDED.created_by,
        created_at = EXCLUDED.created_at, expires_at = EXCLUDED.expires_at
  RETURNING l.token, l.expires_at;
END;
$$;

CREATE OR REPLACE FUNCTION delete_band_invite_link(p_band_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Meme en lecture seule : couper un lien reste toujours possible.
  IF auth.uid() IS NULL OR NOT is_band_admin_or_owner(p_band_id, auth.uid()) THEN
    RAISE EXCEPTION 'invite_not_allowed' USING ERRCODE = '42501';
  END IF;
  DELETE FROM band_invite_links WHERE band_id = p_band_id;
END;
$$;

CREATE OR REPLACE FUNCTION renew_friend_invite_link()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token TEXT := replace(gen_random_uuid()::text, '-', '');
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'invite_not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO friend_invite_links (user_id, token) VALUES (auth.uid(), v_token)
  ON CONFLICT (user_id) DO UPDATE SET token = EXCLUDED.token, created_at = now();
  RETURN v_token;
END;
$$;

-- Quelqu'un quitte le groupe ou en est retire : le lien qu'il connait est coupe.
CREATE OR REPLACE FUNCTION cut_band_invite_link()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM band_invite_links WHERE band_id = OLD.band_id;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS cut_band_invite_link ON band_members;
CREATE TRIGGER cut_band_invite_link
  AFTER DELETE ON band_members
  FOR EACH ROW EXECUTE FUNCTION cut_band_invite_link();

-- =============================================
-- Ou en est un lien, pour une personne (ou sans compte : p_user NULL)
-- =============================================
-- status : ok, invalid (inconnu, coupe, ou une personne bloquee : on ne dit pas
-- laquelle), expired, inactive, full, already, self, my_limit, inviter_limit.
CREATE OR REPLACE FUNCTION invite_state(p_token TEXT, p_user UUID)
RETURNS TABLE (kind TEXT, status TEXT, target_band UUID, inviter UUID)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_band band_invite_links%ROWTYPE;
  v_friend UUID;
  v_status TEXT := 'ok';
BEGIN
  SELECT * INTO v_band FROM band_invite_links l WHERE l.token = p_token;
  IF FOUND THEN
    IF p_user IS NOT NULL AND is_band_member(v_band.band_id, p_user) THEN
      v_status := 'already';
    ELSIF p_user IS NOT NULL AND (
      is_blocked_between(p_user, v_band.created_by)
      OR is_blocked_between(p_user, (SELECT b.owner_id FROM bands b WHERE b.id = v_band.band_id))
    ) THEN
      v_status := 'invalid';
    ELSIF v_band.expires_at <= now() THEN
      v_status := 'expired';
    ELSIF NOT band_is_active(v_band.band_id) THEN
      v_status := 'inactive';
    -- Mon invitation en attente me reserve deja une place.
    ELSIF (SELECT count(*) FROM band_members m WHERE m.band_id = v_band.band_id)
        + (SELECT count(*) FROM band_invitations i
            WHERE i.band_id = v_band.band_id AND i.status = 'pending'
              AND i.invitee_id IS DISTINCT FROM p_user) >= 5 THEN
      v_status := 'full';
    END IF;
    RETURN QUERY SELECT 'band'::TEXT, v_status, v_band.band_id, v_band.created_by;
    RETURN;
  END IF;

  SELECT l.user_id INTO v_friend FROM friend_invite_links l WHERE l.token = p_token;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF p_user = v_friend THEN
    v_status := 'self';
  ELSIF p_user IS NOT NULL AND (
    is_blocked_between(p_user, v_friend)
    OR EXISTS (SELECT 1 FROM friendships f WHERE f.status = 'blocked'
                AND ((f.requester_id = p_user AND f.addressee_id = v_friend)
                  OR (f.requester_id = v_friend AND f.addressee_id = p_user)))
  ) THEN
    v_status := 'invalid';
  ELSIF p_user IS NOT NULL AND EXISTS (
    SELECT 1 FROM friendships f WHERE f.status = 'accepted'
       AND ((f.requester_id = p_user AND f.addressee_id = v_friend)
         OR (f.requester_id = v_friend AND f.addressee_id = p_user))
  ) THEN
    v_status := 'already';
  ELSIF p_user IS NOT NULL AND NOT has_paid_plan(p_user)
    AND (SELECT count(*) FROM friendships f
          WHERE f.status = 'accepted' AND p_user IN (f.requester_id, f.addressee_id)) >= 5 THEN
    v_status := 'my_limit';
  ELSIF NOT has_paid_plan(v_friend)
    AND (SELECT count(*) FROM friendships f
          WHERE f.status = 'accepted' AND v_friend IN (f.requester_id, f.addressee_id)) >= 5 THEN
    v_status := 'inviter_limit';
  END IF;
  RETURN QUERY SELECT 'friend'::TEXT, v_status, NULL::UUID, v_friend;
END;
$$;

-- Ce que montre la page du lien. NULL : lien inconnu, coupe ou refuse.
CREATE OR REPLACE FUNCTION get_invite(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v RECORD;
BEGIN
  SELECT * INTO v FROM invite_state(p_token, auth.uid());
  IF NOT FOUND OR v.status = 'invalid' THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object(
    'kind', v.kind,
    'status', v.status,
    'inviter', (SELECT jsonb_build_object('username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url)
                  FROM profiles p WHERE p.id = v.inviter),
    'band', (SELECT jsonb_build_object('id', b.id, 'name', b.name, 'cover_url', b.cover_url,
                      'members', (SELECT count(*) FROM band_members m WHERE m.band_id = b.id))
               FROM bands b WHERE b.id = v.target_band)
  );
END;
$$;

-- Accepter. Rend le meme etat que la page, avec `joined` quand c'est fait.
CREATE OR REPLACE FUNCTION accept_invite(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user UUID := auth.uid();
  v RECORD;
  v_other UUID;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'invite_not_allowed' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v FROM invite_state(p_token, v_user);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  -- Memes verrous que les invitations et les demandes d'ami : deux personnes en
  -- meme temps ne depassent pas la limite. L'etat est relu une fois verrouille.
  IF v.kind = 'band' THEN
    PERFORM pg_advisory_xact_lock(hashtext('band_members:' || v.target_band::text));
  ELSE
    FOR v_other IN SELECT x FROM unnest(ARRAY[v_user, v.inviter]) AS x ORDER BY x LOOP
      PERFORM pg_advisory_xact_lock(hashtextextended('free_friends:' || v_other::text, 0));
    END LOOP;
  END IF;
  SELECT * INTO v FROM invite_state(p_token, v_user);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  IF v.status <> 'ok' THEN
    RETURN jsonb_build_object('status', v.status, 'kind', v.kind, 'band_id', v.target_band);
  END IF;

  IF v.kind = 'band' THEN
    UPDATE band_invitations SET status = 'accepted'
     WHERE band_id = v.target_band AND invitee_id = v_user AND status = 'pending';
    INSERT INTO band_members (band_id, user_id, role) VALUES (v.target_band, v_user, 'member');
  ELSE
    UPDATE friendships SET status = 'accepted'
     WHERE (requester_id = v_user AND addressee_id = v.inviter)
        OR (requester_id = v.inviter AND addressee_id = v_user);
    IF NOT FOUND THEN
      INSERT INTO friendships (requester_id, addressee_id, status) VALUES (v.inviter, v_user, 'accepted');
    END IF;
  END IF;
  RETURN jsonb_build_object('status', 'joined', 'kind', v.kind, 'band_id', v.target_band, 'inviter_id', v.inviter);
END;
$$;

REVOKE ALL ON FUNCTION renew_band_invite_link(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION delete_band_invite_link(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION renew_friend_invite_link() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION cut_band_invite_link() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION invite_state(TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION get_invite(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION accept_invite(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION renew_band_invite_link(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_band_invite_link(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION renew_friend_invite_link() TO authenticated;
GRANT EXECUTE ON FUNCTION get_invite(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION accept_invite(TEXT) TO authenticated;
