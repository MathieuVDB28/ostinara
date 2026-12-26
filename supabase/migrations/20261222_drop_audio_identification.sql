-- Migration: retrait de la reconnaissance audio
--
-- La fonction a quitte l'app : le compteur d'essais par jour (migration
-- 20261126_usage_caps) ne sert plus. A appliquer APRES la mise en ligne du code
-- qui ne l'appelle plus. Rien d'autre ne lit cette table, purgee a deux jours.
--
-- `track_usage` garde `audio` dans sa liste : les anciens compteurs restent
-- lisibles dans /admin.

DROP FUNCTION IF EXISTS consume_audio_identification();
DROP TABLE IF EXISTS audio_identification_usage;
