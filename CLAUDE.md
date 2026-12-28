# CLAUDE.md - Ostinara

## Presentation du projet

**Ostinara** est une application PWA destinee aux musiciens (guitare, basse, batterie, clavier, autre) qui souhaitent tracker leur progression, gerer leur repertoire, partager leurs covers avec leurs amis et faire vivre leur groupe. L'objectif est de centraliser tout ce dont un musicien a besoin au meme endroit, seul ou en groupe.

**Cible** : Musiciens amateurs a intermediaires qui veulent suivre leur apprentissage et partager avec leur cercle d'amis musiciens ; groupes (plan Band) ou chaque membre joue un instrument different.

> L'app a ete concue pour la guitare puis ouverte a tous les instruments (octobre 2026) : voir la section **Instruments** ci-dessous. Elle est bilingue francais / anglais depuis octobre 2026 : voir **Langues (i18n)**. Certaines parties de ce document decrivant les pages (routes `/library`, `/practice`…) datent d'avant la refonte de navigation (Accueil / Jouer / Biblio / Commu / Profil, cf. `src/lib/navigation.ts`).
>
> Depuis decembre 2026, la **progression est au coeur de l'app** : accueil « Ou j'en suis », niveau par instrument, bilans (session, semaine, mois, annee), avant / apres des prises, « Toi contre toi », carte des competences et parcours guides. Ces fonctions sont regroupees en tete de **Fonctionnalites detaillees** ; elles partagent leurs comptes (`buildYearRecap` / `loadRecap` pour les bilans, `computeBpmGains` pour les BPM gagnes, `closestBadge` pour le prochain badge).

---

## Stack technique

| Element | Technologie |
|---------|-------------|
| Framework | Next.js 16+ (App Router) |
| React | React 19 |
| PWA | next-pwa 5.6 |
| Langage | TypeScript (strict mode) |
| Styling | Tailwind CSS v4 (via @tailwindcss/postcss) |
| Backend/BDD | Supabase (PostgreSQL + Auth + Storage + Realtime) |
| Paiements | Stripe (API 2025-12-15.clover) |
| Deploiement | Vercel |
| Stockage media | Supabase Storage (uploads resumables via Tus protocol) |
| Charts | Recharts 3 |
| Drag & Drop | @dnd-kit (core + sortable) |
| PDF | @react-pdf/renderer |
| Video | @ffmpeg/ffmpeg (WASM, compression client-side) |
| Themes | next-themes (light/dark) |
| Catalogue musical | Deezer (recherche, pochettes, extraits, tempo) |
| Emails | Resend (fetch, sans SDK) |

---

## Structure du projet

```
ostinara/
├── src/
│   ├── app/
│   │   ├── (auth)/               # Pages login/register
│   │   │   ├── login/
│   │   │   └── register/
│   │   ├── (main)/               # Layout principal authentifie
│   │   │   ├── dashboard/        # Dashboard utilisateur
│   │   │   ├── library/          # Bibliotheque de morceaux
│   │   │   ├── progress/         # Tracker de progression
│   │   │   ├── practice/         # Mode pratique avec metronome
│   │   │   ├── covers/           # Gestion des covers
│   │   │   ├── albums/           # Reviews d'albums
│   │   │   ├── setlists/         # Setlists + repetitions
│   │   │   │   ├── [id]/         # Detail setlist
│   │   │   │   └── rehearsals/[id]/ # Detail repetition
│   │   │   ├── challenges/       # Defis entre amis
│   │   │   ├── friends/          # Cercle d'amis
│   │   │   ├── feed/             # Feed d'activite
│   │   │   ├── jam/[id]/         # Session jam realtime
│   │   │   ├── audio/            # Ancienne route, renvoie vers Jouer
│   │   │   ├── pricing/          # Plans et tarifs
│   │   │   ├── profile/edit/     # Edition profil
│   │   │   └── account/subscription/ # Gestion abonnement
│   │   ├── (legal)/              # Pages legales
│   │   │   ├── cgu/
│   │   │   ├── mentions-legales/
│   │   │   └── politique-confidentialite/
│   │   ├── api/
│   │   │   ├── auth/callback/    # Callback OAuth Supabase
│   │   │   ├── catalog/          # Recherche catalogue (Deezer)
│   │   │   ├── tabs/             # Recherche tabs (Songsterr)
│   │   │   ├── push/subscribe/   # Push notifications
│   │   │   ├── stripe/           # Checkout + portal + webhooks
│   │   │   ├── cron/             # Rappels repetitions (daily 8h UTC)
│   │   │   └── rehearsals/[id]/ics/ # Export iCalendar
│   │   └── layout.tsx
│   ├── components/
│   │   ├── ui/                   # Composants UI reutilisables
│   │   ├── layout/               # Sidebars, nav, bottom tab bar
│   │   ├── library/              # Bibliotheque + playlists
│   │   ├── progress/             # Sessions, stats, charts
│   │   ├── practice/             # Metronome, exercices
│   │   ├── covers/               # Upload et gestion covers
│   │   ├── albums/               # Reviews d'albums
│   │   ├── social/               # Feed, activites, reactions
│   │   ├── friends/              # Amis et profils
│   │   ├── setlists/             # Setlists, bands, repetitions
│   │   ├── rehearsals/           # Planning repetitions
│   │   ├── challenges/           # Defis et leaderboard
│   │   ├── jam/                  # Session jam realtime
│   │   ├── audio/                # Accordeur
│   │   ├── profile/              # Profil, favoris, liens sociaux
│   │   ├── subscription/         # Pricing, upsell, gestion plan
│   │   ├── pwa/                  # Push notifications, service worker
│   │   ├── dashboard/            # Vue dashboard
│   │   └── providers/            # Theme provider
│   ├── lib/
│   │   ├── supabase/             # Clients browser + server + middleware
│   │   ├── stripe/               # Config plans, clients server + browser
│   │   ├── notifications/        # VAPID, envoi push, logs
│   │   ├── hooks/                # useMetronome, useJamSession, usePitchDetection, useBandChat
│   │   ├── services/             # Deezer, Songsterr, tempo
│   │   └── actions/              # 20 fichiers de server actions
│   ├── types/
│   │   └── index.ts              # Tous les types (1300+ lignes)
│   └── middleware.ts             # Protection routes + redirections auth
├── public/
│   ├── icons/                    # Icones PWA
│   └── sw-push-handler.js        # Service worker push custom
├── next.config.mjs               # Config Next.js + PWA + caching
├── vercel.json                   # Cron jobs
└── package.json
```

---

## Architecture et patterns

### Pattern page/view
Les pages sont des Server Components qui fetchent les donnees puis les passent a un composant `"use client"` (ex: `*-view.tsx`) :
```
page.tsx (Server Component) → fetch data → <FeatureView data={data} />
```

### Server Actions
Tous les fichiers dans `src/lib/actions/` suivent ce pattern :
```tsx
"use server";
import { createClient } from "@/lib/supabase/server";

export async function myAction(input: InputType) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "Non authentifie" };
  // ... logique metier
  revalidatePath("/some-path");
  return { success: true, data };
}
```

### Supabase clients
- **Server Components / Server Actions** : `createClient()` depuis `@/lib/supabase/server` (cookie-based)
- **Client Components** : `createBrowserClient()` depuis `@/lib/supabase/client`
- **Middleware** : Client specifique dans `@/lib/supabase/middleware`

### Realtime (Supabase)
- **Ouvrir un canal** : toujours `openChannel` (`src/lib/realtime.ts`), jamais `supabase.channel()` + `unsubscribe()` a la main : `channel()` rend le canal du meme nom encore en train de se fermer, et un composant remonte aussitot (Strict Mode, feuille rouverte) n'ecoutait plus rien.
- **Jam Sessions** : Presence tracking + Broadcast (metronome sync, song change) via `useJamSession` hook
- **Band Chat** : postgres_changes (INSERT/DELETE) via `useBandChat` hook
- **Channels** : Pattern `{feature}:{id}` (ex: `band-chat:abc123`, `jam:xyz789`)

### Polices
Servies par l'app : `src/app/fonts.css` et `public/fonts` (memes fichiers que Google Fonts, licence OFL). Ne pas revenir a `next/font/google` avec Next 16.1 : il telecharge les polices a chaque build, et des adresses Google sans extension ont fait echouer les deploiements Vercel le 2026-12-23 (corrige dans Next 16.4). Une nouvelle graisse s'ajoute dans `fonts.css`, avec une empreinte dans le nom du fichier.

