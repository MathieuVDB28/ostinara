/** Les liens d'invitation (groupe ou ami), migration 20261219_invite_links. */

export type InviteStatus =
  | "ok"
  | "expired"
  | "inactive"
  | "full"
  | "already"
  | "self"
  | "my_limit"
  | "inviter_limit"
  | "invalid";

export interface Invite {
  kind: "band" | "friend";
  status: InviteStatus;
  /** NULL : l'auteur du lien a supprime son compte. */
  inviter: { username: string; display_name: string | null; avatar_url: string | null } | null;
  band: { id: string; name: string; cover_url: string | null; members: number } | null;
}

export interface InviteLink {
  url: string;
  /** Un lien d'ami n'expire pas. */
  expiresAt: string | null;
}

/**
 * Un jeton venu d'une URL, d'un formulaire ou du compte : sinon rien. C'est ce
 * qui garantit qu'on ne renvoie jamais vers une autre adresse que la page du lien.
 */
export function toInviteToken(value: unknown): string | null {
  return typeof value === "string" && /^[0-9a-f]{32}$/.test(value) ? value : null;
}

export function invitePath(token: string): string {
  return `/invitation/${token}`;
}

/** Connexion et inscription gardent le lien d'ou l'on vient. */
export function withInvite(href: string, token: string | null): string {
  return token ? `${href}?invite=${token}` : href;
}
