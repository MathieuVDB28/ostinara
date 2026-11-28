-- Migration: notifications du chat de groupe
--
-- Chaque message du chat general d'un groupe, ou du fil d'une repete, envoie
-- un push aux autres membres (envoye par le serveur, cf.
-- src/lib/notifications/chat-messages.ts). Chacun les coupe pour un groupe :
-- `band_members.chat_notifications`, ecrit par la RPC ci-dessous.
-- Le chat d'une jam previent ses participants, sans tenir compte de ce reglage.

ALTER TABLE band_members
  ADD COLUMN IF NOT EXISTS chat_notifications BOOLEAN NOT NULL DEFAULT true;

-- La policy UPDATE de band_members est reservee au proprietaire : on passe
-- par ici pour ne toucher qu'a sa propre ligne, et qu'a ce reglage.
CREATE OR REPLACE FUNCTION set_band_chat_notifications(
  p_band_id UUID,
  p_enabled BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Non authentifie';
  END IF;

  UPDATE band_members
     SET chat_notifications = p_enabled
   WHERE band_id = p_band_id
     AND user_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Membre introuvable';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION set_band_chat_notifications(UUID, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION set_band_chat_notifications(UUID, BOOLEAN) TO authenticated;

-- Les messages doivent partir dans le flux temps reel (deja fait a la
-- creation des tables ; sans effet si c'est le cas).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'band_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE band_messages;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'jam_session_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE jam_session_messages;
  END IF;
END;
$$;
