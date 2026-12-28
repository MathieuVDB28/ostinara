import { tErr } from "@/i18n/server";
import { NextResponse } from "next/server";
import { loadOfflineSnapshot } from "@/lib/offline/snapshot-server";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";

/**
 * L'instantane hors ligne.
 *
 * Une route HTTP plutot qu'une Server Action : le service worker doit
 * pouvoir la mettre en cache avec une simple regle d'URL, et la page de
 * repli hors ligne doit pouvoir la relire sans executer de code serveur.
 */

// Un instantane est par definition lie au compte connecte : jamais de
// cache partage cote serveur ou CDN.
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getAuthenticatedUser();

  if (!user) {
    return NextResponse.json({ error: await tErr("notAuthenticated") }, { status: 401 });
  }

  try {
    return NextResponse.json(await loadOfflineSnapshot(await createClient(), user.id), {
      // Le service worker garde la copie ; le navigateur, lui, doit
      // toujours redemander — sinon une session ajoutee en ligne
      // n'entrerait jamais dans l'instantane.
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    // Une erreur plutot qu'une copie a trous : l'appareil garde la precedente.
    console.error("Error building offline snapshot:", error);
    return new NextResponse(null, { status: 500 });
  }
}
