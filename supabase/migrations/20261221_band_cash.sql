-- Migration: la caisse du groupe
--
-- L'app note les comptes, elle ne deplace jamais d'argent.
--
-- 1. `band_cash_people` : une personne dans les comptes d'un groupe. Une ligne
--    par membre, creee a son arrivee, qui reste quand il part : ce qu'il doit ou
--    ce qu'on lui doit garde un nom. Compte supprime : `user_id` se vide, la
--    ligne reste (« Ancien membre ») et les comptes tombent toujours juste.
-- 2. `band_cash_entries` : une depense, une recette ou un remboursement, en
--    centimes d'euro. `person_id` : qui a paye (depense, remboursement) ou
--    encaisse (recette). Rattachable a un concert (setlist datee du groupe).
-- 3. `band_cash_shares` : la part de chacun. Leur somme fait toujours le montant.
--
-- Tout membre lit, meme en lecture seule. On n'ecrit que par les fonctions :
-- tout membre d'un groupe actif ajoute ; on corrige ou supprime les siennes,
-- le titulaire et les admins toutes.

CREATE TABLE IF NOT EXISTS band_cash_people (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  band_id UUID NOT NULL REFERENCES bands(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (band_id, user_id)
);
CREATE INDEX IF NOT EXISTS band_cash_people_user_idx ON band_cash_people (user_id);

CREATE TABLE IF NOT EXISTS band_cash_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  band_id UUID NOT NULL REFERENCES bands(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('expense', 'income', 'settlement')),
  label TEXT CHECK (char_length(label) BETWEEN 1 AND 120),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 1 AND 10000000),
  occurred_on DATE NOT NULL,
  person_id UUID NOT NULL REFERENCES band_cash_people(id) ON DELETE CASCADE,
  setlist_id UUID REFERENCES setlists(id) ON DELETE SET NULL,
  created_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Une depense ou une recette dit a quoi elle correspond.
  CHECK (kind = 'settlement' OR label IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS band_cash_entries_band_idx ON band_cash_entries (band_id, occurred_on DESC);
CREATE INDEX IF NOT EXISTS band_cash_entries_person_idx ON band_cash_entries (person_id);
CREATE INDEX IF NOT EXISTS band_cash_entries_setlist_idx ON band_cash_entries (setlist_id) WHERE setlist_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS band_cash_entries_created_by_idx ON band_cash_entries (created_by);

CREATE TABLE IF NOT EXISTS band_cash_shares (
  entry_id UUID NOT NULL REFERENCES band_cash_entries(id) ON DELETE CASCADE,
  person_id UUID NOT NULL REFERENCES band_cash_people(id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  PRIMARY KEY (entry_id, person_id)
);
CREATE INDEX IF NOT EXISTS band_cash_shares_person_idx ON band_cash_shares (person_id);

-- === Chaque membre a sa ligne dans les comptes ===
CREATE OR REPLACE FUNCTION add_band_cash_person()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- De retour dans le groupe : il retrouve son ardoise.
  INSERT INTO band_cash_people (band_id, user_id) VALUES (NEW.band_id, NEW.user_id)
  ON CONFLICT (band_id, user_id) DO NOTHING;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS add_band_cash_person ON band_members;
CREATE TRIGGER add_band_cash_person
  AFTER INSERT ON band_members
  FOR EACH ROW EXECUTE FUNCTION add_band_cash_person();

INSERT INTO band_cash_people (band_id, user_id)
SELECT band_id, user_id FROM band_members
ON CONFLICT (band_id, user_id) DO NOTHING;

-- === Droits : lire seulement ===
ALTER TABLE band_cash_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE band_cash_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE band_cash_shares ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Band members read cash people" ON band_cash_people;
CREATE POLICY "Band members read cash people"
  ON band_cash_people FOR SELECT TO authenticated
  USING (is_band_member(band_id, auth.uid()));

DROP POLICY IF EXISTS "Band members read cash entries" ON band_cash_entries;
CREATE POLICY "Band members read cash entries"
  ON band_cash_entries FOR SELECT TO authenticated
  USING (is_band_member(band_id, auth.uid()));

DROP POLICY IF EXISTS "Band members read cash shares" ON band_cash_shares;
CREATE POLICY "Band members read cash shares"
  ON band_cash_shares FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM band_cash_entries e
     WHERE e.id = entry_id AND is_band_member(e.band_id, auth.uid())
  ));

