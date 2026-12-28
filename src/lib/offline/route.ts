/**
 * Les ecrans de la version hors ligne.
 *
 * Le service worker sert la meme page (/offline) a n'importe quelle adresse :
 * l'ecran vit donc dans le `#`, et a l'arrivee on le deduit de l'adresse
 * demandee. Ouvrir /biblio sans reseau mene a la biblio.
 */
export type OfflineTab = "home" | "library" | "agenda";
export type OfflineRoute =
  | { tab: "home" }
  | { tab: "agenda" }
  /** `shelf` : « songs », « setlists », ou l'id d'un groupe. */
  | { tab: "library"; shelf?: string; song?: string; bandSong?: string; setlist?: string };

export function parseOfflineRoute(hash: string, pathname: string, search: string): OfflineRoute {
  const [head, id] = hash.replace(/^#/, "").split("/");
  if (head === "accueil") return { tab: "home" };
  if (head === "agenda") return { tab: "agenda" };
  if (head === "biblio") return { tab: "library", shelf: id };
  if (head === "morceau" && id) return { tab: "library", song: id };
  if (head === "repertoire" && id) return { tab: "library", bandSong: id };
  if (head === "setlist" && id) return { tab: "library", setlist: id };

  const query = new URLSearchParams(search);
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "biblio") return { tab: "library", song: query.get("song") ?? undefined };
  if (parts[0] === "commu" && parts[1] === "groupes" && parts[2]) {
    return parts[3] === "repertoire" && parts[4]
      ? { tab: "library", bandSong: parts[4] }
      : { tab: "library", shelf: parts[2] };
  }
  if (parts[0] === "setlists" && parts[1] === "rehearsals") return { tab: "agenda" };
  if ((parts[0] === "setlists" || parts[0] === "scene") && parts[1]) return { tab: "library", setlist: parts[1] };
  if (parts[0] === "setlists") return { tab: "library", shelf: "setlists" };
  if (parts[0] === "jouer" && query.get("vue") === "agenda") return { tab: "agenda" };
  return { tab: "home" };
}
