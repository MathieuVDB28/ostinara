import type { RealtimeChannel, RealtimeChannelOptions, SupabaseClient } from "@supabase/supabase-js";

type SubscribeCallback = NonNullable<Parameters<RealtimeChannel["subscribe"]>[0]>;
export type ChannelStatus = Parameters<SubscribeCallback>[0];

/** Les canaux en train de se fermer, par nom : le suivant attend leur depart. */
const leaving = new Map<string, Promise<unknown>>();

/**
 * Ouvre un canal Realtime et rend de quoi le fermer.
 *
 * `supabase.channel(nom)` rend le canal deja connu sous ce nom, meme s'il est
 * en train de se fermer (le depart attend la reponse du serveur). Un composant
 * qui se demonte puis se remonte aussitot (Strict Mode en dev, feuille de chat
 * fermee puis rouverte, retour sur la page) recuperait ce canal mourant :
 * `subscribe()` ne faisait rien et plus aucun message n'arrivait. On attend
 * donc que l'ancien soit parti avant d'en ouvrir un nouveau du meme nom.
 */
export function openChannel(
  supabase: SupabaseClient,
  topic: string,
  options: RealtimeChannelOptions | undefined,
  setup: (channel: RealtimeChannel) => void,
  onStatus?: (status: ChannelStatus, channel: RealtimeChannel) => void
): () => void {
  let channel: RealtimeChannel | null = null;
  let closed = false;

  void (leaving.get(topic) ?? Promise.resolve()).then(async () => {
    if (closed) return;
    // Un depart refuse par le serveur laisse le canal dans la liste.
    const stale = supabase.getChannels().find((c) => c.topic === `realtime:${topic}`);
    if (stale) await supabase.removeChannel(stale).catch(() => undefined);
    if (closed) return;

    const opened = supabase.channel(topic, options);
    channel = opened;
    setup(opened);
    opened.subscribe((status) => onStatus?.(status, opened));
  });

  return () => {
    closed = true;
    if (!channel) return;
    const removal: Promise<unknown> = supabase
      .removeChannel(channel)
      .catch(() => undefined)
      .finally(() => {
        if (leaving.get(topic) === removal) leaving.delete(topic);
      });
    leaving.set(topic, removal);
  };
}
