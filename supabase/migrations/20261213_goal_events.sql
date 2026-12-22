-- Migration: la vie d'un objectif (rappel, resultat, partage)
--
-- 1. `goals.reminded_at` / `result_notified_at` : le rappel a 7 jours et le
--    resultat ne partent qu'une fois (cron rehearsal-reminders). Changer la
--    date de fin les remet a zero.
-- 2. Activite `goal_reached` : un objectif atteint, partage au choix, sans
--    push. Elle disparait si l'objectif est supprime ou n'est plus atteint.
--
-- Le badge « Parole tenue » ne demande rien ici (calcule dans le code).
-- Cette migration peut etre rejouee sans risque.

ALTER TYPE activity_type ADD VALUE IF NOT EXISTS 'goal_reached';

ALTER TABLE goals
  ADD COLUMN IF NOT EXISTS reminded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS result_notified_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS goals_end_date_idx ON goals (end_date) WHERE result_notified_at IS NULL;

CREATE OR REPLACE FUNCTION reset_goal_notices()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.end_date IS DISTINCT FROM OLD.end_date THEN
    NEW.reminded_at := NULL;
    NEW.result_notified_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reset_goal_notices ON goals;
CREATE TRIGGER reset_goal_notices
  BEFORE UPDATE OF end_date ON goals
  FOR EACH ROW EXECUTE FUNCTION reset_goal_notices();

-- Le type est compare en texte : une valeur d'enum ajoutee ne s'utilise pas
-- dans la transaction qui l'ajoute.
CREATE OR REPLACE FUNCTION remove_goal_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM activities
   WHERE user_id = OLD.user_id AND reference_id = OLD.id AND type::TEXT = 'goal_reached';
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION remove_goal_activity() FROM PUBLIC;

DROP TRIGGER IF EXISTS remove_goal_activity_on_delete ON goals;
CREATE TRIGGER remove_goal_activity_on_delete
  AFTER DELETE ON goals
  FOR EACH ROW EXECUTE FUNCTION remove_goal_activity();

DROP TRIGGER IF EXISTS remove_goal_activity_on_undo ON goals;
CREATE TRIGGER remove_goal_activity_on_undo
  AFTER UPDATE OF reached_at ON goals
  FOR EACH ROW
  WHEN (OLD.reached_at IS NOT NULL AND NEW.reached_at IS NULL)
  EXECUTE FUNCTION remove_goal_activity();
