-- Migration: bilan de l'annee (« Ton annee en musique »)
--
-- Le bilan se calcule a la lecture, depuis les sessions, morceaux, badges,
-- albums notes, repetes, concerts, jams, covers, defis et amis : rien n'est
-- stocke, sinon deux reperes par personne et l'activite partagee.
--
-- - `recap_seen_year` : la derniere annee dont le bilan a ete ouvert.
--   L'encart de l'accueil s'efface quand il vaut l'annee du bilan.
-- - `recap_notified_year` : la derniere annee dont le push « ton bilan est
--   pret » est parti. Le cron le pose avant d'envoyer (une seule fois).
--
-- Les deux s'ecrivent avec le service role (server action, cron).
--
-- L'activite `year_recap` (au choix, en fin de bilan) porte un instantane
-- des chiffres dans `metadata`, sans push aux amis.

ALTER TYPE activity_type ADD VALUE IF NOT EXISTS 'year_recap';

ALTER TABLE profile_private
  ADD COLUMN IF NOT EXISTS recap_seen_year SMALLINT,
  ADD COLUMN IF NOT EXISTS recap_notified_year SMALLINT;
