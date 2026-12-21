-- Migration: avant / apres partage dans le feed
--
-- L'activite `before_after` porte, dans `metadata`, le morceau et les deux
-- prises comparees (`before_take_id`, `after_take_id`). Les prises restent
-- privees (RLS de song_takes inchangee) : le serveur signe leurs liens au
-- moment de servir le feed, seulement pour cette carte, et seulement si les
-- deux prises appartiennent a l'auteur de l'activite. Supprimer une des
-- prises retire la carte (lib/actions/pro.ts).

ALTER TYPE activity_type ADD VALUE IF NOT EXISTS 'before_after';
