-- Migration: objectifs personnels
--
-- `goals` : ce qu'un musicien se fixe sur une periode (mois, trimestre,
-- annee, dates libres). L'avancement n'est pas stocke : il se mesure a la
-- lecture (src/lib/goals.ts) d'apres les sessions, les morceaux et les covers.
-- Seul `reached_at` est garde, ecrit par le serveur (service role), sauf pour
-- un objectif libre, que l'on coche soi-meme.
--
-- L'objectif de tempo date d'un morceau (migration 20261202) devient un
-- objectif comme les autres : `goals` est la source, et song_parts.goal_bpm /
-- goal_date en gardent la copie (trigger) pour la fiche, l'accueil et le
-- rappel a 7 jours. Ceux qui existent sont repris plus bas.
--
-- Free : 2 objectifs en cours ou a venir, pas d'objectif de tempo.
--
-- Cette migration peut etre rejouee sans risque.

CREATE TABLE IF NOT EXISTS goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('minutes', 'sessions', 'days', 'mastered', 'song', 'tempo', 'exercise_tempo', 'bpm', 'covers', 'free')),
  -- Minutes, nombre ou BPM ; 1 pour un morceau a maitriser et un objectif libre.
  target_value INTEGER NOT NULL CHECK (target_value BETWEEN 1 AND 1000000),
  -- Objectif libre : ce que l'on veut faire.
  title TEXT CHECK (char_length(title) BETWEEN 1 AND 80),
  -- NULL : tous les instruments.
  instrument instrument,
  song_id UUID REFERENCES songs(id) ON DELETE SET NULL,
  exercise_id UUID REFERENCES exercises(id) ON DELETE SET NULL,
  -- Le nom garde pour l'historique, si le morceau ou l'exercice disparait.
  item_title TEXT,
  item_subtitle TEXT,
  item_cover_url TEXT,
  period_kind TEXT NOT NULL CHECK (period_kind IN ('month', 'quarter', 'year', 'custom')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  -- Tempo : le meilleur au moment de la creation, d'ou part la jauge.
  baseline_value INTEGER,
  reached_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT goals_dates CHECK (end_date >= start_date AND end_date <= start_date + 1830),
  CONSTRAINT goals_free_title CHECK (kind <> 'free' OR title IS NOT NULL),
  CONSTRAINT goals_tempo_range CHECK (kind NOT IN ('tempo', 'exercise_tempo') OR target_value BETWEEN 20 AND 300),
  CONSTRAINT goals_part_instrument CHECK (kind NOT IN ('tempo', 'song') OR instrument IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS goals_user_idx ON goals (user_id, end_date DESC);
CREATE INDEX IF NOT EXISTS goals_song_idx ON goals (song_id) WHERE song_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS goals_exercise_idx ON goals (exercise_id) WHERE exercise_id IS NOT NULL;

DROP TRIGGER IF EXISTS update_goals_updated_at ON goals;
CREATE TRIGGER update_goals_updated_at
  BEFORE UPDATE ON goals
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- === Ce que chacun peut ecrire ===
-- Pas SECURITY DEFINER : il lit current_user pour distinguer le navigateur du
-- service role.
CREATE OR REPLACE FUNCTION check_goal()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_today DATE := (now() AT TIME ZONE 'Europe/Paris')::DATE;
  v_client BOOLEAN := current_user IN ('authenticated', 'anon');
  v_was_open BOOLEAN := FALSE;
  v_changed BOOLEAN := TRUE;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.user_id := OLD.user_id;
    NEW.kind := OLD.kind;
    NEW.created_at := OLD.created_at;
    NEW.baseline_value := OLD.baseline_value;
    NEW.item_title := OLD.item_title;
    NEW.item_subtitle := OLD.item_subtitle;
    NEW.item_cover_url := OLD.item_cover_url;
    IF NEW.kind IN ('tempo', 'song') THEN NEW.instrument := OLD.instrument; END IF;
    -- Le morceau ou l'exercice ne change pas ; il peut seulement disparaitre.
    IF v_client OR NEW.song_id IS NOT NULL THEN NEW.song_id := OLD.song_id; END IF;
    IF v_client OR NEW.exercise_id IS NOT NULL THEN NEW.exercise_id := OLD.exercise_id; END IF;
    v_was_open := OLD.reached_at IS NULL AND OLD.end_date >= v_today;
    v_changed := NEW.target_value <> OLD.target_value OR NEW.start_date <> OLD.start_date OR NEW.end_date <> OLD.end_date;
  END IF;

  IF NOT v_client THEN RETURN NEW; END IF;

  -- Atteint : c'est l'app qui le dit, sauf pour un objectif libre.
  IF NEW.kind <> 'free' THEN
    NEW.reached_at := CASE WHEN TG_OP = 'UPDATE' THEN OLD.reached_at END;
  ELSIF NEW.reached_at IS NOT NULL THEN
    NEW.reached_at := CASE WHEN TG_OP = 'UPDATE' AND OLD.reached_at IS NOT NULL THEN OLD.reached_at ELSE now() END;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.reached_at IS NOT NULL AND v_changed THEN
    RAISE EXCEPTION 'goal_reached' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.song_id := CASE WHEN NEW.kind IN ('tempo', 'song') THEN NEW.song_id END;
    NEW.exercise_id := CASE WHEN NEW.kind = 'exercise_tempo' THEN NEW.exercise_id END;
    NEW.item_title := NULL;
    NEW.item_subtitle := NULL;
    NEW.item_cover_url := NULL;
    IF NEW.kind IN ('tempo', 'song') THEN
      SELECT s.title, s.artist, s.cover_url
        INTO NEW.item_title, NEW.item_subtitle, NEW.item_cover_url
        FROM songs s WHERE s.id = NEW.song_id AND s.user_id = NEW.user_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'goal_item' USING ERRCODE = '42501'; END IF;
    ELSIF NEW.kind = 'exercise_tempo' THEN
      -- Lu sous RLS : un exercice que l'on peut voir.
      SELECT e.name INTO NEW.item_title FROM exercises e WHERE e.id = NEW.exercise_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'goal_item' USING ERRCODE = '42501'; END IF;
    END IF;
  END IF;

  IF v_changed AND NEW.end_date < v_today THEN
    RAISE EXCEPTION 'goal_dates' USING ERRCODE = '22023';
  END IF;

  IF NOT has_paid_plan(NEW.user_id) THEN
    IF NEW.kind IN ('tempo', 'exercise_tempo') AND v_changed THEN
      RAISE EXCEPTION 'goal_pro' USING ERRCODE = '42501';
    END IF;
    IF NOT v_was_open AND NEW.reached_at IS NULL AND NEW.end_date >= v_today
       AND (SELECT count(*) FROM goals g
             WHERE g.user_id = NEW.user_id AND g.id <> NEW.id
               AND g.reached_at IS NULL AND g.end_date >= v_today) >= 2 THEN
      RAISE EXCEPTION 'goal_limit' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_goal ON goals;
CREATE TRIGGER check_goal
  BEFORE INSERT OR UPDATE ON goals
  FOR EACH ROW EXECUTE FUNCTION check_goal();

-- === La copie sur la fiche du morceau ===
-- L'objectif de tempo pas encore atteint, le plus lointain s'il y en a
-- plusieurs. Rien : la fiche redevient libre.
CREATE OR REPLACE FUNCTION mirror_tempo_goal()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_song UUID := CASE WHEN TG_OP = 'DELETE' THEN OLD.song_id ELSE NEW.song_id END;
  v_user UUID := CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END;
  v_instrument instrument := CASE WHEN TG_OP = 'DELETE' THEN OLD.instrument ELSE NEW.instrument END;
  v_bpm INTEGER;
  v_date DATE;
BEGIN
  -- Le morceau vient d'etre supprime : un objectif pas atteint part avec lui.
  IF TG_OP = 'UPDATE' AND NEW.reached_at IS NULL
     AND ((OLD.song_id IS NOT NULL AND NEW.song_id IS NULL)
       OR (OLD.exercise_id IS NOT NULL AND NEW.exercise_id IS NULL)) THEN
    DELETE FROM goals WHERE id = NEW.id;
    RETURN NULL;
  END IF;

  IF (CASE WHEN TG_OP = 'DELETE' THEN OLD.kind ELSE NEW.kind END) <> 'tempo' OR v_song IS NULL
     OR NOT EXISTS (SELECT 1 FROM songs WHERE id = v_song AND user_id = v_user) THEN
    RETURN NULL;
  END IF;

  SELECT target_value, end_date INTO v_bpm, v_date
    FROM goals
   WHERE user_id = v_user AND song_id = v_song AND instrument = v_instrument
     AND kind = 'tempo' AND reached_at IS NULL
   ORDER BY end_date DESC, created_at DESC
   LIMIT 1;

  UPDATE song_parts SET goal_bpm = v_bpm, goal_date = v_date
   WHERE song_id = v_song AND instrument = v_instrument
     AND (goal_bpm IS DISTINCT FROM v_bpm OR goal_date IS DISTINCT FROM v_date);

  -- Pas encore de partie pour cet instrument : elle naît avec l'objectif.
  IF v_bpm IS NOT NULL THEN
    INSERT INTO song_parts (song_id, user_id, instrument, goal_bpm, goal_date)
    VALUES (v_song, v_user, v_instrument, v_bpm, v_date)
    ON CONFLICT (song_id, instrument) DO NOTHING;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION mirror_tempo_goal() FROM PUBLIC;

DROP TRIGGER IF EXISTS mirror_tempo_goal ON goals;
CREATE TRIGGER mirror_tempo_goal
  AFTER INSERT OR UPDATE OR DELETE ON goals
  FOR EACH ROW EXECUTE FUNCTION mirror_tempo_goal();

-- === Droits : chacun les siens ===
ALTER TABLE goals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read their goals" ON goals;
CREATE POLICY "Users read their goals" ON goals FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS "Users create their goals" ON goals;
CREATE POLICY "Users create their goals" ON goals FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "Users update their goals" ON goals;
CREATE POLICY "Users update their goals" ON goals FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "Users delete their goals" ON goals;
CREATE POLICY "Users delete their goals" ON goals FOR DELETE TO authenticated USING (user_id = auth.uid());

-- === Reprise des objectifs de tempo dates ===
INSERT INTO goals (user_id, kind, target_value, instrument, song_id, item_title, item_subtitle, item_cover_url, period_kind, start_date, end_date)
SELECT p.user_id, 'tempo', p.goal_bpm, p.instrument, p.song_id, s.title, s.artist, s.cover_url, 'custom',
       GREATEST(LEAST(p.goal_date, (p.updated_at AT TIME ZONE 'Europe/Paris')::DATE), p.goal_date - 1830), p.goal_date
  FROM song_parts p
  JOIN songs s ON s.id = p.song_id
 WHERE p.goal_bpm IS NOT NULL AND p.goal_date IS NOT NULL
   AND NOT EXISTS (
     SELECT 1 FROM goals g
      WHERE g.user_id = p.user_id AND g.song_id = p.song_id AND g.instrument = p.instrument
        AND g.kind = 'tempo' AND g.target_value = p.goal_bpm AND g.end_date = p.goal_date
   );
