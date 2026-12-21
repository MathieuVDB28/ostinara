-- Migration: bilans de la semaine et du mois
--
-- Comme le bilan de l'annee (20261208_year_recap), rien n'est stocke a part
-- des reperes par personne, ecrits avec le service role :
-- - `recap_seen_week` (lundi) / `recap_seen_month` ('YYYY-MM') : le dernier
--   bilan ouvert ; l'encart de l'accueil s'efface quand il vaut le dernier
--   bilan pret.
-- - `recap_notified_week` / `recap_notified_month` : le dernier bilan dont
--   le push est parti. Le cron `planning` les pose avant d'envoyer.

ALTER TABLE profile_private
  ADD COLUMN IF NOT EXISTS recap_seen_week DATE,
  ADD COLUMN IF NOT EXISTS recap_seen_month TEXT CHECK (recap_seen_month ~ '^\d{4}-\d{2}$'),
  ADD COLUMN IF NOT EXISTS recap_notified_week DATE,
  ADD COLUMN IF NOT EXISTS recap_notified_month TEXT CHECK (recap_notified_month ~ '^\d{4}-\d{2}$');