-- === Ajouter ou corriger une ligne ===
-- `p_entry` NULL : une nouvelle. Sinon `p_expected` est la version lue a
-- l'ouverture ; la ligne a change depuis : rien n'est ecrit, et on rend NULL.
CREATE OR REPLACE FUNCTION save_band_cash_entry(
  p_band_id UUID,
  p_entry UUID,
  p_expected TIMESTAMPTZ,
  p_kind TEXT,
  p_label TEXT,
  p_amount INTEGER,
  p_date DATE,
  p_person UUID,
  p_people UUID[],
  p_setlist UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_people UUID[];
  v_old band_cash_entries%ROWTYPE;
  v_id UUID;
  v_count INTEGER;
BEGIN
  IF v_user IS NULL OR NOT is_band_member(p_band_id, v_user) OR NOT band_is_active(p_band_id) THEN
    RAISE EXCEPTION 'band_cash_not_allowed' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(DISTINCT x) INTO v_people FROM unnest(p_people) AS x WHERE x IS NOT NULL;
  v_count := COALESCE(array_length(v_people, 1), 0);
  IF v_count = 0 OR v_count > 50
     OR (SELECT count(*) FROM band_cash_people WHERE band_id = p_band_id AND id = ANY (v_people)) <> v_count
     OR NOT EXISTS (SELECT 1 FROM band_cash_people WHERE band_id = p_band_id AND id = p_person)
     OR p_date IS NULL OR p_date < DATE '2000-01-01' OR p_date > (now() + INTERVAL '1 year')::date
     -- Un remboursement va d'une personne a une autre.
     OR (p_kind = 'settlement' AND (v_count <> 1 OR v_people[1] = p_person))
     OR (p_setlist IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM setlists WHERE id = p_setlist AND band_id = p_band_id AND concert_date IS NOT NULL
     )) THEN
    RAISE EXCEPTION 'band_cash_invalid' USING ERRCODE = '22023';
  END IF;

  IF p_entry IS NULL THEN
    INSERT INTO band_cash_entries (band_id, kind, label, amount_cents, occurred_on, person_id, setlist_id, created_by)
    VALUES (p_band_id, p_kind, NULLIF(btrim(p_label), ''), p_amount, p_date, p_person,
            CASE WHEN p_kind <> 'settlement' THEN p_setlist END, v_user)
    RETURNING id INTO v_id;
  ELSE
    SELECT * INTO v_old FROM band_cash_entries WHERE id = p_entry AND band_id = p_band_id FOR UPDATE;
    IF NOT FOUND OR v_old.updated_at IS DISTINCT FROM p_expected THEN
      RETURN NULL;
    END IF;
    IF v_old.created_by IS DISTINCT FROM v_user AND NOT is_band_admin_or_owner(p_band_id, v_user) THEN
      RAISE EXCEPTION 'band_cash_not_allowed' USING ERRCODE = '42501';
    END IF;
    UPDATE band_cash_entries
       SET kind = p_kind, label = NULLIF(btrim(p_label), ''), amount_cents = p_amount, occurred_on = p_date,
           person_id = p_person, setlist_id = CASE WHEN p_kind <> 'settlement' THEN p_setlist END,
           updated_at = clock_timestamp()
     WHERE id = p_entry;
    DELETE FROM band_cash_shares WHERE entry_id = p_entry;
    v_id := p_entry;
  END IF;

  -- Parts egales. Les centimes qui restent vont aux premiers d'un ordre propre a
  -- chaque ligne : ce n'est pas toujours la meme personne qui les paie.
  INSERT INTO band_cash_shares (entry_id, person_id, amount_cents)
  SELECT v_id, x.person,
         p_amount / v_count + CASE WHEN x.rank <= p_amount % v_count THEN 1 ELSE 0 END
    FROM (SELECT person, row_number() OVER (ORDER BY md5(v_id::text || person::text)) AS rank
            FROM unnest(v_people) AS person) x;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION delete_band_cash_entry(p_entry UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old band_cash_entries%ROWTYPE;
BEGIN
  SELECT * INTO v_old FROM band_cash_entries WHERE id = p_entry;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF auth.uid() IS NULL OR NOT is_band_member(v_old.band_id, auth.uid()) OR NOT band_is_active(v_old.band_id)
     OR (v_old.created_by IS DISTINCT FROM auth.uid() AND NOT is_band_admin_or_owner(v_old.band_id, auth.uid())) THEN
    RAISE EXCEPTION 'band_cash_not_allowed' USING ERRCODE = '42501';
  END IF;
  DELETE FROM band_cash_entries WHERE id = p_entry;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION add_band_cash_person() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION save_band_cash_entry(UUID, UUID, TIMESTAMPTZ, TEXT, TEXT, INTEGER, DATE, UUID, UUID[], UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION delete_band_cash_entry(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION save_band_cash_entry(UUID, UUID, TIMESTAMPTZ, TEXT, TEXT, INTEGER, DATE, UUID, UUID[], UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_band_cash_entry(UUID) TO authenticated;
