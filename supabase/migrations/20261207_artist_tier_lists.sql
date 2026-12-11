-- Migration: tier list des albums d'un artiste
--
-- Sur la page d'un artiste, deux classements des albums ecoutes (notes) :
-- celui de la commu (moyenne ponderee de toutes les notes, calcule a
-- l'affichage, rien en base) et celui de chacun.
--
-- Le sien part de ses notes (9-10 = S, 7-8 = A, 5-6 = B, 3-4 = C, 0-2 = D).
-- Tant qu'on n'y touche pas, il n'y a pas de ligne ici : il suit les notes.
-- Une fois ajuste et enregistre, `placements` garde le tier et l'ordre de
-- chaque album. Un album note apres coup entre dans le tier de sa note ;
-- un album dont la note est supprimee sort du classement (a la lecture).
--
-- Lisible par soi et ses amis, comme les notes d'albums. Enregistrer la
-- premiere fois cree l'activite `artist_ranked` (sans push).

ALTER TYPE activity_type ADD VALUE IF NOT EXISTS 'artist_ranked';

-- [{ "id": "<deezer album id>", "tier": "S" | "A" | "B" | "C" | "D" }], dans l'ordre
CREATE OR REPLACE FUNCTION valid_tier_placements(p jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT jsonb_typeof(p) = 'array'
    AND jsonb_array_length(p) <= 300
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(p) AS e
      WHERE jsonb_typeof(e) <> 'object'
         OR jsonb_typeof(e -> 'id') <> 'string'
         OR char_length(e ->> 'id') NOT BETWEEN 1 AND 32
         OR coalesce(e ->> 'tier', '') NOT IN ('S', 'A', 'B', 'C', 'D')
    );
$$;

CREATE TABLE IF NOT EXISTS artist_tier_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  artist_deezer_id text NOT NULL CHECK (char_length(artist_deezer_id) BETWEEN 1 AND 32),
  artist_name text NOT NULL CHECK (char_length(artist_name) BETWEEN 1 AND 200),
  artist_picture_url text,
  placements jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (valid_tier_placements(placements)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, artist_deezer_id)
);

COMMENT ON TABLE artist_tier_lists IS 'Tier list perso des albums d''un artiste, une fois ajustee (sinon elle suit les notes)';
COMMENT ON COLUMN artist_tier_lists.placements IS '[{id: deezer album id, tier: S|A|B|C|D}], dans l''ordre du classement';

CREATE INDEX IF NOT EXISTS artist_tier_lists_artist_idx ON artist_tier_lists (artist_deezer_id);
CREATE INDEX IF NOT EXISTS artist_tier_lists_user_updated_idx ON artist_tier_lists (user_id, updated_at DESC);

DROP TRIGGER IF EXISTS set_artist_tier_lists_updated_at ON artist_tier_lists;
CREATE TRIGGER set_artist_tier_lists_updated_at
  BEFORE UPDATE ON artist_tier_lists
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE artist_tier_lists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users and friends can view tier lists" ON artist_tier_lists;
CREATE POLICY "Users and friends can view tier lists"
  ON artist_tier_lists FOR SELECT
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM friendships f
      WHERE f.status = 'accepted'
        AND (
          (f.requester_id = auth.uid() AND f.addressee_id = artist_tier_lists.user_id)
          OR (f.addressee_id = auth.uid() AND f.requester_id = artist_tier_lists.user_id)
        )
    )
  );

DROP POLICY IF EXISTS "Users can create own tier lists" ON artist_tier_lists;
CREATE POLICY "Users can create own tier lists"
  ON artist_tier_lists FOR INSERT
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update own tier lists" ON artist_tier_lists;
CREATE POLICY "Users can update own tier lists"
  ON artist_tier_lists FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete own tier lists" ON artist_tier_lists;
CREATE POLICY "Users can delete own tier lists"
  ON artist_tier_lists FOR DELETE
  USING (user_id = auth.uid());