### Instruments (multi-instrument)
Chaque musicien declare ses instruments a l'onboarding (`/bienvenue`, impose par `(main)/layout.tsx` tant que `profile_instruments` est vide) et les modifie dans Profil > Reglages > Mes instruments.
- **Valeurs** : enum `instrument` = `guitar | bass | drums | keys | other` (+ `custom_label` pour « autre »). Pas de chant comme instrument d'app ; dans un groupe, le chant passe par le poste « autre » nomme.
- **Libelles, icones, ordres, categories d'exercices par instrument, types de matos par instrument** : `src/lib/instruments.ts` (client + serveur). `getMyPrimaryInstrument()` (serveur, cache par requete) : `src/lib/instruments-server.ts`.
- **Cote client** : `InstrumentsProvider` (monte dans `(main)/layout.tsx`) → `useMyInstruments()` donne `{ instruments, primary, isMulti, plays() }`. Les selecteurs d'instrument (`InstrumentSwitch`) ne s'affichent que si `isMulti`.
- **Statut par instrument d'un morceau** : table `song_parts` (un statut + progression par instrument). `songs.status` / `songs.progress_percent` sont la **synthese** (le meilleur des parties), tenue par trigger : ne jamais les ecrire directement, passer par `updateSong(id, { instrument?, status?, progress_percent? })` (instrument absent = principal). Un morceau cree recoit automatiquement la partie de l'instrument principal (trigger).
- **Sessions** : `practice_sessions.instrument` ; la progression au tempo (`syncSongProgressFromTempo(songId, instrument)`) est calculee par instrument.
- **Exercices** : `exercises.instruments` (vide = pour tous) ; `getExercises()` ne renvoie que ceux de mes instruments (+ les miens).
- **Groupes** : `band_members.instrument` / `instrument_label` = poste tenu dans le groupe (instrument principal par defaut, trigger), modifiable via la RPC `set_band_member_instrument`. Line-up des repetes : `src/lib/rehearsal-lineup.ts`.
- **Accordeur** : guitare + basse (`BASS_TUNING_GROUPS`, detection jusqu'a 28 Hz) ; masque pour batterie/clavier.
- **Badges** : `titles` par instrument dans `src/lib/badges/catalog.ts` (ex. « Corne aux doigts » / « Ampoules aux baguettes » / « Ivoire usé »), via `badgeLabel(id, level, instrument)`.

### Langues (i18n)
Francais et anglais, avec **next-intl sans routage** : pas de prefixe dans les URL, la langue vit dans le cookie `NEXT_LOCALE` et dans `profile_private.locale`.
- **Detection** (`src/i18n/detect.ts`, appelee par le middleware a la premiere visite) : pays de l'IP (`x-vercel-ip-country`) — francais dans les pays francophones, anglais ailleurs ; pays bilingues (BE, CH, CA, LU…) ou pas d'en-tete : langue du navigateur ; a defaut le francais. Un cookie existant n'est jamais ecrase. Changement : Profil > Reglages > Langue (`LocaleSwitcher`, action `setLocale`), ou le selecteur compact des pages publiques (auth, landing, legal, onboarding).
- **Messages** : `messages/{fr,en}/<namespace>.json`, un fichier par domaine. `messages/*/index.ts` est **genere** par `npm run check:i18n` (qui verifie aussi que fr et en ont les memes cles et les memes variables ICU) : le lancer apres tout ajout de cle, avant `tsc`. Les cles sont typees (`src/global.d.ts`) : une cle absente casse la compilation.
- **Ecrire un texte** : jamais de chaine en dur dans l'UI. Client et composants serveur synchrones : `useTranslations("ns")` ; serveur async / server actions : `getTranslations`. Pluriels et variables en ICU (`{count, plural, one {# morceau} other {# morceaux}}`), mise en forme avec `t.rich` (`<strong>`, `<accent>`, `<link>`). Enums (instrument, statut, humeur, type de matos…) : namespace `enums` (``te(`gearType.${type}`)``) ; libelles avec traducteur : `instrumentLabel(entry, te)`, `badgeLabel(id, level, instrument, t)`, etc.
- **Dates et nombres** : `useIntlLocale()` (client) / `getIntlLocale()` (serveur) → `"fr-FR"` / `"en-US"` ; jamais `"fr-FR"` en dur. Prix toujours en EUR (`Intl.NumberFormat` avec `currency: "EUR"`).
- **Erreurs des server actions** : `return { success: false, error: await tErr("cle") }` (`src/i18n/server.ts`, namespace `errors`).
- **Sans requete** (push, cron, emails) : la langue du destinataire, `profile_private.locale` (`recipientLocale()`). `sendPushNotification` accepte un payload fonction `(t, locale) => ({ title, body })` evalue par destinataire. Email de la liste d'attente : `waitlist.locale`, traducteur passe a `waitlistConfirmationEmail`. Emails d'auth Supabase : `locale` est dans les metadonnees du compte (`{{ if eq .Data.locale "en" }}` dans les templates).
- **Contenu en base** : exercices systeme traduits dans `exercises.translations` (`localizeExercise`). Ce que l'utilisateur ecrit (titres, notes) reste tel quel ; quelques valeurs anciennes stockees en francais (unites du plan de la semaine) sont rattrapees a l'affichage.
- **Cas particuliers** : `/offline` est statique (pre-rendue au build) et choisit sa langue cote client (`OfflineIntl`). Le PDF (react-pdf) est rendu hors de l'arbre React : les traducteurs lui arrivent en props. Pages legales : `legal-fr.tsx` (texte de reference) + `legal-en.tsx` (traduction) dans chaque dossier, bandeau « seule la version francaise fait foi » en anglais ; toute modification du texte francais doit etre reportee dans l'anglais.

### Plan gating
- Fonction `requirePaidPlan()` dans `src/lib/actions/plan.ts`
- Composant `ProUpsell` affiche partout pour les features Pro/Band ; `plan="band"` pour une fonction reservee au Band (jam, chat de groupe, fiche technique)
- Verification cote serveur dans les server actions (limites de creation)

### Plan d'un compte, plans offerts et limites Free (migration 20261214_plans_lot_1)
- `profiles.plan` reste la seule source des droits. Il se calcule dans `src/lib/plan-sync.ts` : place Band, abonnement Stripe ou plan offert, le plus haut gagne. `refreshPlan(userId)` le recalcule, `syncSubscription` recopie l'etat Stripe. Ne jamais ecrire le plan ailleurs (sauf les triggers des places et `claim_launch_offer`).
- **Webhook** : chaque evenement relit l'abonnement du client chez Stripe (l'ordre des evenements n'est pas garanti). `active`, `trialing` et `past_due` (relances en cours) ouvrent le plan ; `unpaid`, `incomplete`, `paused` et `canceled` non.
- **Plans offerts** : `plan_grants` (plan, `ends_at`), lisible par soi, `src/lib/plan-grants.ts`. Offre de lancement prise par la RPC `claim_launch_offer` (connexion, callback d'email, accueil) si l'email confirme est parmi les 200 premiers de `waitlist` ; 200 et 3 mois sont en double dans `EARLY_BIRD` (`src/lib/waitlist.ts`). Le cron `practice-reminders` previent 7 jours avant et rend son plan a la fin. S'abonner pendant l'offre a un plan qu'elle couvre : premier paiement a la fin de l'offre (`trial_end`).
- **Limites Free tenues par la base** (triggers) : morceaux `check_free_song_quota` (10 en cours ou maitrises + 20 a apprendre, hors morceaux du repertoire d'un groupe actif dont on est membre ; vaut aussi au changement de statut), covers, matos, setups, envies de matos et albums a ecouter `check_free_quota`, amis `check_friendship_write` (qui verifie aussi que seul le destinataire accepte). Qui depasse deja garde tout. Une action refusee rend `limit` (la fonction en cause) : appeler `announcePlanLimit(result)` (`plan-limit-notice.tsx`), qui affiche le lien vers les tarifs.
- **Tarifs** : une seule adresse, `/pricing`. Connecte, la page de l'app ; sans compte, le middleware y sert `src/app/tarifs` (publique, dans le sitemap), et `/tarifs` y renvoie. Meme vue `PricingView`, meme choix de plan `PlanPicker` (aussi sur `/account/subscription`). Contenu des plans par theme dans `PLANS[plan].groups` (`src/lib/stripe/config.ts`), rendu par `PlanFeatures`. Un lien vers les tarifs passe par `pricingHref(source)`.
- **Mesure d'usage** (migration 20261215_plans_lot_2) : `usage_counters`, des totaux par jour, evenement et fonction, sans personne ni cookie, lus dans `/admin` (30 jours). Listes fermees dans `src/lib/usage-features.ts` ET dans la fonction SQL `track_usage` : ajouter une fonction aux deux. `trackUsage` cote client, `countUsage` cote serveur, `limitReached(message, fonction)` pour un refus du plan Free (compte et rend `limit`). `ProUpsell` demande une `source`.
- **Bloquer quelqu'un** (meme migration) : `user_blocks`, lisible par qui bloque seulement. Un trigger retire l'amitie et les invitations de groupe en attente ; les demandes d'ami et invitations entre les deux sont refusees ; des policies restrictives ferment la vitrine (covers, matos, envies, badges, favoris) a la personne bloquee, et `getPublicProfile` lui rend un 404. `blockedEitherWay` (`src/lib/blocks.ts`, serveur) filtre les recherches : ne jamais envoyer cette liste au navigateur. Bouton en bas du profil, liste dans Reglages > Personnes bloquees. Le forum et les groupes en commun ne changent pas. Le statut `blocked` de `friendships` ne sert plus.
- **Supprimer son compte** (`/profil/reglages/supprimer`, `src/lib/actions/account.ts`) : immediat ; abonnement Stripe arrete d'abord, puis la RPC `delete_account` (service role, tout ou rien), puis les fichiers. Un groupe qui a d'autres membres doit avoir un repreneur, meme sans plan Band (30 jours de grace). Setlists, repetes et fiche technique d'un groupe passent au titulaire ; sujets et reponses du forum restent sans auteur (`author_id` NULL, « Compte supprimé »). Impossible tant qu'on a des articles de blog. Toute nouvelle table qui pointe vers `profiles` doit dire quoi faire a la suppression (`ON DELETE`).

### Inviter par lien (migration 20261219_invite_links)
- `/invitation/<jeton>`, publique, jamais referencee. `band_invite_links` (un par groupe, 7 jours, titulaire et admins, coupe quand un membre part) et `friend_invite_links` (un par personne, permanent, renouvelable). Ecriture par RPC seulement : `renew_band_invite_link`, `delete_band_invite_link`, `renew_friend_invite_link`.
- Regles dans `invite_state` (SQL), lues par `get_invite` (la page, meme sans compte) et `accept_invite` : 5 membres invitations en attente comprises, groupe actif, 5 amis en Free des deux cotes, personnes bloquees (le lien parait invalide, sans dire pourquoi). On entre directement ; push au titulaire et aux admins, ou a l'ami.
- Sans compte : `?invite=` suit de la page du lien a `/login` et `/register`, puis le jeton est garde dans les metadonnees du compte (l'email de confirmation s'ouvre souvent ailleurs) et lu a la fin de `/bienvenue`. Toujours passer par `toInviteToken` (`src/lib/invites.ts`).
- Composants `src/components/invites/` : `InviteLinkPanel` (modales « Inviter » d'un groupe et « Ajouter un ami »), `InviteView`. Actions `src/lib/actions/invites.ts`.

### Uploads fichiers
- **Protocol** : Tus (resumable uploads) vers Supabase Storage
- **Compression video** : FFmpeg WASM pour les fichiers > 50MB
- **Buckets** : `covers` (video/audio, 200MB limit), `avatars` (images)
- **Covers privees** (migration `20261112_private_covers_bucket`) : `covers.media_url` garde le chemin dans le bucket (les anciennes lignes, l'URL publique ; `coverStoragePath` lit les deux). Toute fonction serveur qui renvoie des covers passe ses lignes, lues sous RLS, a `signCoverMedia` ; une cover ne pointe que vers un fichier du dossier de son auteur (trigger `check_cover_media_owner`).

---

## Fonctionnalites detaillees

### Progression au coeur (decembre 2026)
Les sections suivantes, jusqu'a « Dashboard », decrivent ce chantier ; les bilans de session, de semaine, de mois et d'annee sont plus bas, apres « Fonctions Pro ». Maquettes validees : artifact « Ostinara : progression au coeur (maquette) ».

### Parcours guides (`/jouer/parcours`, `/jouer/parcours/<id>`)
- Migration `20261211_guided_paths` : `exercises.system_key` (cle stable des exercices systeme utilises) et `path_enrollments` (un par parcours et par personne ; recommencer remet `started_at`). RLS : Free peut commencer un parcours s'il n'en suit aucun, Pro / Band sans limite (`has_paid_plan`).
- Contenu dans le code : `src/lib/paths/catalog.ts` (14 parcours : niveaux 1 a 3 pour guitare, basse, batterie et clavier, 1 et 2 pour tous ; 5 seances par semaine, puis des jours de bilan), textes dans `messages/*/paths.json` (`catalog.<id>`). Avancement deduit des sessions (`src/lib/paths/server.ts`) : un jour (Paris) depuis le debut avec un exercice du parcours = une seance faite, rien a cocher.
- Niveaux (migration `20261217_paths_levels` : 15 exercices systeme en plus, 34 `system_key` posees en tout par elle) : `level` et `pathNeighbour` dans le catalogue. Rien n'est verrouille, la carte conseille « A faire apres ». Parcours termine : `moveToNextPath` passe au niveau suivant ; Pro / Band gardent le termine, en Free il est quitte (un seul a la fois, meme termine). Un exercice commun fait avancer tous les parcours suivis qui le contiennent.
- `?parcours=<id>` dans Jouer charge la seance du jour comme une routine (file). Tant qu'un parcours attend sa seance du jour, elle devient la session proposee de l'accueil. Entree dans Jouer > Exercices. Actions : `startPath` / `leavePath` (`src/lib/actions/paths.ts`), composants `src/components/paths/paths-view.tsx`.

### Objectifs (`/jouer/objectifs`, `/<id>`, `/<id>/modifier`, `/nouveau`)
- Migration `20261212_goals` : table `goals` (mesure `kind`, cible, instrument ou tous, morceau ou exercice, periode mois / trimestre / annee / dates libres). L'avancement n'est pas stocke : `measureGoal` (`src/lib/goals.ts`, calcul pur) le recompte depuis le debut de la periode, aux jours de Paris ; lecture `getMyGoals` (`src/lib/goals-server.ts`). `reached_at` est ecrit par le service role a la date ou la cible a ete passee, et retire si le journal change pendant la periode ; seul un objectif `free` se coche a la main.
- Mesures : `minutes` (stockees en minutes, saisies en heures), `sessions`, `days`, `mastered`, `song`, `tempo`, `exercise_tempo`, `bpm` (`computeBpmGains`), `covers`, `free`. On modifie la cible, la periode et l'instrument, jamais la mesure. « Termine a X % », jamais « manque » : prolonger (garde la date de debut) ou recommencer (`?depuis=<id>`).
- Free : 2 en cours ou a venir (`FREE_GOAL_LIMIT`), sans tempo ni « En avance / En retard » (`goalPace`). Les limites sont aussi tenues par le trigger `check_goal`.
- **Objectif de tempo date** : la source est `goals` ; `song_parts.goal_bpm` / `goal_date` n'en sont que la copie (trigger `mirror_tempo_goal`), ne jamais les ecrire directement. Un seul ouvert par morceau et instrument.
- Actions `src/lib/actions/goals.ts`, mise en mots `src/lib/goal-format.ts`, composants `src/components/goals/`, textes `messages/*/goals.json`. Entree en fin de bilan de l'annee : `/jouer/objectifs/nouveau?annee=<annee>`.
- **Resume** : `GoalsBlock` (`goals-block.tsx`), les 2 qui finissent le plus tot ou l'invitation a en fixer un, sur l'accueil (sous la semaine), dans le Carnet (sous les dernieres sessions) et dans Profil > Progression.
- **Bilan de session** : `getSessionGoalGains` mesure chaque objectif avec et sans les lignes de la session (3 au plus, l'atteint d'abord), carte `SessionGoals`.
- **Plan de la semaine** : `weeklyShares` (`src/lib/weekly-plan-goals.ts`, pur) donne la part hebdomadaire des objectifs, qui passent avant les idees du plan (« Pour ton objectif : … »). Un retard ne demande pas plus de 1,5 fois la semaine passee (180 min au moins). Pas de part pour un objectif sur un seul instrument, les BPM gagnes, les morceaux maitrises, un exercice ou un objectif libre. Un objectif cree en cours de semaine entre au plan suivant, ou en regenerant.
- **Push** (migration `20261213_goal_events`, `sendGoalPushes` dans `src/lib/notifications/goals.ts`, cron `rehearsal-reminders`) : `goal_reminder` 7 jours avant la fin (periodes d'au moins 28 jours, pas atteint ; le tempo d'un morceau garde `tempo_goal_reminder`), `goal_result` le lendemain de la fin. Un seul par personne meme si plusieurs finissent ensemble, coupes par « Rappels de pratique ». `reminded_at` / `result_notified_at` reserves avant l'envoi, remis a zero quand la date de fin change. Ne pas appeler le cron en local : il ecrit dans la vraie base.
- **Feed** : activite `goal_reached` au choix (`setGoalShared`, sans push), carte `goal-feed-card.tsx` ; retiree par trigger si l'objectif est supprime ou n'est plus atteint.
- **Badge** `parole` (« Parole tenue », 1 / 5 / 15) : `countsAsKept`, mesures par l'app, sur au moins 7 jours, hors objectifs libres. Aucun point de niveau.
- **Bilans** : ecran « Tes objectifs » (`goals-story.tsx`) dans ceux du mois et de l'annee, `closedBetween` (atteints ou finis dans la periode) ; rien dans celui de la semaine.

### Carte des competences
- Calcul pur dans `src/lib/skill-map.ts` (`buildSkillMap`), lecture dans `src/lib/skill-map-server.ts` (`getMySkillMaps`, une carte par instrument joue, le principal d'abord). Score sur 100 par categorie d'exercice de l'instrument (`EXERCISE_CATEGORIES`) : moyenne de la regularite (minutes des 8 dernieres semaines, `practice_session_exercises`, 120 min = plein) et du tempo (meilleur BPM de chaque exercice entre son tempo de depart et sa cible, `user_exercises`) ; sans exercice a tempo, la regularite seule ; jamais travaillee : 0.
- Composant `SkillMapCard` / `ProfileSkillMaps` (`src/components/progress/skill-map-card.tsx`) : barres en 12 frettes triees, categorie la plus faible et un exercice a lancer. En tete de Jouer > Exercices (instrument principal, ouvre la fiche sur place) et dans Profil > Progression. Gratuit.

### Toi contre toi
- `getSelfVersus` (`src/lib/actions/self-versus.ts`) : le mois en cours face au mois dernier arrete au meme jour, compte par `loadRecap` (temps, sessions, jours, BPM gagnes, maitrises, plus longue serie). Composant `SelfVersus` (`src/components/progress/self-versus.tsx`) : troisieme choix du classement dans Commu > Defis (`LeaderboardView`), et bloc dans Profil > Progression. Gratuit.

### Niveau par instrument
- Calcul pur dans `src/lib/level.ts` (`computeLevelPoints`, `levelFromPoints`), lecture sous RLS dans `src/lib/level-server.ts` (`getMyLevels`, `getSessionLevelGain`, cache par requete). Rien n'est stocke, tout l'historique compte.
- Bareme (`LEVEL_RULES`) : 1 pt par minute (180 au plus par jour et par instrument), 5 pts par BPM gagne sur un record (20 BPM au plus par record, le premier tempo d'un morceau ne compte pas), 100 pts par morceau maitrise (une fois par instrument, activites `song_mastered`), 50 pts par semaine bouclee (objectif « minutes » du plan, porte a l'instrument principal). Du niveau n a n + 1 : 200 + 100 × n pts.
- Affiche : carte en tete de l'accueil (instrument principal), gain dans le bilan de session (`LevelGainCard`), « Mes niveaux » dans Profil > Progression (`ProfileLevels`, avec le detail et la regle). Composants : `src/components/level/level-card.tsx`.

### Accueil « Ou j'en suis » (`/accueil`)
- En tete (sous l'encart du bilan de l'annee) : `ProgressBlocks` (`src/components/home/progress-blocks.tsx`), donnees de `getHomeProgress` (`src/lib/home-progress.ts`, a partir des morceaux, stats, plan, routines et badges deja lus par la page) : semaine jour par jour (objectif « minutes » du plan s'il existe) et serie, mois (BPM gagnes via `computeBpmGains`, maitrises, temps contre le mois dernier a la meme date), « Presque la » (morceau non maitrise le plus proche de son tempo, 12 frettes, projection de l'objectif date), prochain badge (`closestBadge`), session proposee.
- Session proposee : la routine la plus recemment modifiee (`/jouer?routine=<id>`), sinon un objectif de la semaine sur un morceau, sinon le morceau le plus proche de son tempo (+2 ou +4 BPM), sinon celui de la derniere session (`/jouer?song=<id>`). Remplace l'ancien bloc « Reprendre ». Viennent ensuite les invitations en attente, puis « A venir ».

### Dashboard (`/dashboard`)
- Salutation avec avatar
- Compteurs : morceaux en cours, maitrises, covers, reviews albums
- 5 dernieres sessions de pratique
- Setlists recentes

### Bibliotheque (`/library`)
- **3 onglets** : Bibliotheque / Wishlist / Playlists
- CRUD morceaux avec recherche dans le catalogue (Deezer) ou saisie manuelle
- Filtres avances : difficulte, accordage, capo
- Tri : date, titre, progression, difficulte
- Chaque morceau stocke : titre, artiste, album, cover, deezer_id, difficulte, statut (synthese) + statut par instrument (`song_parts`), progression %, accordage, capo, tabs URL, notes, BPM cible, donnees de tab Songsterr (tempo, sections)
- **Playlists** : creation, edition, reordonnement, ajout/retrait morceaux
- **Recherche tabs** : integration Songsterr (Pro/Band)

### Progression (`/progress`)
- **2 onglets** : Journal / Statistiques
- **Journal** : historique des sessions avec filtres, timer integre
- **Sessions** : duree, BPM atteint, humeur (5 niveaux emoji), energie (3 niveaux), sections travaillees, objectifs, notes
- **Session passee** : « Deja jouee ? » sous le deroule de Jouer (Session / Setlist) ouvre la modale de fin avec les morceaux ; « Ajouter une session passee » dans le Carnet l'ouvre vide (`openPastSession` / `openManualEntry` du `PracticeSessionProvider`). En saisie manuelle, les morceaux sans duree se partagent le temps total.
- **Exercices d'une session** : leur temps s'ajoute a la ligne sans morceau de la session (creee au besoin) et chacun y est rattache dans `practice_session_exercises` (fiche ou exo express : `exercise_name` / `exercise_category`, migration `20261107_session_exercises`). Le chrono compte le temps par exercice (`setExercise` du provider) comme par morceau ; la progression (`user_exercises`) s'ecrit cote serveur avec la session.
- **Partage** : une session enregistree (chrono ou apres coup) cree l'activite `session_completed` (instantane dans `metadata` : duree, instrument, morceaux + BPM, exercices + BPM, humeur, sections, objectif, notes ; `reference_id` = `session_group_id` ou id de la ligne) et notifie les amis a chaque session. Case « Partager avec mes amis » dans la modale (defaut : `profile_private.share_sessions`, Profil > Reglages). Corriger ou supprimer la session met a jour ou retire l'activite (migration `20261106_session_activity`).
- **Statistiques** :
  - Heatmap calendrier (365 jours)
  - Graphique progression BPM par morceau
  - Distribution des humeurs (pie chart)
  - Repartition du temps par morceau (bar chart)
  - Resume : total sessions, total minutes, streak, plus long streak, morceau le plus pratique
  - Gratuit : heatmap, resume, serie. Pro/Band : courbes de tempo, humeurs, temps par morceau et par instrument (filtre serveur dans `getChartData`)
  - Serie : `computeStreak` (`src/lib/streak.ts`), seule regle de l'app, jours de Paris. Un jour manque ne la casse pas et ne l'augmente pas, deux la cassent. Stats, profil public, badges, rappels et defis passent par la.

### Boucle et ralenti (« Travailler un passage »)
- Migration `20261216_practice_loops`. Dans Jouer, sous la tab du morceau choisi (`practice-player-section.tsx`, `/jouer?song=<id>&lecteur=1` l'ouvre deplie, bouton sur la fiche du morceau). Lecteur : `src/components/practice/practice-player.tsx`, regles pures dans `src/lib/practice-loop.ts`.
- **Le fichier du musicien reste sur son appareil** (`src/lib/offline/practice-files.ts`, base IndexedDB `ostinara-practice`, cle `<compte>:<morceau>`, 300 Mo) : jamais envoye, c'est souvent l'enregistrement du commerce. Les autres sources viennent du compte (`getPracticeSetup`) : prises, covers, et enregistrements de ses groupes relies a la fiche du morceau. Deezer ne permet ni boucle ni ralenti.
- Ralenti (40 a 120 %, `playbackRate` + `preservesPitch`) gratuit ; boucle, montee de vitesse (+ step % toutes les N boucles, reglages dans `ostinara_speed_ramp`) et boucles gardees (`song_loops`, liees a leur `source`) Pro / Band.
- BPM affiche seulement pour son fichier (tempo de la tab, sinon de l'enregistrement, sinon la cible) : celui d'une prise n'est pas connu. Chrono en cours, le plus haut tempo tenu (une boucle finie, ou 20 s d'ecoute) preremplit la modale de fin de session.

### Partitions PDF
- Pro / Band, 5 par morceau, 25 Mo chacune. **Gardees sur l'appareil, jamais envoyees** (droits d'auteur, comme les fichiers du lecteur) : `src/lib/offline/song-sheets.ts`, base IndexedDB `ostinara-sheets` (fiches et fichiers separes), effacee a la suppression du compte. La limite de plan ne se tient donc que dans l'app ; qui repasse en Free garde la lecture.
- Une partition se retrouve par l'id du morceau ou par titre + artiste (`rehearsalSongKey`) : la meme s'ouvre dans Jouer et sur la fiche du repertoire d'un groupe (« Mes partitions », jamais partagees avec le groupe ; c'est le plan de la personne qui compte).
- Composants `src/components/sheets/` : `SongSheetsSection` sous la tab dans Jouer (`/jouer?song=<id>&partition=1` l'ouvre, bouton sur la fiche du morceau), `SongSheets`, `SheetFullscreen` (toucher a droite / a gauche, fleches et Page suivante pour les pedales Bluetooth, page entiere ou pleine largeur, ecran allume), a reprendre pour le mode scene.
- pdf.js en version `legacy` (`src/lib/pdf.ts`), charge au premier usage ; son worker est exclu du precache et garde par la regle `pdf-worker` de `next.config.mjs`. Installer un paquet avec `--legacy-peer-deps=false` : sinon npm retire `webpack` du lockfile.
- Usage : fonction `sheets` (migration `20261218_sheets_usage`, qui ne change que `track_usage`).

### Paroles et accords (migration 20261220_song_charts)
- Deux feuilles : la mienne par morceau de ma biblio (`song_charts`, lisible par soi seul, a part de `songs` que les amis lisent) et celle du groupe par fiche du repertoire (`band_song_charts`, lue par tout membre, ecrite dans un groupe actif, refus si elle a change depuis l'ouverture). `chart_settings` : mes reglages de lecture (transposition ; duree de defilement et feuille preferee pour le mode scene). Gratuit.
- Format : texte, accords entre crochets devant la syllabe (`[Am]`, `[Lam]`), partie seule sur sa ligne (`[Refrain]`). Tout le calcul est dans `src/lib/chart.ts` (pur) : lecture, transposition, conversion d'un collage avec les accords au-dessus. Ne jamais chercher de paroles en ligne.
- Actions `src/lib/actions/charts.ts`, composants `src/components/charts/` : `ChartPanel` (onglet Paroles de la fiche morceau, section de Jouer, fiche du repertoire), `ChartView` (tout en `em`, la taille suit le conteneur), `ChartEditor`. Un texte non enregistre est garde dans le navigateur.

### Mode scene (`/scene/<setlist>`)
- Hors de la navigation de l'app : un morceau par ecran, en grand. Donnees de `getStage` (`src/lib/stage-server.ts`) : la feuille du groupe ou la mienne (`chart_settings.prefer_mine`), notes de la ligne et de mon poste, structure s'il n'y a pas de feuille. Droits : tout membre d'un groupe actif ; Pro / Band sur ses propres setlists (la page refuse sinon).
- Defilement (`src/lib/stage.ts`) : la duree du morceau, sinon sa structure au tempo, sinon deux mesures par ligne ; + et - reglent `chart_settings.scroll_seconds`. Toucher le texte lance ou arrete ; pedale (Page suivante, fleches) : un ecran, puis le morceau suivant ; espace : lecture.
- **Sans reseau** (`src/lib/offline/stage.ts`) : la page range sa propre copie dans le cache `pages` du service worker (7 jours) et s'ajoute a la liste de `/offline`. Y aller par un vrai chargement (`<a>`), pas par `Link`. Un reglage change sans reseau attend dans le navigateur et part a la prochaine ouverture. Tout est efface a la deconnexion.

### Fonctions Pro (progression)
- **Montee de tempo** (`src/components/practice/metronome/tempo-ramp.tsx`) : sous le metronome de Jouer (`userPlan` passe a `Metronome`), depart, pas, toutes les N mesures (premiers temps via `onBeat`) ou N secondes, plafond ; relance repart du depart. Reglages dans le navigateur (`ostinara_tempo_ramp`). Free : `ProUpsell`.
- **Objectif date** (migration `20261202_pro_tempo_goals_and_takes`) : `song_parts.goal_bpm` + `goal_date` (les deux ou aucun), par instrument, copie de la table `goals` (voir **Objectifs**), action `setTempoGoal` (`src/lib/actions/pro.ts`, poser = Pro, retirer = tous). Projection en avance / en retard : `projectTempoGoal` (`src/lib/tempo-goals.ts`, allure des 4 dernieres semaines). Rappel `tempo_goal_reminder` 7 jours avant si le tempo n'est pas atteint (cron `rehearsal-reminders`, `goal_reminded_at` remis a zero quand l'objectif change, rien si `practice_reminders` est coupe). Bloc `TempoGoalBlock` sous le tempo de la fiche morceau.
- **Prises privees et comparaison** : `song_takes` (soi seul, ajout selon le plan par RLS `can_add_take` : Free en garde 2, sur un seul morceau, lecture et suppression gardees apres un retour en Free), fichiers dans le bucket `covers` au chemin `<moi>/takes/<morceau>/` (comptes dans les 20 Go, trigger `check_song_take`), envoi `uploadSongTakeFile`. Onglet « Prises » de la fiche : prises + covers du morceau, comparaison `TakeCompare` (cote a cote, ou bascule A / B au meme moment avec decalage).
- **Avant / apres** (migration `20261210_before_after`) : bloc en tete de l'onglet Prises (premiere prise contre la derniere, `BeforeAfterBlock` dans `song-takes-panel.tsx`), « Comparer » et « Partager avec mes amis ». Le partage cree l'activite `before_after` (une par morceau, `shareBeforeAfter` / `unshareBeforeAfter` dans `src/lib/actions/pro.ts`, sans push) ; les prises restent privees, `attachBeforeAfter` (`src/lib/actions/activities.ts`) signe leurs liens au service role pour la carte du feed, seulement si elles sont a l'auteur. Supprimer une des prises retire la carte. Prise proposee : « Garder une prise de depart » dans le bilan de session si le morceau n'en a aucune, « Garder une prise d'arrivee » quand il vient d'etre maitrise (bilan de session et etape « morceau maitrise »).
- **Export** (`/api/export`, Pro, Profil > Reglages > Mes stats et donnees) : ZIP sans compression (`src/lib/zip.ts`, CSV `;` + BOM, formules neutralisees) avec `stats/` (resume, temps par morceau, par mois, par instrument), sessions, morceaux, exercices en CSV et tout ce qui appartient a la personne en JSON, lu sous RLS. Un compte Free obtient une copie gratuite sur demande (politique de confidentialite, droits d'acces et de portabilite).

### Bilans de la semaine et du mois (`/bilan/semaine/<lundi>`, `/bilan/mois/<AAAA-MM>`)
- Migration `20261209_period_recaps` (`profile_private.recap_seen_week/month`, `recap_notified_week/month`). Bornes, disponibilite et ecrans : `src/lib/period-recap.ts` ; donnees : `getPeriodRecap` (`src/lib/actions/period-recap.ts`), qui reutilise `loadRecap` (`src/lib/recap-data.ts`, partage avec le bilan de l'annee) et `buildYearRecap` sur la periode.
- Stories courtes (`period-recap-stories.tsx`, coque commune `stories-kit.tsx`) : temps (compare a la periode d'avant), progression, morceau de la periode, morceaux du mois un par un (mois), badges, recap. Semaine gratuite ; mois Pro / Band (`ProUpsell` sinon).
- Semaine prete le dimanche (push a 19 h), mise en avant jusqu'au mardi ; mois pret le 1er (push a 10 h, Pro / Band seulement), mis en avant 7 jours. Encart sur l'accueil (`PeriodRecapBanner`) si l'on a joue sur la periode et qu'il n'a pas ete ouvert, apres celui du bilan de l'annee. Push par le cron `planning` (`claimPeriodRecapPushes`, `src/lib/notifications/period-recaps.ts`), coupes par « Rappels de pratique ». En dev, une periode en cours s'ouvre aussi.

### Bilan de fin de session
- Apres la modale de saisie, seulement pour une session au chrono (`PracticeSessionProvider`, `mode === "timer"`) : `SessionDebriefSheet` (`src/components/practice/session-debrief-sheet.tsx`) lit `getSessionDebrief(sessionKey)` (`src/lib/actions/session-debrief.ts`, calculs purs dans `src/lib/session-debrief.ts`). `createPracticeSession` renvoie `sessionKey` (groupe ou ligne seule), remonte par `saveSession` et `onSuccess(sessionKey)`.
- Records : meilleur tempo de la session contre le meilleur d'avant, par morceau et instrument (exercices : contre leurs sessions d'avant). Courbe du tempo reservee a Pro / Band (`ProUpsell` sinon). Semaine (objectif « minutes » du plan de la semaine, sinon semaine passee a la meme date), serie avant / apres, badge a paliers le plus proche (au moins a moitie), suggestion (monter de 2 ou 4 BPM, ou tempo vise atteint).
- « Planifier demain » cree une session planifiee a l'heure pleine (`createPlannedSession`) ; « Garder une prise » ouvre `/biblio?song=<id>&onglet=prises`. La proposition d'enregistrer le deroule en routine attend la fermeture du bilan.

### Bilan de l'annee (`/bilan/<annee>`)
- Migration `20261208_year_recap`. Calcul pur dans `src/lib/year-recap.ts` (`buildYearRecap`, ecrans `recapScreens`, grands chiffres `recapHighlights`), lecture sous RLS dans `src/lib/actions/year-recap.ts` (`getYearRecap`, `getYearRecapAccess`, `markYearRecapSeen`, `setYearRecapShared`), mise en mots partagee `src/lib/year-recap-format.ts`. Rien n'est stocke a part `profile_private.recap_seen_year` / `recap_notified_year` (service role).
- Stories plein ecran (`src/components/year-recap/year-recap-stories.tsx`, couleurs de la charte figees, les deux themes pareils) ; un ecran sans matiere est saute ; moins de `RECAP_MIN_SESSIONS` (3) sessions : version courte. Gratuit pour tous.
- Ouvert a tous a partir du 28 decembre (Paris), a l'equipe (staff) et en dev avant ; encart en tete de l'accueil jusqu'au 31 janvier tant qu'il n'a pas ete ouvert, puis lien dans Profil.
- Image 1080 × 1920 : `/api/bilan/<annee>/image` (next/og, la sienne seulement), partagee par `navigator.share` ou telechargee. Activite `year_recap` au choix (case en fin de bilan), sans push, carte `year-recap-card.tsx`.
- Push `year_recap` une fois, au premier passage du cron `practice-reminders` dans la periode, a qui a joue dans l'annee et n'a pas coupe « Rappels de pratique » (`src/lib/notifications/year-recap.ts`).

### Sessions planifiees
- Migration `20261204_planned_sessions`, `src/lib/actions/planned-sessions.ts`, section en tete du Carnet (`planned-sessions-section.tsx`) et modale `plan-session-modal.tsx`. Depuis une fiche morceau (`/jouer?plan=<songId>`), une routine ou un objectif de la semaine ; les rappels ouvrent `/jouer?planned=<id>`, qui charge le programme (`plannedProgram`).
- `planned_sessions` (le rendez-vous) et `planned_session_people` (une ligne par personne : reponse, etat, rappel, fuseau). Pas d'ecriture directe : RPC seulement, sauf supprimer la sienne. L'organisateur modifie ; deplacer redemande sa reponse a l'invite.
- Free : 3 a venir. Pro / Band : recurrence (une ligne par seance, `series_id`, 104 au plus) et un ami invite, quel que soit le plan de l'invite ; ne compte pas dans ses 3. Plus amis : l'invitation tombe (trigger).
- Une session enregistree coche le creneau le plus proche (2 h avant a 6 h apres, trigger `complete_planned_session`), l'effacer le decoche. Une repete confirmee ne coche rien.
- **Agenda** (migration `20261205_calendar_feed`) : `loadAgenda` (`src/lib/agenda.ts`) reunit sessions planifiees, repetes (participant, pas « decline ») et concerts, toujours filtre sur l'utilisateur car l'abonnement lit sans RLS. Segment Agenda de Jouer (`agenda-view.tsx`, `/jouer?vue=agenda`), bloc « A venir » de l'accueil, alerte dans la modale quand une session tombe sur une repete ou un concert. Abonnement Pro / Band : `/api/agenda/<token>.ics`, lien secret renouvelable (`calendar_feeds`), vide si le compte repasse en Free.
- **Rappels** : `/api/cron/planning`, appelee toutes les 5 min par Supabase Cron (secrets Vault `app_url` et `cron_secret`) ; les RPC `claim_*` (service role) reservent avant l'envoi. Rappel (0, 15, 60 ou 1440 min), relance unique entre 20 h et 22 h, repete dans l'heure, sans-reponse 24 a 48 h avant, « Raconte la repete ». Le rappel de pratique quotidien se tait un jour ou une session est planifiee.
- **Reglages** : `profile_private.notify_planned`, `notify_planned_missed`, `notify_rehearsals` ; par groupe `band_members.rehearsal_notifications` (RPC `set_band_rehearsal_notifications`). Les push de repete passent par `rehearsalRecipients` (pas les sondages ni les taches).

### Sessions en direct (`/commu/direct/[id]`)
- Migration `20261115_live_sessions`. Le chrono reste dans `PracticeSessionProvider` ; `live_sessions` (une ligne par musicien, ecrite par le service role) recopie ce que les amis en voient, `src/lib/actions/live-sessions.ts`. Rien pour qui a coupe `share_sessions`.
- **Notification** : « X joue en ce moment » (`friend_playing`, `src/lib/notifications/live-sessions.ts`), une minute apres le lancement via `after()` : annuler avant ne previent personne. Cote reception : `profile_private.notify_friends_playing` (Profil > Reglages). « Session terminee » reprend le meme tag et remplace sans bruit le debut pour qui l'a recu (`takeLiveSessionAudience`, `renotify`).
- **Selon le plan de celui qui regarde** : Pro/Band voient le chrono, le morceau, le tempo, qui regarde et le chat (RLS + Realtime, `useLiveSessionState` / `useLiveAudience` / `useLiveChat`) ; Free n'a aucun droit de lecture et recoit un instantane du serveur (qui, instrument, depuis quand) avec `ProUpsell`. Un musicien Free voit combien d'amis le regardent, sans chat ; ses amis abonnes y discutent entre eux.
- **Fin** : `ended_at` plutot que suppression (ceux qui regardent recoivent l'UPDATE), messages effaces. Sans nouvelle depuis 12 h (`LIVE_SESSION_TTL_MS`), la session n'est plus en direct ; le cron `practice-reminders` purge les lignes.

### Mode Practice (`/practice`)
- Selection de morceau pour pratiquer
- **Metronome integre** :
  - BPM ajustable (tap tempo disponible)
  - Signatures rythmiques : 4/4, 3/4, 6/8, 2/4, 5/4, 7/8, 12/8
  - Subdivisions : none, eighth, triplet, sixteenth
  - Pattern d'accents personnalisable
  - Mode silence (beats silencieux selectionnables)
  - Visualiseur de beat
  - Web Audio API (OscillatorNode + GainNode)
- **Exercices** :
  - Categories : scales, arpeggios, picking, chord_changes, fingerstyle, technique, rhythm, rudiments, grooves, fills, independence, slap, walking_bass, voicings, reading (ordre et sous-ensemble par instrument : `EXERCISE_CATEGORIES` dans `src/lib/instruments.ts`)
  - Exercices systeme pre-definis (guitare, basse, batterie, clavier, et mise en place pour tous) + exercices custom, chacun pour un instrument ou pour tous
  - Progression BPM : starting_bpm → target_bpm avec increment
  - Suivi de progression par exercice (best BPM, total minutes)
  - Partage d'exercices avec les amis

### Covers (`/covers`)
- Upload video/audio avec drag & drop
- Visibilite : suit le profil (Public sur un profil public, Amis sur un profil prive), case « Reservee a mes amis » ; `private` (moi seul) reste pour les anciennes
- Filtrage par visibilite
- Modal de detail : lecture, telechargement, modification visibilite, suppression
- Limite : 3 pour Free, 20 Go par personne en Pro/Band (taille lue dans `storage.objects`, RLS + trigger, migration `20261126_usage_caps`)

### Albums (`/albums`)
- Reviews d'albums avec note 1-10 et texte (max 2000 caracteres)
- Recherche albums via le catalogue (Deezer)
- Recommandations d'albums (Pro)
- CRUD reviews (gratuit)
- Feed des reviews des amis
- Plan gate : seules les recommandations sont Pro/Band
- **Classement des albums d'un artiste** (gratuit, migration `20261207_artist_tier_lists`) : section sur `/artists/[id]` (`artist-tier-list.tsx`), onglets Commu / Moi / un ami (`?classement=commu|moi|<pseudo>`), tiers S a D. Regles dans `src/lib/tier-list.ts` : 9-10 = S, 7-8 = A, 5-6 = B, 3-4 = C, 0-2 = D ; commu : tier selon la moyenne brute, ordre dans le tier par moyenne bayesienne (`COMMUNITY_PRIOR_WEIGHT` notes a la moyenne de l'artiste). Seuls les albums notes de la discographie entrent ; une note d'une autre edition du meme album (Deluxe, Remastered…) compte pour l'album affiche, rapprochee par la cle `normalize` de la discographie (`src/lib/album-editions.ts`, `fetchArtistReviews` : une note par personne et par album, l'edition affichee d'abord) ; c'est aussi vrai pour « Écouté », « Toi et l'artiste », les moyennes de la commu (`getArtistCommunityStats`) et la fiche album (`getAlbumCommunityStats`, `getMyAlbumReview`, `getFriendsAlbumReviews` prennent un `AlbumPageRef` : ma note d'une autre edition s'y affiche avec « Noté sur l'édition … », et ses preferes sont ramenes sur les titres affiches par `trackKey`, qui n'ignore que « Remastered », une version live reste distincte). Le sien suit ses notes tant qu'il n'est pas ajuste (glisser-deposer ou toucher puis choisir) ; enregistre, `artist_tier_lists.placements` garde tier, ordre, titre et pochette (le profil retrouve la note sans Deezer), un album note ensuite entre dans le tier de sa note. Ecart affiche par album (moi vs commu, ami vs moi). Lisible par soi et ses amis (RLS). Premier enregistrement = activite `artist_ranked` (sans push), mise a jour ensuite, retiree par « Revenir a mes notes ». Profil : « Mes classements » sur `/profil`, « Ses classements » dans l'onglet Albums d'un ami (`getUserTierLists`). Actions : `src/lib/actions/tier-lists.ts`.
- **Encyclopedie** (gratuit) : sur `/albums/[id]` fiche Wikidata (sortie originale, studio, production, genre, label, album precedent/suivant) + article Wikipedia (intro, sections repliables) ; sur `/artists/[id]` line-up (qui joue quoi, « Ton poste ») + fiche + article. Service `src/lib/services/wikipedia.ts`, composants `src/components/albums/encyclopedia.tsx` (serveur, Suspense) / `wiki-panel.tsx` / `band-lineup.tsx`

### Equipe editoriale et blog
- **Equipe** : `profiles.staff_role` = `admin` (nomme les autres) | `editor` (ecrit sur le blog, modere). Jamais ecrit depuis le navigateur (trigger) : RPC `set_staff_role` / `review_staff_application` (admins). Policies via `is_staff()` / `is_staff_admin()`. Premier admin a la main dans le SQL editor (cf. migration `20261101_staff`). Demande : Profil > Reglages > « Ecrire pour Ostinara » (`/profil/reglages/equipe`, table `staff_applications`) ; examen sur `/admin`. Actions : `src/lib/actions/staff.ts`.
- **Blog** (migration `20261102_blog`) : `blog_posts` (contenu = JSON Tiptap, rendu par `src/components/blog/blog-content.tsx` en liste blanche, jamais de HTML stocke ; `locale` + `translation_group` pour les traductions ; publie = `status = 'published'` et `published_at` passe, une date future programme) et `blog_comments`. Bucket `blog` (images, ecriture equipe). Actions : `src/lib/actions/blog.ts`.
- **Pages** : publiques `/blog`, `/blog/[slug]`, `/blog/rss.xml` (sans compte, referencees : `sitemap.ts`, `robots.ts`, JSON-LD, hreflang) ; connecte, elles redirigent vers `/commu/blog` et `/commu/blog/[slug]`. Editeur (equipe) : `/commu/blog/ecrire` et `/commu/blog/ecrire/[id]`. Blocs propres : morceau (`songEmbed`, « Ajouter a ma biblio »), exercice systeme (`exerciseEmbed`, recopie fr/en, « Le travailler dans Jouer » → `/jouer?exercise=`) et metronome (`metronomeEmbed`), cf. `src/lib/blog/document.ts`. Les brouillons s'enregistrent tout seuls (4 s apres la derniere frappe) ; jamais un article en ligne ou programme.

### Forum
- Migration `20261103_forum` : `forum_topics` (texte brut, `slug` = titre + suffixe aleatoire, `locale`, rubrique `forum_category`, jusqu'a 4 photos du bucket `forum`, `gear` = fiche du Matos recopiee sans serie ni prix, `solved_reply_id` = meilleure reponse choisie par l'auteur, drapeaux `is_pinned/is_locked/is_hidden` reserves a l'equipe), `forum_replies` (`vote_count` tenu par trigger), `forum_reply_votes` (pas pour soi), `forum_reports` (signalements, traites par l'equipe). Les triggers BEFORE filtrent ce que chacun peut changer et limitent a 5 sujets / 60 reponses par 24 h hors equipe ; ils ne sont pas SECURITY DEFINER (ils lisent `current_user`), les compteurs AFTER le sont.
- Recherche : RPC `search_forum_topics(p_query, p_locale, p_any_word, p_limit)` (tsvector 'simple', bilingue) ; `p_any_word` sert « Ces sujets ressemblent au tien ».
- Pages : publiques `/forum`, `/forum/[slug]` (JSON-LD DiscussionForumPosting, recherches en noindex), dans l'app `/commu/forum`, `/commu/forum/[slug]`, `/commu/forum/nouveau`, `/commu/forum/[slug]/modifier`, `/commu/forum/moderation` (equipe). Filtres dans l'URL (`?q=&rubrique=&filtre=sans-reponse|resolus&langues=toutes&page=`), cf. `parseForumParams` dans `src/lib/forum.ts`. Actions : `src/lib/actions/forum.ts`. Push : `forum_reply` (a tous ceux qui suivent le sujet), `forum_solved` (a l'auteur de la reponse choisie), `forum_mention`.
- Suivre : `forum_topic_follows` (l'auteur et ceux qui repondent suivent d'office, trigger ; `following = false` = desabonne, une nouvelle reponse ne reabonne pas). Les abonnes se lisent avec le service role.
- Mentions `@pseudo` (sujets et reponses) : `src/lib/mentions.ts` (pseudos `[A-Za-z0-9_.-]`, 10 max par message), saisie assistee `MentionTextarea` (participants du sujet d'abord), rendu dans `PlainText` (seuls les pseudos existants ressortent). Une personne mentionnee recoit la mention, pas en plus la notification d'abonne. Les modifications ne re-notifient pas.
- Badge « Coup de main » (`entraide`, famille commu, 1 / 10 / 25) : musiciens distincts dont le sujet a ete resolu par ma reponse, date `forum_topics.solved_at`.

### Setlists (`/setlists`)
- **3 onglets** : Setlists / Groupes / Repetitions
- **Setlists** :
  - Personnelles ou liees a un groupe
  - Items : morceaux (avec BPM, notes, sections jouees, tabs URL) ou separateurs de section
  - Drag & drop pour reordonnement (dnd-kit)
  - Export PDF (@react-pdf/renderer)
  - Ajout de morceaux depuis la collection personnelle ou celle des membres du groupe
- **Droits d'un groupe** (migration `20261119_band_access`, `src/lib/band-access.ts`) : c'est le plan du titulaire qui compte, plus celui de chaque membre. Tant qu'il a le plan Band, tout le groupe a jam, chat, repetes, setlists et fiche technique. S'il le quitte : 30 jours de grace (`bands.plan_lapsed_at`, tenu par la base), puis lecture seule (`band_is_active`, RLS) jusqu'a ce qu'il reprenne le plan ou transfere le groupe a un membre qui l'a (`transfer_band_ownership`). 5 membres au plus (migration `20261120_band_plan_five_people`), invitations en attente comprises ; le titulaire et les admins invitent.
- **Groupes (Bands)** :
  - Creation avec nom, description, cover
  - Roles : owner, admin, member
  - Invitation de membres
  - Gestion des membres (changer role, retirer)
  - Setlists partagees au sein du groupe
  - Notifications des setlists du groupe (`src/lib/notifications/band-setlists.ts`, migration `20261113_band_setlist_notifications`) : creation et suppression tout de suite aux membres (plus aux amis) ; les modifications sont notees dans `setlist_change_log` et partent en un resume quand l'auteur a fini (90 s de calme, minuteur dans `after()`, rattrapage des resumes restes en plan au geste suivant). Chacun coupe pour un groupe : `band_members.setlist_notifications`, RPC `set_band_setlist_notifications`, interrupteur sous les setlists de la page du groupe. Si la setlist est celle de la prochaine repete, ceux qui y vont (pas « decline ») recoivent le resume meme coupe, dans une version qui nomme la repete.
  - Historique d'une setlist de groupe : le meme journal, garde sans limite et lisible par les membres (RLS). « Modifiee par Lea il y a 2 h » sous le titre et section Historique en bas de `/setlists/[id]` (`getSetlistHistory`, un lot = un resume, `src/components/setlists/setlist-history.tsx`). Resume partage notif / page : `src/lib/setlist-changes.ts` (textes `setlists.changes`).
- **Repetitions (Rehearsals)** :
  - Planification : date, lieu (avec URL), setlist associee, notes
  - RSVP : invited, accepted, declined, maybe
  - Recurrence : none, weekly, biweekly, monthly
  - Chat par repetition, ou general au groupe (puce Chat de la page du groupe, plan Band, RLS comprise)
  - **Chat et notifications** (migration `20261206_chat_notifications`) : envoi par les server actions `sendBandMessage` / `sendJamMessage` (affiche tout de suite, push dans `after()`, `src/lib/notifications/chat-messages.ts`). Un push par message aux autres membres (`band_message`, tag par fil, ouvre `?chat=1` ou `?onglet=chat`), sauf ceux qui ont coupe « Notifications du chat » pour ce groupe (`band_members.chat_notifications`, RPC `set_band_chat_notifications`, interrupteur en tete du chat) ; le chat d'une jam previent ses participants actifs (`jam_message`, sans son si la jam est deja a l'ecran). `useBandChat` se monte dans la page, pas dans le panneau, et rattrape les messages manques a chaque reconnexion.
  - Export iCalendar (.ics)
  - Rappels automatiques par push (cron daily 8h UTC)
- **Series de repetes** (migration `20261123_rehearsal_series_tasks`) : supprimer « toutes » garde les repetes racontees ; supprimer la premiere seule rattache les suivantes a la plus ancienne. Une tache assignee a qui quitte le groupe revient au groupe entier (trigger).
- **Modifier une repete a venir** (migration `20261203_rehearsal_editing`, `edit-rehearsal-modal.tsx`, `updateRehearsal(id, input, "one" | "following")`) : reserve a l'auteur, au titulaire et aux admins (trigger `check_rehearsal_edit`), comme l'annulation ; les notes (`updateRehearsalNotes`, sans push) et le compte rendu restent ouverts a tout membre. Deplacee, elle remet les presences a « invited » (trigger), sauf celle de qui la deplace. `rehearsals.time_zone` = fuseau de qui l'a creee : heure des push (`rehearsalDateLabel`) et des series (`src/lib/rehearsal-series.ts`, `src/lib/time-zone.ts`), jamais celle du serveur. Push : `notifyRehearsalEvent` (`src/lib/notifications/rehearsals.ts`), un seul par personne pour une serie ; `rehearsal_declined` a l'auteur.
- **Raconter une repete** (migration `20261122_rehearsal_logs`, `src/lib/actions/rehearsal-logs.ts`, `src/lib/rehearsal-log.ts`, page `/commu/groupes/[bandId]/raconter`, `?repete=` pour une repete existante ; `/commu/groupes/raconter` choisit le groupe depuis Jouer) : une repete planifiee ou jamais planifiee recoit un compte rendu, c'est la meme ligne de `rehearsals` (`logged_at`, `duration_minutes`). Tout membre d'un groupe actif peut l'ecrire ou le corriger (RPC `save_rehearsal_log`, sous RLS). Deux corrections simultanees ne s'ecrasent pas : le formulaire renvoie le `updated_at` lu a l'ouverture, et la RPC repond `conflict` (avec `rehearsals.updated_by`) si la repete a change depuis (migration `20261127_rehearsal_log_fixes`). Corriger la date deplace les sessions liees et l'activite (trigger `follow_rehearsal_date`) ; une repete racontee ne part pas dans le futur.
  - **Presents** : `rehearsal_attendees` (a cote de l'intention RSVP). Etre tague ne touche pas aux statistiques : le musicien confirme (`confirmRehearsalAttendance`, « Tu y etais ? », aussi depuis Accueil et en lecture seule), ce qui cree sa session (`practice_sessions.rehearsal_id`), le temps partage entre les morceaux joues ; ce qui n'est pas dans sa biblio va sur la ligne sans morceau. Seule l'insertion de la session ecrit « confirmed » (trigger) : le musicien ne peut pas l'ecrire lui-meme, et une session ne se relie qu'a une repete ou il est tague, une seule fois. Effacer sa session (ou la detacher) remet sa presence a confirmer et retire son activite (trigger) ; effacer la repete garde les sessions. Le journal du groupe ne compte que les presents confirmes.
  - **Verdicts** : `rehearsal_songs.verdict` (`rework` / `solid` / `ready`). L'etat du set d'une setlist de groupe est le dernier verdict de chaque morceau (`setlistReadiness`, retrouve par ligne de setlist ou par `song_key`).
  - **A bosser** : `rehearsal_tasks`, attribue a un membre (push) ou au groupe, a cocher par tout membre, repris sur la page du groupe avec le journal et les chiffres (`getBandRehearsalJournal`).
  - **Feed** : activite `rehearsal_logged` a la confirmation si « Partager » est coche, sans notes ni verdicts et sans push aux amis ; une carte par ami, chacune avec ses reactions et commentaires. Badge `repete` (1 / 10 / 50).
- **Prets pour la repete** (migration `20261124_setlist_member_readiness`, `src/lib/actions/setlist-member-readiness.ts`, panneau `setlist-member-readiness-panel.tsx`) : sur une setlist de groupe et une repete a venir, les morceaux en lignes et les musiciens en colonnes, avec le statut et le pourcentage de chacun sur le poste tenu dans le groupe. `songs` et `song_parts` ne se lisent qu'entre amis : tout passe par la RPC `get_setlist_member_readiness`, reservee aux membres et limitee aux morceaux de la setlist. Le morceau d'un membre se retrouve par la ligne de setlist, puis `deezer_id`, puis `song_match_key` (titre + artiste). Chacun change sa colonne (`setMySetlistSongStatus`), ce qui ajoute le morceau a sa biblio s'il manque ; en groupe en lecture seule, on regarde seulement.
- **Repertoire du groupe** (migration `20261128_band_repertoire`, `src/lib/actions/band-songs.ts`, `src/lib/band-songs.ts`, composants `src/components/repertoire/`, pages `/commu/groupes/[bandId]/repertoire` et `/repertoire/[songId]`) : une fiche par morceau et par groupe (`band_songs`, unique par `song_match_key`) avec tonalite (`key_note` 0-11 + `key_mode`), tempo, accordage, capo, structure (meme forme que `played_sections`), notes du groupe, lien de tab et version de reference ; une note par musicien sur son poste (`band_song_notes`, chacun la sienne). Un morceau ajoute a une setlist du groupe entre tout seul dans le repertoire (trigger `link_setlist_item_to_band_song`, `setlist_items.band_song_id`), comme un morceau joue dans un compte rendu de repete (`save_rehearsal_log`, seulement ceux qui n'y etaient pas encore, pour qu'une fiche supprimee ne revienne pas ; migration `20261129_rehearsal_songs_repertoire`) ; on peut aussi en ajouter a la main. Le compte rendu propose le repertoire avant le catalogue. La fiche donne les valeurs par defaut : une ligne de setlist les surcharge (`withBandSongDefaults` : tempo, sections, lien de tab), y compris dans la jam, qui montre aussi la tonalite et ma note (`JamSongSheet`). Tout membre d'un groupe actif modifie (RLS), avec « Modifiee par X » et refus si la fiche a change depuis l'ouverture du formulaire ; lecture seule en groupe inactif. La fiche montre le dernier verdict de repete et l'etat de chacun sur son poste (RPC `get_band_song_readiness`). Pas de push.
- **Demos et enregistrements** (migration `20261130_band_recordings`, `src/lib/actions/band-recordings.ts`, `src/lib/band-recordings.ts`, composants `src/components/recordings/`, pages `/commu/groupes/[bandId]/enregistrements` et `/[recordingId]`) : audio ou video du groupe (`band_recordings` : titre, type demo / repete / concert / autre, note), relie au besoin a une fiche du repertoire et/ou a une repete (sections sur la page du groupe, la fiche et la repete passee). Bucket prive `band-recordings`, chemin `<groupe>/<auteur>/<fichier>`, 500 Mo par fichier (envoi Tus, video compressee comme les covers, ou prise au micro : `useLongRecorder`, 3 h au plus, ecran allume), liens signes 6 h (`signBandRecordingMedia`, lecture + telechargement), fichiers effaces par le service role apres la ligne (et le dossier avec le groupe, `deleteBand`). 20 Go par groupe quel que soit le plan de qui envoie, lus dans `storage.objects` (`band_recording_storage_used`, policy d'envoi + trigger). Commentaires `band_recording_comments` a un moment (`start_seconds`) ou sur un passage (`end_seconds`), reponses sur un niveau (sans moment) ; reperes sur la barre de lecture. Tout membre ecoute (meme en lecture seule) ; membre d'un groupe actif : ajoute, commente ; l'auteur modifie le sien, le supprime meme en lecture seule ; titulaire et admins suppriment tout dans un groupe actif. Push : `band_recording` (membres), `band_recording_comment` (auteur de l'enregistrement), `band_recording_reply` (auteur du commentaire), un seul par personne.
- **Concerts et page publique** (migration `20261201_band_public_pages`, `src/lib/concerts.ts`, `src/lib/actions/band-public.ts`, composants `src/components/concerts/`, page publique `src/app/groupe/[slug]`) : un concert est une setlist de groupe datee (`concert_date`), avec `concert_time`, `city`, `ticket_url` (http(s) seulement). Section Concerts sur la page du groupe (« Ajouter un concert » = `CreateSetlistModal` en mode `concert`), export `/api/setlists/[id]/ics` (heure de Paris), push `band_concert` quand une date a venir est posee (a la place de l'annonce de creation de setlist ; respecte la coupure des notifications de setlists), rappel `band_concert_reminder` la veille a tous les membres (cron `rehearsal-reminders`). Page publique `/groupe/<slug>` sans compte, referencee (sitemap, JSON-LD MusicGroup + MusicEvent) : presentation, line-up (pseudo et poste de chacun, lien vers le profil s'il est public), concerts a venir et passes avec les titres joues ; jamais la fiche technique ni les notes. Lue par la RPC `get_public_band` (rien si masquee ou groupe en lecture seule), sitemap par `list_public_bands`. `bands.slug` (genere depuis le nom, unique) et `bands.public_page` (vrai par defaut, groupes existants compris) ne changent que par la RPC `set_band_public_page` (titulaire et admins d'un groupe actif) ; l'ancienne adresse ne redirige pas. Bandeau « Ton groupe a maintenant une page publique » une fois par personne (localStorage).
- **Sondage de dates** (migration `20261125_rehearsal_polls`, `src/lib/actions/rehearsal-polls.ts`, `create-rehearsal-poll-modal.tsx`, `rehearsal-polls-section.tsx`) : « Proposer des dates » sur la page du groupe, 2 a 8 creneaux (date, debut, fin), chacun repond oui / si besoin / non. Tables `rehearsal_polls`, `rehearsal_poll_options` (figees apres creation), `rehearsal_poll_votes` (chacun les siennes, tant que le sondage est ouvert). Tout membre d'un groupe actif cree et repond ; l'auteur, le titulaire et les admins valident ou suppriment. Valider (RPC `close_rehearsal_poll`, sans SECURITY DEFINER) cree la repete a ce creneau avec titre, lieu et setlist du sondage, et les reponses deviennent les RSVP (oui = accepted, si besoin = maybe, non = declined, sans reponse = invited). Push `rehearsal_poll` a la creation, `rehearsal_created` a la validation, et une seule relance `rehearsal_poll_reminder` 48 h apres aux membres sans reponse (cron `rehearsal-reminders`, `reminded_at`).

### Caisse du groupe (`/commu/groupes/[bandId]/caisse`, migration 20261221_band_cash)
- L'app note les comptes, **elle ne fait aucun paiement**. En centimes d'euro. Trois sortes de lignes (`band_cash_entries`) : depense, recette, remboursement ; `person_id` a paye ou encaisse, `band_cash_shares` dit la part de chacun (parts egales, la somme fait toujours le montant). Rattachable a un concert du groupe.
- Les comptes parlent de `band_cash_people`, pas de comptes : une ligne par membre (trigger), qui reste quand il part et quand son compte est supprime (« Ancien membre »). Les soldes tombent donc toujours juste.
- Ecriture par RPC seulement (`save_band_cash_entry`, `delete_band_cash_entry`) : tout membre d'un groupe actif ajoute, chacun corrige les siennes, le titulaire et les admins toutes ; refus si la ligne a change depuis l'ouverture. Tout membre lit.
- Rien n'est stocke des soldes : `cashBalances` et `settleUp` (`src/lib/band-cash.ts`, pur) les recalculent. `getBandCash` rend `null` si une lecture echoue, plutot qu'un solde faux.
- Un seul push, `band_cash_settled` : quelqu'un note qu'il t'a rembourse.

### Challenges (`/challenges`)
- **3 onglets** : Actifs / Invitations / Leaderboard
- 3 types de defis :
  - `practice_time` : temps de pratique sur une periode
  - `streak` : plus longue serie sur la duree du defi (regle de `src/lib/streak.ts`)
  - `song_mastery` : maitriser un morceau specifique
- Duree configurable en jours
- Suivi automatique de la progression : temps et serie recalcules depuis les sessions jouees pendant le defi (`measureChallenge`, `src/lib/challenge-progress.ts`) a chaque ajout, correction ou suppression de session
- Leaderboard hebdomadaire/mensuel (via RPC `get_practice_leaderboard`)

### Amis (`/friends`)
- **2 onglets** : Amis / Demandes en attente
- Recherche d'utilisateurs
- Envoi/acceptation/rejet de demandes
- Blocage : bouton en bas du profil, liste dans les reglages (`user_blocks`)
- Consultation du profil public d'un ami (stats, morceaux, covers)
- Limite : 5 pour Free, illimite Pro/Band

### Feed (`/feed`)
- Activites des amis en temps reel
- Types d'activites : song_added, song_mastered, cover_posted, friend_added, song_wishlisted, setlist_created, band_created, band_joined, challenge_created/accepted/completed/won, album_reviewed, exercise_shared
- **Reactions** : systeme d'emoji sur les activites
- **Commentaires** : fil de discussion sur chaque activite (1-500 caracteres)

### Jam Sessions (`/jam/[id]`)
- Sessions collaboratives en temps reel (ouvertes a tout le groupe si son titulaire a le plan Band)
- **Host controls** : demarrer/pause/terminer, changer de morceau, sync metronome
- **Metronome synchronise** : tous les appareils se calent sur l'horloge du serveur (`useSharedClock`, `/api/time`) et un meme instant de depart (`start_at`), redit par l'hote toutes les 5 s pour les retardataires et la derive (`alignTo`, `src/lib/metronome-sync.ts`). Si le navigateur retient le son, bouton « Activer le son »
- **Decompte** : l'hote choisit aucun, 1 ou 2 mesures (1 par defaut, `JAM_COUNT_IN_OPTIONS`). Les premiers temps de la grille sont le decompte (`count_in_beats` dans `metronome_sync`), avec un autre son et 4, 3, 2, 1 a la place du tempo (`metronome.countIn`). Le morceau commence apres lui (`song_start_at`) ; un tempo change en jouant repart sans decompte et garde ce debut
- **File de morceaux** : setlist associee avec navigation. Changer de morceau (file ou bouton « Morceau suivant » de l'hote) arrete le metronome et prend le tempo de la ligne de setlist (`bpm`) ; l'hote relance avec le decompte
- **Viewer de tabs** : sections calees sur l'horloge commune depuis `song_start_at` (`sectionAt`), les memes chez tout le monde ; toucher une section passe en manuel. « Voir la tab » ouvre Songsterr sur la piste de son poste (`getJamTrackHint` renvoie l'index, `songsterrTrackUrl` ajoute `t<index>`)
- **Chat en direct** : messages dans la session (jam de groupe, plan Band), panneau `ChatSheet` avec compteur de non-lus sur telephone, efface a la fin de la jam par trigger (migration `20261116_group_chat`). Dans un groupe en lecture seule, la page de la jam explique pourquoi elle reste fermee
- **Depuis Jouer** : une setlist de groupe propose de lancer ou rejoindre la jam (`BandJamCallout`), a cote du chrono solo
- **Presence** : tracking des participants connectes via Supabase Presence
- **Hote** : seul l'hote pilote et termine la jam (action + RLS, migration `20261118_jam_host_only`)
- **Jam oubliee** : sans changement depuis 12 h (`JAM_SESSION_TTL_MS`), elle ne compte plus comme en cours, une nouvelle jam la ferme, et le cron `practice-reminders` ferme les autres
- **Ecran** : reste allume pendant la jam (`useWakeLock`)
- **Session guidee** : le nom affiche d'une jam sans groupe (setlist perso), ouverte a tous les plans

### Accordeur (feuille ouverte depuis Jouer)
- **Accordeur guitare / basse** : detection de pitch en temps reel (autocorrelation ; FFT 4096 a partir de 50 Hz pour la guitare, 8192 a partir de 28 Hz pour la basse)
- Gratuit. Pas de bouton pour qui ne joue que batterie ou clavier
- La reconnaissance de morceaux (AudD.io) a ete retiree en decembre 2026 : Shazam le fait mieux et gratuitement. Ne pas la remettre

### Profil (`/profile/edit`)
- **4 onglets** : Profil / Favoris / Confidentialite / Integrations / Abonnement
- Display name, bio, avatar (upload)
- Liens sociaux : Instagram, TikTok, Twitter, Facebook
- Morceaux favoris (4 max) et albums favoris (4 max)
- Profil public/prive
- Statut abonnement

### Pricing (`/pricing`)
- 3 plans : Free, Pro (9EUR/mois ou 86EUR/an), Band a 5 personnes (24EUR/mois ou 230EUR/an ; les abonnes a 19 ou 182EUR gardent leur tarif et ont aussi leurs places)
- Toggle mensuel/annuel
- Checkout Stripe
- FAQ

### Abonnement (`/account/subscription`)
- Statut actuel
- **Places du plan Band** (migrations `20261117_band_plan_seats` et `20261119_band_access`, `src/lib/actions/band-seats.ts`) : le titulaire offre 4 places (comme un abonnement famille) a ses amis ou aux membres de ses groupes, l'invite accepte (Free ou Pro, une seule place a la fois). Un abonne Pro qui accepte n'est plus renouvele, et retrouve son Pro paye s'il perd la place avant la fin de sa periode (`src/lib/band-seat-billing.ts`) ; le webhook n'ecrit pas le plan d'un compte sur une place. `profiles.plan` reste la seule source des droits : des triggers le mettent a `band` quand la place est prise, a `free` quand elle est rendue ou quand le titulaire quitte le plan Band. Ne pas ecrire ce plan ailleurs pour un invite.
- **Webhook Stripe** (`/api/stripe/webhooks`) : seul moyen d'appliquer un paiement au plan, a brancher sur chaque compte Stripe (test puis live). L'achat interroge Stripe, pas la base, pour eviter un second abonnement.
- **Prix Stripe** : `STRIPE_PRICE_BAND_SHARED_*` pour les nouveaux abonnements ; `STRIPE_PRICE_BAND_MONTHLY/YEARLY` restent reconnus (anciens abonnes), ne pas les retirer.
- Portal Stripe pour gestion
- Upgrade/downgrade

---

## Modele de donnees (Supabase)

### Tables (32 tables)

```sql
-- Utilisateurs (extension de auth.users)
profiles (
  id uuid PRIMARY KEY REFERENCES auth.users,
  username text UNIQUE,
  display_name text,
  avatar_url text,
  plan user_plan DEFAULT 'free',        -- 'free' | 'pro' | 'band'
  bio text,
  instagram_url text,
  tiktok_url text,
  twitter_url text,
  facebook_url text,
  is_private boolean DEFAULT false,
  stripe_customer_id text,
  stripe_subscription_id text,
  stripe_price_id text,
  subscription_status text,
  created_at timestamptz,
  updated_at timestamptz
)

-- Morceaux dans la bibliotheque
songs (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  title text NOT NULL,
  artist text,
  album text,
  cover_url text,
  spotify_id text,
  preview_url text,
  difficulty song_difficulty,           -- 'beginner' | 'intermediate' | 'advanced' | 'expert'
  status song_status DEFAULT 'want_to_learn', -- 'want_to_learn' | 'learning' | 'mastered'
  progress_percent integer DEFAULT 0,
  tuning text DEFAULT 'standard',
  capo_position integer DEFAULT 0,
  tabs_url text,
  notes text,
  target_bpm integer,
  spotify_bpm integer,
  spotify_key integer,
  spotify_energy real,
  spotify_audio_fetched_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)

-- Wishlist
wishlist_songs (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  title text, artist text, album text,
  cover_url text, spotify_id text, preview_url text,
  created_at timestamptz,
  UNIQUE(user_id, spotify_id)
)

-- Morceaux favoris (profil)
favorite_songs (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  song_id uuid REFERENCES songs,
  position integer,                     -- 1-4
  created_at timestamptz,
  UNIQUE(user_id, position)
)

-- Albums favoris (profil)
favorite_albums (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  album_name text, artist_name text, cover_url text, spotify_id text,
  position integer,                     -- 1-4
  created_at timestamptz,
  UNIQUE(user_id, position)
)

-- Covers
covers (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  song_id uuid REFERENCES songs,
  media_url text NOT NULL,
  media_type cover_media_type,          -- 'video' | 'audio'
  thumbnail_url text,
  duration_seconds integer,
  file_size_bytes bigint,
  visibility cover_visibility DEFAULT 'private', -- 'private' | 'friends' | 'public'
  description text,
  created_at timestamptz
)

-- Sessions de pratique
practice_sessions (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  song_id uuid REFERENCES songs,
  duration_minutes integer,
  practiced_at timestamptz,
  bpm_achieved integer,
  mood session_mood,                    -- 'frustrated' | 'neutral' | 'good' | 'great' | 'on_fire'
  energy_level energy_level,            -- 'low' | 'medium' | 'high'
  sections_worked song_section[],       -- array de sections
  session_goals text,
  goals_achieved boolean,
  notes text,
  created_at timestamptz,
  updated_at timestamptz
)

-- Exercices
exercises (
  id uuid PRIMARY KEY,
  name text, description text,
  category exercise_category,           -- 'scales' | 'arpeggios' | 'picking' | 'chord_changes' | 'fingerstyle' | 'technique' | 'rhythm'
  difficulty exercise_difficulty,
  starting_bpm integer, target_bpm integer, bpm_increment integer,
  time_signature text,
  instructions text[], tips text[],
  video_url text,
  duration_minutes integer,
  is_system boolean,
  shared_with_friends boolean,
  created_by uuid REFERENCES profiles,
  created_at timestamptz, updated_at timestamptz
)

-- Progression exercices par utilisateur
user_exercises (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  exercise_id uuid REFERENCES exercises,
  current_bpm integer, best_bpm integer,
  total_practice_minutes integer, sessions_count integer,
  last_practiced_at timestamptz,
  created_at timestamptz, updated_at timestamptz,
  UNIQUE(user_id, exercise_id)
)

-- Exercices dans une session de pratique
practice_session_exercises (
  id uuid PRIMARY KEY,
  practice_session_id uuid REFERENCES practice_sessions,
  exercise_id uuid REFERENCES exercises,
  duration_minutes integer, bpm_achieved integer,
  created_at timestamptz
)

-- Relations amis
friendships (
  id uuid PRIMARY KEY,
  requester_id uuid REFERENCES profiles,
  addressee_id uuid REFERENCES profiles,
  status friendship_status DEFAULT 'pending', -- 'pending' | 'accepted' | 'blocked'
  created_at timestamptz, updated_at timestamptz,
  UNIQUE(requester_id, addressee_id)
)

-- Feed d'activite
activities (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  type activity_type,                   -- 14 types (voir section enums)
  reference_id uuid,
  metadata jsonb,
  created_at timestamptz
)

-- Reactions sur activites
activity_reactions (
  id uuid PRIMARY KEY,
  activity_id uuid REFERENCES activities,
  user_id uuid REFERENCES profiles,
  emoji text,
  created_at timestamptz,
  UNIQUE(activity_id, user_id, emoji)
)

-- Commentaires sur activites
activity_comments (
  id uuid PRIMARY KEY,
  activity_id uuid REFERENCES activities,
  user_id uuid REFERENCES profiles,
  content text,                         -- 1-500 caracteres
  created_at timestamptz
)

-- Playlists
playlists (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  name text, description text, cover_url text,
  created_at timestamptz, updated_at timestamptz
)

-- Morceaux dans playlists
playlist_songs (
  id uuid PRIMARY KEY,
  playlist_id uuid REFERENCES playlists,
  song_id uuid REFERENCES songs,
  position integer,
  added_at timestamptz,
  UNIQUE(playlist_id, song_id)
)

-- Groupes
bands (
  id uuid PRIMARY KEY,
  owner_id uuid REFERENCES profiles,
  name text, description text, cover_url text,
  created_at timestamptz, updated_at timestamptz
)

-- Membres de groupe
band_members (
  id uuid PRIMARY KEY,
  band_id uuid REFERENCES bands,
  user_id uuid REFERENCES profiles,
  role band_member_role,                -- 'owner' | 'admin' | 'member'
  joined_at timestamptz,
  UNIQUE(band_id, user_id)
)

-- Invitations de groupe
band_invitations (
  id uuid PRIMARY KEY,
  band_id uuid REFERENCES bands,
  inviter_id uuid REFERENCES profiles,
  invitee_id uuid REFERENCES profiles,
  status band_invitation_status,        -- 'pending' | 'accepted' | 'declined'
  created_at timestamptz, updated_at timestamptz
)

-- Setlists
setlists (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  band_id uuid REFERENCES bands,       -- nullable (personnel si null)
  name text, description text, venue text,
  concert_date date,
  is_personal boolean,
  created_at timestamptz, updated_at timestamptz
)

-- Items de setlist
setlist_items (
  id uuid PRIMARY KEY,
  setlist_id uuid REFERENCES setlists,
  position integer,
  item_type setlist_item_type,          -- 'song' | 'section'
  song_id uuid REFERENCES songs,
  song_owner_id uuid,                   -- pour morceaux d'autres membres du groupe
  song_title text, song_artist text, song_cover_url text,
  section_name text,
  notes text,
  transition_seconds integer, duration_seconds integer,
  tabs_url text,
  bpm integer,
  played_sections jsonb,                -- [{name, startMeasure, endMeasure}]
  created_at timestamptz, updated_at timestamptz
)

-- Challenges
challenges (
  id uuid PRIMARY KEY,
  creator_id uuid REFERENCES profiles,
  challenger_id uuid REFERENCES profiles,
  winner_id uuid REFERENCES profiles,
  song_id uuid REFERENCES songs,
  challenge_type challenge_type,        -- 'practice_time' | 'streak' | 'song_mastery'
  status challenge_status,              -- 'pending' | 'active' | 'completed' | 'cancelled' | 'declined'
  duration_days integer,
  starts_at timestamptz, ends_at timestamptz,
  song_title text, song_artist text, song_cover_url text,
  created_at timestamptz, updated_at timestamptz
)

-- Progression des challenges
challenge_progress (
  id uuid PRIMARY KEY,
  challenge_id uuid REFERENCES challenges,
  user_id uuid REFERENCES profiles,
  practice_minutes integer,
  streak_days integer,
  streak_last_date date,
  song_mastered_at timestamptz,
  created_at timestamptz, updated_at timestamptz,
  UNIQUE(challenge_id, user_id)
)

-- Sessions jam
jam_sessions (
  id uuid PRIMARY KEY,
  host_id uuid REFERENCES profiles,
  band_id uuid REFERENCES bands,
  setlist_id uuid REFERENCES setlists,
  status jam_session_status,            -- 'waiting' | 'active' | 'paused' | 'ended'
  bpm integer,
  time_signature_beats integer,
  time_signature_value integer,
  is_metronome_playing boolean,
  current_song_index integer,
  current_song_id uuid,
  current_song_title text, current_song_artist text,
  started_at timestamptz, ended_at timestamptz,
  created_at timestamptz, updated_at timestamptz
)

-- Participants jam
jam_session_participants (
  id uuid PRIMARY KEY,
  session_id uuid REFERENCES jam_sessions,
  user_id uuid REFERENCES profiles,
  joined_at timestamptz,
  left_at timestamptz,
  is_active boolean,
  UNIQUE(session_id, user_id)
)

-- Messages jam
jam_session_messages (
  id uuid PRIMARY KEY,
  session_id uuid REFERENCES jam_sessions,
  user_id uuid REFERENCES profiles,
  content text,
  created_at timestamptz
)

-- Repetitions
rehearsals (
  id uuid PRIMARY KEY,
  band_id uuid REFERENCES bands,
  created_by uuid REFERENCES profiles,
  setlist_id uuid REFERENCES setlists,
  title text, description text,
  location text, location_url text,
  date timestamptz, end_date timestamptz,
  status rehearsal_status,              -- 'scheduled' | 'cancelled' | 'completed'
  recurrence recurrence_type,           -- 'none' | 'weekly' | 'biweekly' | 'monthly'
  recurrence_day_of_week integer,
  recurrence_end_date date,
  parent_rehearsal_id uuid,
  notes text,
  created_at timestamptz, updated_at timestamptz
)

-- Participants repetitions
rehearsal_participants (
  id uuid PRIMARY KEY,
  rehearsal_id uuid REFERENCES rehearsals,
  user_id uuid REFERENCES profiles,
  status rehearsal_rsvp_status,         -- 'invited' | 'accepted' | 'declined' | 'maybe'
  responded_at timestamptz,
  UNIQUE(rehearsal_id, user_id)
)

-- Messages de groupe
band_messages (
  id uuid PRIMARY KEY,
  band_id uuid REFERENCES bands,
  rehearsal_id uuid REFERENCES rehearsals, -- nullable (general si null)
  user_id uuid REFERENCES profiles,
  content text,
  created_at timestamptz
)

-- Reviews d'albums
album_reviews (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  album_name text, artist_name text, cover_url text,
  spotify_id text, spotify_url text, release_date text,
  total_tracks integer,
  rating integer,                       -- 1-10
  review text,                          -- max 2000 caracteres
  created_at timestamptz, updated_at timestamptz
)

-- Abonnements push
push_subscriptions (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  endpoint text UNIQUE,
  keys jsonb,
  user_agent text,
  created_at timestamptz, updated_at timestamptz
)

-- Logs notifications
notification_logs (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  type text, title text, body text,
  data jsonb,
  sent_at timestamptz,
  success boolean
)
```

### Tables et colonnes ajoutees pour le multi-instrument

```sql
-- Instruments du musicien (un seul principal, index unique partiel)
profile_instruments (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  instrument instrument,                -- 'guitar' | 'bass' | 'drums' | 'keys' | 'other'
  level skill_level,                    -- 'beginner' | 'intermediate' | 'advanced' | 'expert'
  is_primary boolean,
  custom_label text,                    -- seulement pour 'other'
  created_at timestamptz,
  UNIQUE(user_id, instrument)
)

-- Statut et progression d'un morceau par instrument (songs.status / progress_percent en sont la synthese)
song_parts (
  id uuid PRIMARY KEY,
  song_id uuid REFERENCES songs ON DELETE CASCADE,
  user_id uuid REFERENCES profiles,
  instrument instrument,
  status song_status,
  progress_percent integer,
  created_at timestamptz, updated_at timestamptz,
  UNIQUE(song_id, instrument)
)

practice_sessions.instrument instrument        -- instrument joue
exercises.instruments instrument[]             -- vide = tous les instruments
band_members.instrument instrument             -- poste dans le groupe
band_members.instrument_label text             -- precise 'other' (chant, saxo…)
waitlist.instruments instrument[]              -- « Tu joues de quoi ? » de la liste d'attente
```

### Donnees privees du profil

`profiles` est lisible par tous (y compris sans compte) : il ne garde que ce qui
peut etre montre. L'abonnement, la langue et les reglages vivent dans
`profile_private` (migration `20261104_profile_private`, lisible par soi seul,
abonnement ecrit par le service role). Le profil d'un autre se lit avec
`PUBLIC_PROFILE_COLUMNS` (`src/lib/public-profile.ts`), jamais en `select("*")` ;
son propre profil avec `getMyProfile` (joint `PROFILE_PRIVATE_SELECT`, champs
remis a plat). Les colonnes privees ont quitte `profiles` (`20261105_profile_private_drop`) ; cf. `docs/profils-prives.md`.

```sql
profile_private (
  user_id uuid PRIMARY KEY REFERENCES profiles ON DELETE CASCADE,
  stripe_customer_id text UNIQUE, stripe_subscription_id text, stripe_price_id text,
  subscription_status text, subscription_period_end timestamptz,
  locale text,                  -- 'fr' | 'en' : push, emails, crons
  practice_reminders boolean,   -- rappels de pratique
  share_sessions boolean,       -- partager ses sessions avec ses amis (defaut de la case en fin de session)
  badges_synced_at timestamptz
)
```

### Matos : detail prive, et vitrine des profils publics

`gear_items` est lisible par les amis (matos « Amis ») et par tous (« Public ») :
il ne garde que ce qui peut etre montre (`PUBLIC_GEAR_COLUMNS`,
`src/lib/gear-columns.ts`). Numero de serie, etat, prix, date d'achat et notes
vivent dans `gear_item_private` (lisible par soi seul, migrations
`20261109_gear_private` puis `20261110_gear_private_drop`). Son propre matos se lit
avec `OWN_GEAR_SELECT` + `withGearDetails`, s'ecrit avec `splitGearInput` ; le
matos d'un autre jamais en `select("*")`.

`profiles.is_private` (prive par defaut, le choix reste a l'inscription et dans
Confidentialite) : un profil public montre aux non-amis sa **vitrine** (bio,
liens, favoris, badges, matos et covers « Public », chiffres de pratique,
sujets du forum) ; la biblio, les albums notes, la wishlist, les playlists et
les sessions restent entre amis (`getPublicProfile` : `canViewLibrary`). Les
morceaux favoris passent par la RPC `get_profile_favorite_songs` (titre,
artiste, pochette seulement).

« Public » (cover ou matos) va aussi loin que le profil : tout le monde sur un
profil public, les amis seulement sur un profil prive (RLS, et
`effectiveVisibility` dans `src/lib/visibility.ts` pour l'affichage). La valeur
stockee ne change pas quand le profil change. Une nouvelle cover est « Public »
par defaut ; sur un profil public, la case « Reservee a mes amis » la passe en
« Amis » (`CoverVisibilityField`). « Moi seul » n'est plus propose pour les
covers (les anciennes le restent). `useMyProfileIsPrivate()` :
`ProfilePrivacyProvider`, monte dans `(main)/layout.tsx`.

La wishlist matos (`gear_wishlist.visibility`, migration
`20261111_gear_wishlist_visibility`) suit la meme regle : « Public » par defaut,
case « Reservee a mes amis » (`AudienceField`, `src/components/ui/audience-field.tsx`),
basculable sur la carte (`updateGearWishlistVisibility`). Une envie ajoutee cree
l'activite `gear_wishlisted` (retiree avec l'envie) ; elle s'affiche dans l'onglet
Matos du profil (« Ses envies »).

### Colonnes ajoutees pour les langues

```sql
profile_private.locale text                    -- 'fr' | 'en', langue des push, emails et crons (migration 20261028_locale, deplacee par 20261104)
waitlist.locale text                           -- langue de la page d'inscription, celle de l'email de confirmation
exercises.translations jsonb                   -- { "en": { name, description, instructions[], tips[] } } (migration 20261029_exercise_translations)
```

### Tables et colonnes ajoutees pour la progression (decembre 2026)

```sql
-- Reperes des bilans, ecrits par le service role (20261208, 20261209)
profile_private.recap_seen_year smallint        -- bilan de l'annee ouvert
profile_private.recap_notified_year smallint    -- push du bilan de l'annee parti
profile_private.recap_seen_week date            -- lundi du dernier bilan de semaine ouvert
profile_private.recap_seen_month text           -- 'AAAA-MM' du dernier bilan de mois ouvert
profile_private.recap_notified_week date
profile_private.recap_notified_month text

-- Objectifs personnels (20261212)
goals (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  kind text, target_value integer, title text,   -- title : objectif libre
  instrument instrument,                         -- null : tous
  song_id uuid REFERENCES songs, exercise_id uuid REFERENCES exercises,
  item_title text, item_subtitle text, item_cover_url text, -- garde pour l'historique
  period_kind text, start_date date, end_date date,
  baseline_value integer,                        -- tempo : le meilleur a la creation
  reached_at timestamptz,                        -- service role, sauf kind = 'free'
  reminded_at timestamptz, result_notified_at timestamptz, -- push (20261213)
  created_at timestamptz, updated_at timestamptz
)

-- Parcours guides (20261211)
exercises.system_key text UNIQUE                -- cle stable des exercices systeme des parcours
path_enrollments (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES profiles,
  path_id text,                                 -- id du parcours dans src/lib/paths/catalog.ts
  started_at timestamptz,                       -- recommencer le remet a maintenant
  created_at timestamptz,
  UNIQUE(user_id, path_id)
)
```

Activites ajoutees : `year_recap` (bilan de l'annee partage), `before_after` (avant / apres, `metadata.before_take_id` / `after_take_id`, migration 20261210). Le niveau, la carte des competences et « Toi contre toi » ne stockent rien : ils se calculent a la lecture.

### RPC Functions (Stored Procedures)

```sql
-- Instruments
set_my_instruments(p_instruments JSONB)        -- remplace la liste d'un bloc, exactement un principal
primary_instrument(p_user UUID) → instrument   -- guitare a defaut
set_band_member_instrument(p_band_id UUID, p_user_id UUID, p_instrument instrument, p_label TEXT)

-- Gestion des positions dans les setlists
shift_setlist_items(p_setlist_id UUID, p_from_position INTEGER, p_shift_amount INTEGER)
reorder_setlist_items(p_setlist_id UUID)
move_setlist_item(p_setlist_id UUID, p_item_id UUID, p_old_position INTEGER, p_new_position INTEGER)

-- Profil : date et duree des sessions (chiffres de pratique d'un ami ou d'un profil public ; le detail vient des activites session_completed)
get_profile_practice_days(p_user_id UUID) → RETURNS TABLE (practiced_at, duration_minutes, session_key)

-- Leaderboard
get_practice_leaderboard(p_user_id UUID, p_period TEXT, p_limit INTEGER DEFAULT 10)
  → RETURNS TABLE (user_id, username, display_name, avatar_url, total_minutes, sessions_count, rank)
```

### Enums PostgreSQL

| Enum | Valeurs |
|------|---------|
| user_plan | free, pro, band |
| song_status | want_to_learn, learning, mastered |
| song_difficulty | beginner, intermediate, advanced, expert |
| cover_visibility | private, friends, public |
| cover_media_type | video, audio |
| session_mood | frustrated, neutral, good, great, on_fire |
| energy_level | low, medium, high |
| song_section | intro, verse, chorus, bridge, solo, outro, full_song |
| exercise_category | scales, arpeggios, picking, chord_changes, fingerstyle, technique, rhythm, rudiments, grooves, fills, independence, slap, walking_bass, voicings, reading |
| instrument | guitar, bass, drums, keys, other |
| skill_level | beginner, intermediate, advanced, expert |
| gear_type | guitar, bass, amp, effect, drums, cymbals, keyboard, accessory, recording, other |
| exercise_difficulty | beginner, intermediate, advanced, expert |
| friendship_status | pending, accepted, blocked |
| activity_type | song_added, song_learning, song_mastered, cover_posted, friend_added, song_wishlisted, setlist_created, band_created, band_joined, challenge_created, challenge_accepted, challenge_completed, challenge_won, album_reviewed, album_wishlisted, exercise_shared, gear_added, gear_wishlisted, badge_unlocked, session_completed, rehearsal_logged, artist_ranked, year_recap, before_after, goal_reached |
| band_member_role | owner, admin, member |
| band_invitation_status | pending, accepted, declined |
| challenge_type | practice_time, streak, song_mastery |
| challenge_status | pending, active, completed, cancelled, declined |
| jam_session_status | waiting, active, paused, ended |
| setlist_item_type | song, section |
| rehearsal_status | scheduled, cancelled, completed |
| rehearsal_rsvp_status | invited, accepted, declined, maybe |
| recurrence_type | none, weekly, biweekly, monthly |

### Storage Buckets

| Bucket | Type | Contenu |
|--------|------|---------|
| covers | Prive (liens signes 6 h, `signCoverMedia` dans `src/lib/storage/cover-media.ts`) | Video/audio covers (mp4, webm, quicktime, mpeg, wav, webm audio) - 200MB max |
| avatars | Public | Images de profil |

---

## Server Actions (src/lib/actions/)

| Fichier | Fonctions principales |
|---------|----------------------|
| `auth.ts` | signUp, logIn, logOut, getCurrentUser |
| `songs.ts` | getSongs, getSong, createSong (limites free tenues par la base), updateSong, deleteSong, updateSongStatus, updateSongProgress |
| `practice.ts` | getPracticeSessions, createPracticeSession, updatePracticeSession, deletePracticeSession, getPracticeStats, getHeatmapData, getBpmProgressData, getMoodDistribution, getSongPracticeDistribution |
| `covers.ts` | getCovers, getCover, createCover (limite 3 free), updateCover, deleteCover |
| `friends.ts` | getFriends, getFriendProfile, searchUsers, sendFriendRequest, acceptFriendRequest, rejectFriendRequest, removeFriend, blockUser, unblockUser (limite 5 free) |
| `activities.ts` | createActivity, getActivities, getActivityWithDetails, addActivityReaction, removeActivityReaction, addActivityComment, deleteActivityComment |
| `challenges.ts` | createChallenge, getChallenges, getChallenge, respondToChallenge, updateChallengeProgress, completeSongMasteryChallenge, getLeaderboard |
| `bands.ts` | createBand, getBands, getBandWithMembers, updateBand, deleteBand, inviteUserToBand, respondToInvitation, changeMemberRole, removeMember |
| `setlists.ts` | createSetlist, getSetlists, getSetlist, updateSetlist, deleteSetlist, addSetlistItem, updateSetlistItem, removeSetlistItem |
| `jam-sessions.ts` | createJamSession, getJamSession, getJamSessions, joinJamSession, leaveJamSession, updateJamSessionStatus, updateJamMetronome, changeSongInJamSession |
| `rehearsals.ts` | createRehearsal, getRehearsals, getRehearsal, updateRehearsal, deleteRehearsal, respondToRehearsal (recurrence support) |
| `band-messages.ts` | sendBandMessage, deleteBandMessage |
| `exercises.ts` | createExercise, getExercises, getExerciseWithProgress, shareExerciseWithFriends, recordExerciseProgress, getUserExerciseProgress |
| `playlists.ts` | createPlaylist, getPlaylists, getPlaylist, updatePlaylist, deletePlaylist, addSongToPlaylist, removeSongFromPlaylist, reorderPlaylist |
| `albums.ts` | createAlbumReview, getAlbumReviews, updateAlbumReview, deleteAlbumReview, getFriendAlbumReviews |
| `wishlist.ts` | addToWishlist (limite 20 free), getWishlist, removeFromWishlist |
| `profile.ts` | getProfile, getPublicProfile, updateProfile, getProfileStats, setFavoriteSong (4 max), setFavoriteAlbum (4 max), uploadAvatar |
| `plan.ts` | requirePaidPlan |
| `instruments.ts` | getMyInstruments, getMyInstrumentLimit, setMyInstruments (onboarding + reglages ; limite 2 free, on garde les instruments deja la) |
| `bands.ts` (ajout) | setBandMemberInstrument (poste dans le groupe) |
| `jam-sessions.ts` (ajout) | getJamTrackHint (piste Songsterr pour son poste) |
| `year-recap.ts` | getYearRecapAccess, getYearRecap, markYearRecapSeen, setYearRecapShared |
| `period-recap.ts` | getPeriodRecap (semaine / mois), markPeriodRecapSeen, getPeriodRecapBanner |
| `session-debrief.ts` | getSessionDebrief (bilan de fin de session) |
| `self-versus.ts` | getSelfVersus (ce mois-ci contre le mois dernier) |
| `paths.ts` | startPath (Free : un parcours a la fois), leavePath, moveToNextPath |
| `goals.ts` | previewGoal, createGoal, updateGoal, extendGoal, setFreeGoalDone, setGoalShared, deleteGoal (limite 2 free) |
| `pro.ts` (ajout) | getBeforeAfterShare, shareBeforeAfter, unshareBeforeAfter |

Lectures serveur hors actions : `getHomeProgress` (`src/lib/home-progress.ts`), `getMyGoals` / `getSessionGoalGains` (`src/lib/goals-server.ts`), `getMyLevels` / `getSessionLevelGain` (`src/lib/level-server.ts`), `getMySkillMaps` (`src/lib/skill-map-server.ts`), `getMyPaths` / `getTodayPath` (`src/lib/paths/server.ts`), `loadRecap` (`src/lib/recap-data.ts`).

---

## API Routes

| Route | Methode | Description | Auth |
|-------|---------|-------------|------|
| `/auth/callback` | GET | Callback OAuth Supabase, creation profil | - |
| `/api/catalog/search` | GET | Recherche morceaux / albums (Deezer) | Auth |
| `/api/tabs/search` | GET | Recherche tabs (Songsterr) | Pro/Band |
| `/api/tabs/structure` | GET | Structure d'un tab (GP file) | Pro/Band |
| `/api/push/subscribe` | POST/DELETE | Gestion abonnements push | Auth |
| `/api/stripe/checkout` | POST | Cree session Stripe Checkout | Auth |
| `/api/stripe/portal` | POST | Cree session Stripe Customer Portal | Auth |
| `/api/stripe/webhooks` | POST | Webhooks Stripe (subscription events) | Stripe signature |
| `/api/cron/rehearsal-reminders` | GET | Envoie rappels repetitions | Cron (Vercel) |
| `/api/cron/practice-reminders` | GET | Rappels de pratique, purges, push du bilan de l'annee | Cron (Vercel) |
| `/api/cron/planning` | GET | Rappels des sessions planifiees et repetes, push des bilans de semaine et de mois | Cron (Supabase, 5 min) |
| `/api/bilan/[annee]/image` | GET | Image 1080 × 1920 du bilan de l'annee (la sienne) | Auth |
| `/api/rehearsals/[id]/ics` | GET | Genere fichier iCalendar | Auth |
| `/api/waitlist/unsubscribe` | POST | Desinscription en un clic (List-Unsubscribe) | Token |

---

## Services externes

| Service | Usage | Config |
|---------|-------|--------|
| **Supabase** | BDD PostgreSQL, Auth, Storage, Realtime | NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY |
| **Stripe** | Abonnements, paiements | NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, STRIPE_SECRET_KEY, STRIPE_PRICE_PRO_MONTHLY/YEARLY, STRIPE_PRICE_BAND_MONTHLY/YEARLY |
| **Deezer** | Catalogue musical : recherche, pochettes, extraits, tempo (`src/lib/services/deezer.ts`) ; a remplace Spotify et Last.fm | API publique (pas de cle) |
| **Songsterr** | Recherche de tabs, tempo/sections (piste JSON du CDN), piste a choisir par instrument (`findSongsterrTrack`) | API publique (pas de cle) |
| **Wikidata / Wikipedia** | Fiche et article d'un album ou d'un artiste, line-up des groupes (`src/lib/services/wikipedia.ts`) : correspondance par l'ID Deezer (P2722 artiste, P2723 album), puis par le nom ; fr d'abord, en en secours ; textes sous CC BY-SA (attribution affichee) | API publiques (pas de cle), User-Agent obligatoire |
| **Resend** | Email de confirmation de la liste d'attente | RESEND_API_KEY, EMAIL_FROM |
| **Web Push (VAPID)** | Notifications push PWA | NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT |

---

## Custom Hooks

| Hook | Fichier | Usage |
|------|---------|-------|
| `useMetronome` | `src/lib/hooks/use-metronome.ts` | Metronome Web Audio avec scheduler (lookahead 25ms), support tap tempo, accents, subdivisions, mode silence |
| `useJamSession` | `src/lib/hooks/use-jam-session.ts` | Realtime jam : presence, broadcast (metronome_sync, song_change, session_status), postgres_changes pour chat |
| `usePitchDetection` | `src/lib/hooks/use-pitch-detection.ts` | Detection de pitch par autocorrelation (`usePitchDetection(minFrequency)` : 50 Hz / FFT 4096 par defaut, `BASS_MIN_FREQUENCY` 28 Hz / FFT 8192 pour la basse ; A4=440Hz) |
| `useBandChat` | `src/lib/hooks/use-band-chat.ts` | Chat realtime groupe/repetition via postgres_changes |

---

## Notifications Push

### Types de notifications
friend_request, friend_accepted, friend_playing, rehearsal_logged, rehearsal_task, song_added, song_mastered, cover_posted, song_wishlisted, setlist_created, band_setlist_created, band_setlist_updated, band_setlist_deleted, band_created, band_joined, band_invitation, challenge_created, challenge_accepted, challenge_completed, challenge_won, jam_session_started, album_reviewed, activity_reaction, activity_comment, exercise_shared, rehearsal_created, rehearsal_updated, rehearsal_moved, rehearsal_reminder, rehearsal_cancelled, rehearsal_deleted, rehearsal_declined, rehearsal_soon, rehearsal_unanswered, rehearsal_log_reminder, planned_reminder, planned_missed, planned_invited, planned_answered, planned_moved, planned_cancelled, rehearsal_poll, rehearsal_poll_reminder, band_message, jam_message, band_recording, band_recording_comment, band_recording_reply, band_concert, band_concert_reminder, band_cash_settled, tempo_goal_reminder, goal_reminder, goal_result, plan_grant_reminder, plan_grant_ended, year_recap, week_recap, month_recap

### Infrastructure
- Service worker custom (`sw-push-handler.js`)
- Subscriptions stockees dans `push_subscriptions`
- Logs dans `notification_logs`
- Envoi via `web-push` (npm) avec VAPID
- Gestion automatique des subscriptions expirees (410 Gone → deletion)

---

## Variables d'environnement

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Stripe
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
STRIPE_SECRET_KEY=
STRIPE_PRICE_PRO_MONTHLY=
STRIPE_PRICE_PRO_YEARLY=
STRIPE_PRICE_BAND_MONTHLY=
STRIPE_PRICE_BAND_YEARLY=
STRIPE_PRICE_BAND_SHARED_MONTHLY=
STRIPE_PRICE_BAND_SHARED_YEARLY=
STRIPE_WEBHOOK_SECRET=

# Cron Vercel
CRON_SECRET=

# App
NEXT_PUBLIC_APP_URL=

# Web Push Notifications (VAPID)
NEXT_PUBLIC_VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:contact@ostinara.app

# Emails transactionnels (Resend) — confirmation liste d'attente
RESEND_API_KEY=
EMAIL_FROM=                   # ex. "Ostinara <bonjour@mondomaine.fr>" (domaine verifie dans Resend)
```

---

## Limites par plan

| Fonctionnalite | Free | Pro (9EUR/mois) | Band (24EUR/mois) |
|----------------|------|-----------------|-------------------|
| Morceaux en cours ou maitrises (hors repertoire de ses groupes) | 10 | illimite | illimite |
| Morceaux a apprendre | 20 | illimite | illimite |
| Covers | 3 | 20 Go par personne | 20 Go par personne |
| Amis | 5 | illimite | illimite |
| Albums a ecouter | 20 | illimite | illimite |
| Instruments | 2 | illimite | illimite |
| Sessions planifiees a venir | 3 | illimite, recurrence, un ami invite | idem |
| Matos (equipements / setups / envies) | 5 / 1 / 10 | illimite | illimite |
| Stats avancees | non | oui | oui |
| Lecteur Deezer | oui | oui | oui |
| Tablatures | non | oui | oui |
| Accordeur | oui | oui | oui |
| Recommandations d'albums | non | oui | oui |
| Groupes (bands) | non | non | oui |
| Creer un groupe | non | non | oui |
| Jam, repetitions, chat de groupe, fiche technique | sur invitation, si le titulaire du groupe a le plan Band | idem | oui |
| Niveau, carte des competences, « Toi contre toi » | oui | oui | oui |
| Bilan de session | oui (sans courbe du tempo) | oui | oui |
| Bilans de la semaine et de l'annee | oui | oui | oui |
| Bilan du mois | non | oui | oui |
| Avant / apres des prises | 2 prises, sur un seul morceau | oui | oui |
| Ralentir un enregistrement | oui | oui | oui |
| Boucle, montee de vitesse, boucles gardees | non | oui | oui |
| Partitions PDF (sur l'appareil) | non | 5 par morceau | 5 par morceau |
| Paroles et accords, transposition | oui | oui | oui |
| Mode scene | dans un groupe au plan Band | sur ses setlists | oui |
| Parcours guides | 1 a la fois | illimite | illimite |
| Objectifs en cours ou a venir | 2, sans tempo ni allure | illimite | illimite |
| Badge profil | non | Pro | Band |
| Personnes sur le plan | 1 | 1 | 5 (titulaire + 4 places) |
| Prix annuel | - | 86EUR/an (-20%) | 230EUR/an (-20%) |

---

## Conventions de code

### General
- TypeScript strict mode active
- Composants fonctionnels avec hooks
- Nommage : PascalCase pour composants, camelCase pour fonctions/variables
- Fichiers : kebab-case (ex: `song-card.tsx`)
- Path alias : `@/*` → `./src/*`

### Structure des composants
```tsx
// Imports
import { ... } from 'react'
import { ... } from '@/lib/...'
import { ... } from '@/components/ui/...'

// Types
interface Props { ... }

// Composant
export function ComponentName({ ... }: Props) {
  // Hooks
  // Handlers
  // Render
}
```

### Supabase
- Client server-side dans les Server Components et Server Actions
- Client browser dans les Client Components
- Toujours typer les retours avec les types de `@/types`

### Gestion d'erreurs
- Toujours gerer les cas d'erreur Supabase
- Afficher des messages user-friendly
- Logger les erreurs cote serveur

---

## PWA

### Configuration (next.config.mjs)
- **Dev** : PWA desactivee
- **Production** : Service worker genere automatiquement
- **Caching strategies** :
  - Supabase API : NetworkFirst (cache 5 min)
  - Spotify Images : CacheFirst (expiry 30 jours)
  - Google Fonts : CacheFirst (expiry 1 an)
  - Static assets : StaleWhileRevalidate
  - Next.js images : StaleWhileRevalidate (30 jours)

### Hors ligne (decembre 2026)
- **Page de repli** `/offline` (statique, publique dans le middleware : le service worker la met en cache souvent avant la connexion). Donnees lues dans IndexedDB (`src/lib/offline/db.ts`), copie remplie par `/api/offline/snapshot`.
- **Version hors ligne** (lot 2, gratuite) : `/offline` est une mini app, Accueil, Jouer, Biblio (morceaux, repertoire des groupes, setlists) et Agenda, dans `src/components/offline/`. L'ecran vit dans le `#` et se deduit sinon de l'adresse demandee (`src/lib/offline/route.ts`) : le service worker sert cette page a n'importe quelle URL. Le bandeau « Hors ligne » y mene. Ses textes sont embarques par `OfflineIntl` : tout nouveau namespace utilise la s'y ajoute.
- **La copie** (`loadOfflineSnapshot`, `src/lib/offline/snapshot-server.ts`) : morceaux, 200 sessions, feuilles de paroles, agenda a 6 mois, 100 setlists, repertoire de mes groupes avec ma note de poste. Une lecture qui echoue fait echouer toute la copie : l'appareil garde la precedente. Pas d'enregistrements ni de prises. Tout champ ajoute est optionnel dans `OfflineSnapshot` (les anciennes copies restent lues).
- **Jouer hors ligne** (`offline-play.tsx`) : programme, metronome, accordeur, exercices, routines, parcours ; pas le lecteur audio. `PracticeSessionProvider` y tourne avec `offline` (rien ne part au serveur) et partage son chrono avec l'app complete ; `DeviceSessionProvider` met toute session en attente. L'ecran reste monte quand on lit une fiche, pour que le metronome continue. Parcours : 7 seances d'avance dans la copie, avancement recalcule avec les sessions en attente (`src/lib/offline/paths.ts`). Une copie sans `instruments` ni `exercises` (ancienne) ne permet pas de jouer.
- **Modifier hors ligne** (lot 3, gratuit) : statut, tempo vise, notes et feuille de mes morceaux, transposition, note de poste, taches, presence aux repetes, note d'album. Les paroles d'un groupe restent en lecture seule. File `ostinara-changes` (`src/lib/offline/changes-db.ts`, base a part), une entree par chose modifiee ; `applyChanges` (`changes.ts`, pur) les pose sur la copie a l'affichage, la copie elle-meme n'est jamais reecrite.
  - Envoi apres les sessions par `applyOfflineChange` (`src/lib/actions/offline-changes.ts`), qui repasse par les actions existantes : memes droits, limites et push. Une nouvelle sorte de modification s'ajoute au type `OfflineChange` et a ses quatre `switch`.
  - Conflit : un texte porte `base`, celui qu'on avait sous les yeux ; s'il a change en ligne, `theirs` est garde et le bandeau propose « Verifier » (`changes-dialog.tsx`). Le reste : la derniere action gagne. Une repete deplacee refuse la reponse donnee pour l'ancienne date.
- **Preparer une repete ou un concert** (lot 4) : `/preparer/<setlist>?repete=<id>` (`getPreparation`, `src/lib/actions/prepare.ts`, `prepare-view.tsx`), membres d'un groupe actif, setlists de groupe seulement. Un appui rafraichit la copie, range le mode scene et telecharge un par un les enregistrements des morceaux de la setlist : audio coche d'avance, videos non. Rien ne se telecharge app fermee.
  - Fichiers dans `ostinara-recordings` (`src/lib/offline/recordings.ts`), effaces 7 jours apres l'evenement sauf `kept`, a la deconnexion, et quand l'enregistrement n'est plus lisible en ligne (groupe quitte, supprime). Un fichier incomplet n'est jamais garde.
  - La veille : les rappels existants (`rehearsal_reminder`, `band_concert_reminder`) ouvrent la preparation, pas de push en plus. Encart `PrepareBanner` sur l'accueil la veille et le jour meme, jusqu'a ce que ce soit pret ici (`ostinara_prepared`).
  - « Sur cet appareil » (`device-storage.tsx`) : `/profil/reglages/appareil` et `#appareil` dans la version hors ligne. Partitions et fichiers du lecteur n'existent que la : confirmation avant d'effacer.
- **Pages sans reseau** : `public/sw-offline.js` (importe par le service worker, avant Workbox) sert `/offline` a toute navigation qui echoue, ou qui depasse 8 s si l'appareil a une copie ; sauf `/scene/`, gardee par Workbox, et `/api/`, `/auth/`. Ne pas remettre `cacheStartUrl` de next-pwa : il gardait une page blanche.
- **Mise en production** : le meme fichier met de cote les JS et CSS de la version precedente (cache `previous-builds`, 8 jours), sans quoi le mode scene garde sur l'appareil s'ouvrirait casse.
- **Sessions en attente** : marquees du compte (`userId`), envoyees avec un `client_id` tire sur l'appareil, qui devient l'id de la premiere ligne de `practice_sessions` : un renvoi ne cree pas de double. La deconnexion les envoie d'abord, previent s'il en reste, et demande du reseau.

### Navigation
5 onglets definis dans `src/lib/navigation.ts` (`NAV_TABS`), chacun avec ses segments :
- **Accueil** (`/accueil`)
- **Jouer** (`/jouer`) : metronome, morceau, setlists, exercices, sessions ; accordeur en feuille
- **Biblio** (`/biblio`) : Morceaux, Albums, Covers
- **Commu** (`/commu`) : Feed, Covers, Albums, Amis, Defis, Groupes
- **Profil** (`/profil`) : Progression, Badges, Matos, Reglages

Desktop : `desktop-sidebar.tsx` ; mobile : `bottom-tab-bar.tsx` ; icones : `nav-icon.tsx`.
Routes de la progression : `/bilan/<annee>`, `/bilan/semaine/<lundi>`, `/bilan/mois/<AAAA-MM>` (stories plein ecran), `/jouer/parcours` et `/jouer/parcours/<id>` ; Jouer accepte aussi `?routine=<id>` et `?parcours=<id>`, la Biblio `?song=<id>&onglet=prises`.
Hors layout principal : `/bienvenue` (choix des instruments, route group `(onboarding)`), `/acces-anticipe` (landing liste d'attente).

---

## Commandes utiles

```bash
# Developpement (Turbopack)
npm run dev

# Build (Webpack - Turbopack en dev seulement)
npm run build

# Linting
npm run lint

# Dev en HTTPS sur un autre port (si le 3000 est pris sur la machine)
npx next dev --experimental-https -p 3002

# Traductions : regenere messages/*/index.ts et verifie fr = en
npm run check:i18n

# Types Supabase (apres modification du schema)
npx supabase gen types typescript --project-id <id> > src/types/supabase.ts
```

Un `npm run build` local regenere `public/fallback-*.js` (PWA) : ne pas les commiter, `git restore public/` puis supprimer le nouveau fichier.

---

## Cron Jobs (Vercel)

| Route | Schedule | Description |
|-------|----------|-------------|
| `/api/cron/rehearsal-reminders` | Tous les jours a 8h UTC | Envoie des notifications push de rappel pour les repetitions du jour |
| `/api/cron/practice-reminders` | Tous les jours a 16h UTC | Rappels de pratique, purges (sessions en direct, jams oubliees), push du bilan de l'annee (une fois, a partir du 28 decembre) |
| `/api/cron/planning` | Toutes les 5 min (Supabase Cron) | Rappels des sessions planifiees et des repetes, push des bilans de semaine (dimanche 19 h) et de mois (le 1er a 10 h) |

---

## Notes de design

- **Palette** : Tons chauds (ambres/bois) evoquant les instruments acoustiques
- **UI** : Clean, moderne, mobile-first
- **Theme** : Light/Dark mode (next-themes)
- **Inspiration** : Spotify (navigation), Strava (progression), Instagram (feed social)
