/**
 * Une page de l'app, a partir d'une valeur venue de l'URL ; sinon `fallback`.
 *
 * C'est le navigateur qui tranche (meme lecture des adresses) : « //site.com »,
 * « /\site.com » ou « https://… » menent ailleurs, et sont refuses. Rend
 * toujours une adresse complete, a donner telle quelle a la redirection.
 */
export function safeRedirectUrl(value: string | null, origin: string, fallback = "/accueil"): URL {
  const home = new URL(fallback, origin);
  if (!value) return home;
  try {
    const url = new URL(value, origin);
    return url.origin === home.origin ? url : home;
  } catch {
    return home;
  }
}
