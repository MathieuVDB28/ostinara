import type { AgendaEvent } from "@/lib/agenda";

// Types pour les morceaux
export type SongDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert';
export type SongStatus = 'want_to_learn' | 'learning' | 'mastered';

export interface Song {
  id: string;
  user_id: string;
  title: string;
  artist: string;
  album?: string;
  cover_url?: string;
  deezer_id?: string;
  preview_url?: string;
  difficulty?: SongDifficulty;
  status: SongStatus;
  progress_percent: number;
  tuning: string;
  capo_position: number;
  tabs_url?: string;
  notes?: string;
  target_bpm?: number;
  /** Tempo d'origine, analyse du temps de Spotify (historique, plus ecrit). */
  spotify_bpm?: number;
  /* Pont Songsterr : l'analyse de la tab reste sur le morceau, pour que
     l'ouvrir donne la tab, le tempo et les sections sans rien retelecharger. */
  songsterr_id?: number;
  tab_bpm?: number;
  tab_time_signature_beats?: number;
  tab_time_signature_value?: number;
  tab_total_measures?: number;
  tab_sections?: PlayedSection[];
  tab_synced_at?: string;
  /** D'ou vient le morceau quand un pont l'a ajoute (null : a la main). */
  added_from?: SongOrigin | null;
  /** Le nom de l'album, de l'ami ou de l'adversaire d'origine. */
  added_from_label?: string | null;
  created_at: string;
  updated_at: string;
  covers_count?: number;
  /**
   * Statut et progression par instrument. `status` et `progress_percent`
   * ci-dessus en sont la synthese (le meilleur des deux), tenue par la base.
   */
  parts?: SongPart[];
}

export interface SongPart {
  instrument: Instrument;
  status: SongStatus;
  progress_percent: number;
  /** Objectif date (Pro) : tel tempo a telle date, pour cet instrument. */
  goal_bpm?: number | null;
  goal_date?: string | null;
}

export type GoalKind =
  | "minutes"
  | "sessions"
  | "days"
  | "mastered"
  | "song"
  | "tempo"
  | "exercise_tempo"
  | "bpm"
  | "covers"
  | "free";

export type GoalPeriodKind = "month" | "quarter" | "year" | "custom";

/** Un objectif personnel. L'avancement se mesure a la lecture (lib/goals.ts). */
export interface Goal {
  id: string;
  user_id: string;
  kind: GoalKind;
  target_value: number;
  title: string | null;
  /** null : tous les instruments. */
  instrument: Instrument | null;
  song_id: string | null;
  exercise_id: string | null;
  item_title: string | null;
  item_subtitle: string | null;
  item_cover_url: string | null;
  period_kind: GoalPeriodKind;
  start_date: string;
  end_date: string;
  baseline_value: number | null;
  reached_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Ce que garde l'activite `goal_reached` : de quoi ecrire la carte dans la langue de qui la lit. */
export type GoalActivityMetadata = Pick<
  Goal,
  "kind" | "target_value" | "title" | "item_title" | "item_cover_url" | "period_kind" | "start_date" | "end_date"
> & { reached_on: string };

/** Une prise privee d'un morceau (Pro), dans le bucket covers. */
export interface SongTake {
  id: string;
  user_id: string;
  song_id: string;
  instrument: Instrument | null;
  title: string | null;
  note: string | null;
  media_path: string;
  media_type: "audio" | "video";
  mime_type: string | null;
  duration_seconds: number | null;
  file_size_bytes: number | null;
  recorded_at: string;
  created_at: string;
  /** Lien signe (6 h). */
  media_url: string | null;
}

export type SongOrigin = "album" | "friend" | "challenge";

export interface CreateSongInput {
  title: string;
  artist: string;
  album?: string;
  cover_url?: string;
  deezer_id?: string;
  preview_url?: string;
  difficulty?: SongDifficulty;
  status?: SongStatus;
  tuning?: string;
  capo_position?: number;
  tabs_url?: string;
  notes?: string;
  added_from?: SongOrigin;
  added_from_label?: string;
}

export interface UpdateSongInput {
  /**
   * L'instrument vise par `status` et `progress_percent` (partie du
   * morceau). Absent : l'instrument principal. Pas une colonne de songs.
   */
  instrument?: Instrument;
  title?: string;
  artist?: string;
  album?: string;
  cover_url?: string;
  difficulty?: SongDifficulty;
  status?: SongStatus;
  progress_percent?: number;
  tuning?: string;
  capo_position?: number;
  tabs_url?: string;
  notes?: string;
  target_bpm?: number;
  songsterr_id?: number | null;
  tab_bpm?: number | null;
  tab_time_signature_beats?: number | null;
  tab_time_signature_value?: number | null;
  tab_total_measures?: number | null;
  tab_sections?: PlayedSection[];
  tab_synced_at?: string | null;
}

// Types pour la wishlist
export interface WishlistSong {
  id: string;
  user_id: string;
  title: string;
  artist: string;
  album?: string;
  cover_url?: string;
  deezer_id?: string;
  preview_url?: string;
  created_at: string;
}

export interface CreateWishlistSongInput {
  title: string;
  artist: string;
  album?: string;
  cover_url?: string;
  deezer_id?: string;
  preview_url?: string;
}

// Catalogue musical (Deezer, cf. src/lib/services/deezer.ts). Les ecrans ne
// connaissent que ces formes : changer de fournisseur ne touche que le service.
export interface CatalogImage {
  url: string;
  width: number;
  height: number;
}

export interface CatalogArtistRef {
  id?: string;
  name: string;
}

export interface CatalogTrack {
  id: string;
  name: string;
  artists: CatalogArtistRef[];
  album: { id: string; name: string; images: CatalogImage[] };
  duration_ms: number;
  /** Extrait de 30 secondes. */
  preview_url: string | null;
  url: string;
}

export interface CatalogAlbum {
  id: string;
  name: string;
  artists: CatalogArtistRef[];
  /** De la plus grande a la plus petite. */
  images: CatalogImage[];
  /** Lien d'ecoute. */
  url: string;
  /** Vide dans les resultats de recherche : seule la fiche la donne. */
  release_date: string;
  total_tracks: number;
  /** album, ep, single, compile. */
  record_type?: string;
  /** Nombre de fans de l'album (discographie seulement). */
  fans?: number;
}

/** Un album recommande, et pourquoi il l'est. */
export interface AlbumRecommendation extends CatalogAlbum {
  /** « Parce que tu joues Metallica », « Proche de Paranoid ». */
  reason: string;
}

export interface CatalogAlbumDetails extends CatalogAlbum {
  label?: string;
  genres: string[];
  tracks: { items: CatalogAlbumTrack[] };
}

export interface CatalogAlbumTrack {
  id: string;
  name: string;
  track_number: number;
  disc_number: number;
  duration_ms: number;
  preview_url?: string | null;
}

export interface CatalogArtist {
  id: string;
  name: string;
  images: CatalogImage[];
  fans: number;
  album_count: number;
  url: string;
}

export interface AlbumCommunityStats {
  avg_rating: number;
  review_count: number;
}

// Encyclopedie : l'article Wikipedia et la fiche Wikidata d'un album ou d'un artiste
export type WikiLang = 'fr' | 'en';

export interface WikiSection {
  title: string;
  paragraphs: string[];
  /** Les sous-sections (=== … ===), a plat. */
  subsections: { title: string; paragraphs: string[] }[];
}

export interface WikiArticle {
  title: string;
  url: string;
  /** Peut differer de la langue demandee : l'anglais sert de secours. */
  lang: WikiLang;
  intro: string[];
  sections: WikiSection[];
}

/** Une ligne de la fiche : « Producteur » → « Daft Punk, Todd Edwards ». */
/** Le libelle d'une ligne de fiche se traduit a l'affichage : albums.wiki.facts.<label>. */
export type WikiFactKey =
  | "released" | "recorded" | "studio" | "production" | "genre" | "label"
  | "born" | "instruments" | "origin" | "active";

export interface WikiFact {
  label: WikiFactKey;
  value: string;
}

export interface WikiAlbumLink {
  name: string;
  /** Pour la page /albums/{id}, quand on le trouve sur Deezer. */
  deezerId?: string;
}

export interface AlbumEncyclopedia {
  wikidataId: string;
  article: WikiArticle | null;
  facts: WikiFact[];
  previous: WikiAlbumLink | null;
  next: WikiAlbumLink | null;
}

export interface WikiBandMember {
  name: string;
  /** Libelles Wikidata, deja traduits (« guitare », « chant »). */
  instruments: string[];
  /** Ses instruments vus par l'app, pour reconnaitre son poste. */
  posts: Instrument[];
  since?: string;
  until?: string;
  current: boolean;
}

export interface ArtistEncyclopedia {
  wikidataId: string;
  article: WikiArticle | null;
  facts: WikiFact[];
  /** Vide pour un artiste solo, ou quand Wikidata ne les connait pas. */
  members: WikiBandMember[];
}

// Albums de la semaine : les ecoutes de toute la communaute, agregees
export interface WeeklyAlbum {
  /** deezer_id, ou « titre|artiste » pour les albums ajoutes a la main */
  key: string;
  album_name: string;
  artist_name: string;
  cover_url: string | null;
  deezer_id: string | null;
  /** Moyenne des notes de la semaine, 0–10 (une unite = une demi-etoile) */
  avg_rating: number;
  review_count: number;
  /** La note de l'utilisateur courant cette semaine, s'il l'a ecoute */
  user_rating: number | null;
}

export interface WeeklyAlbums {
  /** Lundi de la semaine, AAAA-MM-JJ (heure de Paris) */
  week_start: string;
  /** Dimanche de la semaine, AAAA-MM-JJ */
  week_end: string;
  /** 0 = semaine en cours, 1 = semaine derniere, … */
  week_offset: number;
  albums: WeeklyAlbum[];
}

// Types pour le profil
export type UserPlan = 'free' | 'pro' | 'band';

// Les instruments du musicien (cf. src/lib/instruments.ts pour les libelles)
export type Instrument = 'guitar' | 'bass' | 'drums' | 'keys' | 'other';
export type SkillLevel = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export interface ProfileInstrument {
  instrument: Instrument;
  level: SkillLevel;
  is_primary: boolean;
  /** Precise « autre » : ukulele, violon… */
  custom_label?: string | null;
}

// Types pour les abonnements Stripe
export type SubscriptionStatus = 'none' | 'active' | 'past_due' | 'canceled' | 'trialing' | 'incomplete' | 'incomplete_expired' | 'unpaid' | 'paused';

export interface Profile {
  id: string;
  username: string;
  display_name?: string;
  avatar_url?: string;
  plan: UserPlan;
  created_at: string;
  bio?: string;
  instagram_url?: string;
  tiktok_url?: string;
  twitter_url?: string;
  facebook_url?: string;
  is_private: boolean;
  updated_at?: string;
  /** Joint depuis profile_instruments quand la requete le demande. */
  instruments?: ProfileInstrument[];
  /** Equipe editoriale (blog + forum). NULL = membre ordinaire. */
  staff_role?: StaffRole | null;
}

/** Ce qu'on peut boucler et ralentir sur un morceau, en plus de son fichier. */
export interface PracticeSource {
  /** `take:<id>`, `cover:<id>` ou `recording:<id>`, comme song_loops.source. */
  key: string;
  kind: 'take' | 'cover' | 'recording';
  label: string | null;
  date: string;
  url: string;
  mediaType: 'audio' | 'video';
  durationSeconds: number | null;
}

/** Un passage garde (table song_loops). Secondes, et vitesse en %. */
export interface SongLoop {
  id: string;
  source: string;
  name: string;
  start: number;
  end: number;
  speed: number;
}

/** Un plan offert, avec une date de fin (table plan_grants). */
export interface PlanGrant {
  plan: Exclude<UserPlan, 'free'>;
  starts_at: string;
  ends_at: string;
}

/**
 * Ce qui ne regarde que soi : la table profile_private, lisible par son
 * seul proprietaire (cf. docs/profils-prives.md). `profiles`, lui, est
 * lisible par tous.
 */
export interface ProfilePrivate {
  stripe_customer_id?: string;
  stripe_subscription_id?: string;
  subscription_status?: SubscriptionStatus;
  subscription_period_end?: string;
  locale?: 'fr' | 'en';
  /** Rappels de pratique (morceau delaisse, pause, serie, plan). Vrai par defaut. */
  practice_reminders?: boolean;
  /** Partager ses sessions avec ses amis (feed + notification). Vrai par defaut. */
  share_sessions?: boolean;
  /** Etre prevenu quand un ami lance une session. Vrai par defaut. */
  notify_friends_playing?: boolean;
  /** Rappels de ses sessions planifiees, invitations comprises. Vrai par defaut. */
  notify_planned?: boolean;
  /** Relance le soir d'une session planifiee pas jouee. Vrai par defaut. */
  notify_planned_missed?: boolean;
  /** Repetes : rappels et changements. Vrai par defaut. */
  notify_rehearsals?: boolean;
}

// Equipe editoriale : admin (nomme les autres) ou editor (blog + moderation)
export type StaffRole = 'admin' | 'editor';
export type StaffApplicationStatus = 'pending' | 'accepted' | 'declined';

export interface StaffApplication {
  id: string;
  user_id: string;
  motivation: string;
  links: string | null;
  status: StaffApplicationStatus;
  reviewed_at: string | null;
  created_at: string;
  user?: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'> & {
    instruments?: ProfileInstrument[];
  };
}

// === Blog ===
export type BlogPostStatus = 'draft' | 'published';
export type BlogCategory =
  | 'gear' | 'technique' | 'theory' | 'learning'
  | 'home_studio' | 'band_life' | 'culture' | 'news';

export type BlogAuthor = Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url' | 'bio'>;

/** Un article sans son contenu : listes, cartes, flux RSS. */
export interface BlogPostSummary {
  id: string;
  slug: string;
  locale: 'fr' | 'en';
  translation_group: string;
  title: string;
  excerpt: string | null;
  cover_url: string | null;
  category: BlogCategory;
  instruments: Instrument[];
  reading_minutes: number;
  status: BlogPostStatus;
  published_at: string | null;
  updated_at: string;
  author: BlogAuthor | null;
}

export interface BlogPost extends BlogPostSummary {
  /** Le document de l'editeur (JSON Tiptap), cf. src/lib/blog/document.ts. */
  content: unknown;
}

export interface BlogComment {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  edited_at: string | null;
  created_at: string;
  user: Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'> | null;
}

// === Forum ===
export type ForumCategory =
  | 'gear_buying' | 'setup_repair' | 'technique' | 'theory'
  | 'home_studio' | 'band_stage' | 'introductions' | 'off_topic';
export type ForumReportReason = 'spam' | 'abuse' | 'off_topic' | 'other';
export type ForumAuthor = Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'> & {
  staff_role?: StaffRole | null;
};

/** La fiche d'un instrument du Matos, recopiee dans le sujet (publique). */
export interface ForumGearSnapshot {
  type: GearType;
  brand: string;
  model: string;
  year: number | null;
  color: string | null;
  image_url: string | null;
}

export interface ForumTopicSummary {
  id: string;
  slug: string;
  locale: 'fr' | 'en';
  category: ForumCategory;
  title: string;
  instruments: Instrument[];
  reply_count: number;
  solved_reply_id: string | null;
  is_pinned: boolean;
  is_locked: boolean;
  is_hidden: boolean;
  last_activity_at: string;
  created_at: string;
  author: ForumAuthor | null;
}

export interface ForumTopic extends ForumTopicSummary {
  body: string;
  images: string[];
  gear: ForumGearSnapshot | null;
  edited_at: string | null;
}

export interface ForumReply {
  id: string;
  topic_id: string;
  body: string;
  vote_count: number;
  is_hidden: boolean;
  edited_at: string | null;
  created_at: string;
  author: ForumAuthor | null;
  /** J'ai vote pour cette reponse. */
  voted?: boolean;
}

export interface ForumReport {
  id: string;
  reason: ForumReportReason;
  note: string | null;
  created_at: string;
  reporter: Pick<Profile, 'id' | 'username' | 'display_name'> | null;
  topic: Pick<ForumTopic, 'id' | 'slug' | 'title' | 'body' | 'is_hidden'> | null;
  reply: (Pick<ForumReply, 'id' | 'body' | 'is_hidden'> & {
    topic: Pick<ForumTopic, 'slug' | 'title'> | null;
  }) | null;
}

export interface StaffMember {
  id: string;
  username: string;
  display_name?: string;
  avatar_url?: string;
  staff_role: StaffRole;
}

// Types pour les liens sociaux
export interface SocialLinks {
  instagram?: string;
  tiktok?: string;
  twitter?: string;
  facebook?: string;
}

// Types pour les favoris
export interface FavoriteSong {
  id: string;
  user_id: string;
  song_id: string;
  position: number;
  created_at: string;
  song: Song;
}

/** Un morceau favori tel que la vitrine l'affiche (get_profile_favorite_songs). */
export interface ShowcaseFavoriteSong {
  id: string;
  position: number;
  song: Pick<Song, 'id' | 'title' | 'artist' | 'cover_url'>;
}

/** Un sujet du forum, sur le profil de son auteur. */
export type ProfileForumTopic = Pick<
  ForumTopicSummary,
  'id' | 'slug' | 'category' | 'title' | 'reply_count' | 'solved_reply_id' | 'created_at'
>;

export interface FavoriteAlbum {
  id: string;
  user_id: string;
  album_name: string;
  artist_name: string;
  cover_url?: string;
  deezer_id?: string;
  position: number;
  created_at: string;
}

// Type pour le profil utilisateur complet (propre profil)
/** Son propre profil : le public et le prive, a plat (getMyProfile). */
export interface UserProfile extends Profile, ProfilePrivate {
  favorite_songs: FavoriteSong[];
  favorite_albums: FavoriteAlbum[];
  favorite_gear: FavoriteGear[];
  stats: {
    totalSongs: number;
    masteredSongs: number;
    totalCovers: number;
    friendsCount: number;
  };
}

// Type pour un profil public (profil d'autres utilisateurs)
export interface PublicProfile {
  profile: Profile;
  favorite_songs: ShowcaseFavoriteSong[] | null;
  favorite_albums: FavoriteAlbum[] | null;
  favorite_gear: FavoriteGear[] | null;
  gear_items: PublicGearItem[] | null;
  /** Ses envies de matos partagees (vitrine). */
  gear_wishlist: GearWishlistItem[] | null;
  recent_songs: Song[] | null;
  recent_covers: CoverWithSong[];
  all_songs: Song[] | null;
  wishlist: WishlistSong[] | null;
  playlists: PlaylistWithSongs[] | null;
  album_reviews: AlbumReview[] | null;
  practice_stats: {
    currentStreak: number;
    totalSessions: number;
    totalMinutes: number;
    minutesThisWeek: number;
  } | null;
  /** Les dernieres sessions partagees (activites `session_completed`). */
  stats: {
    totalSongs: number | null;
    masteredSongs: number | null;
    totalCovers: number;
    totalAlbumReviews: number;
  };
  friendship_status: FriendshipStatus | 'none' | 'self';
  /** La ligne d'amitie, pour accepter, annuler ou retirer depuis le profil. */
  friendship_id: string | null;
  /** Demande en attente envoyee par ce profil : on peut l'accepter. */
  request_incoming: boolean;
  is_friend: boolean;
  /** Ses derniers sujets du forum (vitrine). */
  forum_topics: ProfileForumTopic[];
}

// Inputs pour mise à jour du profil
export interface UpdateProfileInput {
  display_name?: string;
  bio?: string;
  instagram_url?: string;
  tiktok_url?: string;
  twitter_url?: string;
  facebook_url?: string;
  is_private?: boolean;
  avatar_url?: string;
  practice_reminders?: boolean;
  share_sessions?: boolean;
  notify_friends_playing?: boolean;
  notify_planned?: boolean;
  notify_planned_missed?: boolean;
  notify_rehearsals?: boolean;
}

// Inputs pour gestion des favoris
export interface SetFavoriteSongInput {
  song_id: string;
  position: number; // 1-4
}

export interface SetFavoriteAlbumInput {
  album_name: string;
  artist_name: string;
  cover_url?: string;
  deezer_id?: string;
  position: number; // 1-4
}

// Types pour les covers
export type CoverVisibility = 'private' | 'friends' | 'public';
export type CoverMediaType = 'video' | 'audio';

export interface Cover {
  id: string;
  user_id: string;
  song_id: string;
  media_url: string;
  media_type: CoverMediaType;
  thumbnail_url?: string;
  duration_seconds?: number;
  file_size_bytes?: number;
  visibility: CoverVisibility;
  description?: string;
  /** La cover a laquelle celle-ci repond, quand c'en est une. */
  reply_to_cover_id?: string | null;
  created_at: string;
  /** Le matos joue sur la cover — repris du morceau a la publication. */
  gear?: CoverGearTag[];
}

/** Ce qu'une cover dit de son matos : « Joué avec Fender Stratocaster ». */
export type CoverGearTag = Pick<GearItem, "id" | "type" | "brand" | "model">;

export interface CoverWithSong extends Cover {
  song: Song;
}

export interface CreateCoverInput {
  song_id: string;
  media_url: string;
  media_type: CoverMediaType;
  thumbnail_url?: string;
  duration_seconds?: number;
  file_size_bytes?: number;
  visibility?: CoverVisibility;
  description?: string;
  reply_to_cover_id?: string | null;
}

export interface UpdateCoverInput {
  visibility?: CoverVisibility;
  description?: string;
}

// Types pour les amitiés
export type FriendshipStatus = 'pending' | 'accepted' | 'blocked';

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: FriendshipStatus;
  created_at: string;
  updated_at: string;
}

export interface FriendshipWithProfile extends Friendship {
  requester: Profile;
  addressee: Profile;
}

// Type pour un ami (profil + infos relation)
export interface Friend {
  id: string; // friendship id
  profile: Profile;
  since: string; // created_at de l'amitié
}

// Type pour une demande d'ami entrante
export interface FriendRequest {
  id: string; // friendship id
  requester: Profile;
  created_at: string;
}

// Types pour les activités
export type ActivityType = 'song_added' | 'song_learning' | 'song_mastered' | 'cover_posted' | 'friend_added' | 'song_wishlisted' | 'setlist_created' | 'band_created' | 'band_joined' | 'challenge_created' | 'challenge_accepted' | 'challenge_completed' | 'challenge_won' | 'album_reviewed' | 'exercise_shared' | 'gear_added' | 'gear_wishlisted' | 'album_wishlisted' | 'badge_unlocked' | 'session_completed' | 'rehearsal_logged' | 'artist_ranked' | 'year_recap' | 'before_after' | 'goal_reached';

export interface Activity {
  id: string;
  user_id: string;
  type: ActivityType;
  reference_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ActivityWithProfile extends Activity {
  user: Profile;
}

export interface ActivityWithDetails extends ActivityWithProfile {
  song?: Song;
  cover?: CoverWithSong;
  friend?: Profile;
  wishlistSong?: WishlistSong;
  albumReview?: AlbumReview;
  albumWishlistItem?: AlbumWishlistItem;
  /** L'album d'une review, de mon cote : deja ecoute (note) ou dans ma liste « À écouter ». */
  myAlbumStatus?: "reviewed" | "wishlisted";
  /** Le morceau de l'activite (ajoute, appris, maitrise, en cover) est deja dans ma biblio. */
  songInMyLibrary?: boolean;
  /**
   * Les details (accordage, capo, tempo, difficulte) des morceaux d'une
   * session, par id, lus a l'affichage : ceux que la RLS laisse voir.
   */
  sessionSongs?: Record<
    string,
    Pick<Song, "tuning" | "capo_position" | "difficulty" | "target_bpm" | "tab_bpm" | "spotify_bpm">
  >;
  reactions?: ReactionSummary[];
  commentCount?: number;
  currentUserReactions?: string[];
  /** Avant / apres : les deux prises, liens signes par le serveur pour cette carte. */
  beforeAfter?: {
    before: { url: string; type: "audio" | "video" };
    after: { url: string; type: "audio" | "video" };
  };
}

// Types pour les réactions et commentaires d'activités
export interface ActivityReaction {
  id: string;
  activity_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export interface ReactionSummary {
  emoji: string;
  count: number;
  reacted: boolean; // l'utilisateur courant a-t-il réagi avec cet emoji
}

export interface ActivityComment {
  id: string;
  activity_id: string;
  user_id: string;
  content: string;
  created_at: string;
  edited_at: string | null;
}

export interface ActivityCommentWithProfile extends ActivityComment {
  user: Profile;
}

// Type pour le profil d'un ami avec ses données
export interface FriendProfile {
  profile: Profile;
  songs: Song[];
  covers: CoverWithSong[];
  friendship: Friendship;
  stats: {
    totalSongs: number;
    masteredSongs: number;
    totalCovers: number;
  };
}

// Types pour la recherche d'utilisateurs
export interface UserSearchResult {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  friendshipStatus: FriendshipStatus | 'none' | 'self';
}

// Input types pour les activités
export interface CreateActivityInput {
  type: ActivityType;
  reference_id?: string;
  metadata?: Record<string, unknown>;
}

// Types pour les sessions de pratique
export type SessionMood = 'frustrated' | 'neutral' | 'good' | 'great' | 'on_fire';
export type EnergyLevel = 'low' | 'medium' | 'high';
export type SongSection = 'intro' | 'verse' | 'chorus' | 'bridge' | 'solo' | 'outro' | 'full_song';

export interface PracticeSession {
  id: string;
  user_id: string;
  rehearsal_id?: string | null;
  song_id: string | null;
  duration_minutes: number;
  practiced_at: string;
  bpm_achieved: number | null;
  /** Le tempo du morceau, prerempli sur une session passee : pas un tempo tenu. */
  reference_bpm?: number | null;
  mood: SessionMood | null;
  energy_level: EnergyLevel | null;
  sections_worked: SongSection[];
  session_goals: string | null;
  goals_achieved: boolean;
  notes: string | null;
  /** Les lignes d'une session a plusieurs morceaux partagent cet id. */
  session_group_id?: string | null;
  /** L'instrument joue pendant la session. */
  instrument?: Instrument | null;
  created_at: string;
  updated_at: string;
}

export interface PracticeSessionWithSong extends PracticeSession {
  song: Song | null;
  /** Les exercices joues, rattaches a la ligne « hors morceau » de la session. */
  exercises?: PracticeSessionExercise[];
}

/** Un exercice d'une session : une fiche, ou un exo express (nom seul). */
export interface PracticeSessionExercise {
  id: string;
  practice_session_id: string;
  exercise_id: string | null;
  exercise_name: string | null;
  exercise_category: ExerciseCategory | null;
  duration_minutes: number;
  bpm_achieved: number | null;
  created_at: string;
}

/** Un exercice a enregistrer avec la session. */
export interface PracticeSessionExerciseEntry {
  /** Absent pour un exo express. */
  exercise_id?: string | null;
  name: string;
  category?: ExerciseCategory | null;
  duration_minutes: number;
  bpm_achieved?: number;
}

/** Un morceau d'une session a plusieurs morceaux, avec son temps et son tempo. */
export interface PracticeSessionSongEntry {
  /** Null pour le temps joue sans morceau. */
  song_id: string | null;
  duration_minutes: number;
  bpm_achieved?: number;
  /** Le tempo du morceau, garde sans compter comme tenu. */
  reference_bpm?: number;
  /** Les parties jouees sur ce morceau. Absent : celles de la session. */
  sections_worked?: SongSection[];
}

export interface CreatePracticeSessionInput {
  /**
   * Un uuid tire sur l'appareil, le meme a chaque renvoi : une session deja
   * enregistree dont la reponse s'est perdue n'est pas creee deux fois.
   */
  client_id?: string;
  /** La repete d'ou vient ce temps : il faut y etre tague, une session par repete (base). */
  rehearsal_id?: string;
  /**
   * Plusieurs morceaux : une ligne par morceau, groupees. Quand il est
   * present, il remplace `song_id`, `duration_minutes` et `bpm_achieved`.
   */
  songs?: PracticeSessionSongEntry[];
  song_id?: string;
  /** L'instrument joue. Absent : l'instrument principal. */
  instrument?: Instrument;
  duration_minutes: number;
  practiced_at?: string;
  bpm_achieved?: number;
  /** Le tempo du morceau, garde sans compter comme tenu. */
  reference_bpm?: number;
  mood?: SessionMood;
  energy_level?: EnergyLevel;
  sections_worked?: SongSection[];
  session_goals?: string;
  goals_achieved?: boolean;
  notes?: string;
  /**
   * Les exercices joues. Leur temps s'ajoute a la ligne sans morceau de la
   * session (creee au besoin) : avec des exercices, passer `songs` (meme
   * vide) plutot que `song_id` / `duration_minutes`.
   */
  exercises?: PracticeSessionExerciseEntry[];
  /**
   * Partager la session avec ses amis (feed + notification). Absent : le
   * reglage du profil (`profile_private.share_sessions`).
   */
  share?: boolean;
}

/**
 * Ce que l'activite `session_completed` garde de la session : un
 * instantane, pour que le feed n'ait pas a relire les sessions (privees)
 * ni les morceaux (qui peuvent disparaitre).
 */
export interface SessionActivityMetadata {
  instrument: Instrument;
  duration_minutes: number;
  practiced_at: string;
  mood: SessionMood | null;
  energy_level: EnergyLevel | null;
  sections_worked: SongSection[];
  session_goals: string | null;
  goals_achieved: boolean;
  notes: string | null;
  songs: {
    id: string;
    title: string;
    artist: string;
    cover_url: string | null;
    minutes: number;
    bpm: number | null;
    /** Les parties jouees sur ce morceau. Absent sur les activites plus anciennes. */
    sections?: SongSection[];
  }[];
  /** Absent sur les activites d'avant les exercices. */
  exercises?: {
    id: string | null;
    name: string;
    category: ExerciseCategory | null;
    minutes: number;
    bpm: number | null;
  }[];
}

export interface UpdatePracticeSessionInput {
  song_id?: string | null;
  duration_minutes?: number;
  practiced_at?: string;
  bpm_achieved?: number | null;
  reference_bpm?: number | null;
  mood?: SessionMood | null;
  energy_level?: EnergyLevel | null;
  sections_worked?: SongSection[];
  session_goals?: string | null;
  goals_achieved?: boolean;
  notes?: string | null;
}

export interface PracticeStats {
  totalSessions: number;
  totalMinutes: number;
  averageSessionLength: number;
  sessionsThisWeek: number;
  minutesThisWeek: number;
  currentStreak: number;
  longestStreak: number;
  mostPracticedSong: { song: Song; count: number } | null;
}

export interface PracticeSessionFilters {
  songId?: string;
  startDate?: string;
  endDate?: string;
  mood?: SessionMood;
}

export interface SongPracticeStats {
  totalSessions: number;
  totalMinutes: number;
  lastPracticed: string | null;
  averageBpm: number | null;
  bestBpm: number | null;
}

// Types pour les graphiques de progression
export interface HeatmapDay {
  date: string; // Format YYYY-MM-DD
  minutes: number;
  sessions: number;
  level: 0 | 1 | 2 | 3 | 4; // Intensité 0 = rien, 4 = max
}

export interface HeatmapData {
  days: HeatmapDay[];
  maxMinutes: number;
  totalDays: number;
  activeDays: number;
}

export interface BpmProgressPoint {
  date: string;
  bpm: number;
  songTitle: string;
}

export interface BpmProgressData {
  songId: string;
  songTitle: string;
  songArtist: string;
  coverUrl?: string;
  points: BpmProgressPoint[];
  bestBpm: number;
  latestBpm: number;
  improvement: number; // % d'amélioration
}

export interface MoodDistribution {
  mood: SessionMood;
  count: number;
  percentage: number;
  /** Le libelle se traduit a l'affichage : enums.mood.<mood>. */
  emoji: string;
  color: string;
}

export interface SongPracticeDistribution {
  songId: string;
  songTitle: string;
  songArtist: string;
  coverUrl?: string;
  totalMinutes: number;
  totalSessions: number;
  percentage: number;
}

export interface ChartData {
  heatmap: HeatmapData;
  bpmProgress: BpmProgressData[];
  moodDistribution: MoodDistribution[];
  songDistribution: SongPracticeDistribution[];
  /** Le temps par instrument, sur toute la periode (filtre ou non). */
  instrumentDistribution?: { instrument: Instrument; minutes: number }[];
}

// Types pour les filtres et tri de la bibliothèque
export type SortOption =
  | 'date_desc'
  | 'date_asc'
  | 'title_asc'
  | 'title_desc'
  | 'progress_desc'
  | 'difficulty_asc'
  | 'difficulty_desc';

export interface FilterState {
  difficulties: SongDifficulty[];
  tunings: string[];
  hasCapo: boolean | null;
}

// =============================================
// Types pour les groupes (Bands)
// =============================================
export type BandMemberRole = 'owner' | 'admin' | 'member';
export type BandInvitationStatus = 'pending' | 'accepted' | 'declined';

export interface Band {
  id: string;
  name: string;
  description?: string;
  cover_url?: string;
  owner_id: string;
  /** Depuis quand le titulaire n'a plus le plan Band. Tenu par la base. */
  plan_lapsed_at?: string | null;
  /** Adresse de la page publique (/groupe/<slug>), tenue par la base. */
  slug?: string;
  /** Page publique visible (masquee aussi en lecture seule, cote base). */
  public_page?: boolean;
  created_at: string;
  updated_at: string;
}

export interface BandMember {
  id: string;
  band_id: string;
  user_id: string;
  role: BandMemberRole;
  joined_at: string;
  /** Le poste tenu dans ce groupe (pas forcement l'instrument principal). */
  instrument?: Instrument | null;
  /** Precise « autre » : chant, saxo… */
  instrument_label?: string | null;
  /** Recevoir les notifications des setlists du groupe (reglage de chacun). */
  setlist_notifications?: boolean;
  /** Notifications des repetes de ce groupe. */
  rehearsal_notifications?: boolean;
  /** Notifications du chat de ce groupe (general et fils des repetes). */
  chat_notifications?: boolean;
}

export interface BandMemberWithProfile extends BandMember {
  profile: Profile;
}

export interface BandWithMembers extends Band {
  members: BandMemberWithProfile[];
  owner: Profile;
}

export interface BandInvitation {
  id: string;
  band_id: string;
  inviter_id: string;
  invitee_id: string;
  status: BandInvitationStatus;
  created_at: string;
  updated_at: string;
}

export interface BandInvitationWithDetails extends BandInvitation {
  band: Band;
  inviter: Profile;
}

export interface CreateBandInput {
  name: string;
  description?: string;
  cover_url?: string;
}

export interface UpdateBandInput {
  name?: string;
  description?: string;
  cover_url?: string;
}

// =============================================
// Types pour les Setlists
// =============================================
export type SetlistItemType = 'song' | 'section' | 'exercise';

// Section jouée dans une tab (pour les setlists)
export interface PlayedSection {
  name: string;         // e.g., "Refrain", "Couplet 1", "Solo"
  startMeasure: number; // Mesure de début
  endMeasure: number;   // Mesure de fin
}

// Les noms proposes pour les sections jouees : setlists.playedPresets.<key>.
export const PLAYED_SECTION_PRESETS = [
  'intro', 'verse1', 'verse2', 'verse3',
  'chorus', 'preChorus', 'postChorus',
  'bridge', 'solo', 'outro', 'break', 'riff',
] as const;

export interface Setlist {
  id: string;
  name: string;
  description?: string;
  concert_date?: string;
  /** « HH:MM:SS », heure locale du concert. */
  concert_time?: string | null;
  venue?: string;
  city?: string | null;
  ticket_url?: string | null;
  band_id?: string;
  user_id: string;
  is_personal: boolean;
  created_at: string;
  updated_at: string;
}

export interface SetlistItem {
  id: string;
  setlist_id: string;
  position: number;
  item_type: SetlistItemType;

  // Song fields
  song_id?: string;
  song_title?: string;
  song_artist?: string;
  song_cover_url?: string;
  song_owner_id?: string;

  // Section fields
  section_name?: string;

  // Exercise fields
  exercise_id?: string;          // null pour un exo express
  exercise_name?: string;        // snapshot, toujours renseigne pour un exercice
  exercise_category?: ExerciseCategory;

  // Common fields
  notes?: string;
  transition_seconds: number;
  duration_seconds?: number;

  // Tabs & sections fields
  tabs_url?: string;
  bpm?: number;
  played_sections?: PlayedSection[];

  /** La fiche du repertoire du groupe (setlist de groupe), reliee par la base. */
  band_song_id?: string | null;

  created_at: string;
  updated_at: string;
}

export interface SetlistItemWithSongOwner extends SetlistItem {
  song_owner?: Profile;
  /** Les valeurs par defaut de la fiche : la ligne les surcharge. */
  band_song?: BandSongDefaults | null;
}

// === Repertoire du groupe ===
export type MusicalMode = "major" | "minor";

export interface BandSong {
  id: string;
  band_id: string;
  song_key: string;
  title: string;
  artist?: string | null;
  cover_url?: string | null;
  deezer_id?: string | null;
  /** 0 = do ... 11 = si. */
  key_note?: number | null;
  key_mode?: MusicalMode | null;
  bpm?: number | null;
  tuning?: string | null;
  capo?: number | null;
  /** Meme forme que les sections d'une ligne de setlist. */
  structure: PlayedSection[];
  notes?: string | null;
  tabs_url?: string | null;
  reference_url?: string | null;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

/** Ce qu'une ligne de setlist reprend de sa fiche quand elle ne dit rien. */
export type BandSongDefaults = Pick<
  BandSong,
  "id" | "key_note" | "key_mode" | "bpm" | "tuning" | "capo" | "structure" | "tabs_url"
> & {
  /** Ma note de poste, chargee pour la jam. */
  my_note?: string | null;
};

export type BandSongListItem = Pick<
  BandSong,
  "id" | "title" | "artist" | "cover_url" | "deezer_id" | "key_note" | "key_mode" | "bpm" | "updated_at"
>;

export interface BandSongMember {
  user_id: string;
  profile: Pick<Profile, "id" | "username" | "display_name" | "avatar_url"> | null;
  instrument?: Instrument | null;
  instrument_label?: string | null;
  note: string | null;
  note_updated_at: string | null;
  in_library: boolean;
  status: SongStatus | null;
  progress_percent: number | null;
}

export interface BandSongDetails {
  song: BandSong;
  updatedBy: Pick<Profile, "id" | "username" | "display_name"> | null;
  members: BandSongMember[];
  lastVerdict: { verdict: RehearsalVerdict; date: string } | null;
  setlists: { id: string; name: string }[];
}

/** `null` efface la valeur ; une cle absente n'y touche pas. */
export interface BandSongInput {
  title?: string;
  artist?: string | null;
  key_note?: number | null;
  key_mode?: MusicalMode | null;
  bpm?: number | null;
  tuning?: string | null;
  capo?: number | null;
  structure?: PlayedSection[];
  notes?: string | null;
  tabs_url?: string | null;
  reference_url?: string | null;
}

// === Paroles et accords ===
/** Ma feuille sur un morceau de ma biblio, ou celle du groupe sur une fiche. */
export type ChartTarget = { songId: string } | { bandSongId: string };

export interface Chart {
  /** Vide : pas encore de feuille. Format : src/lib/chart.ts. */
  content: string;
  updatedAt: string | null;
  /** Feuille de groupe : qui l'a modifiee en dernier. */
  updatedBy: string | null;
  /** Ma transposition de lecture, en demi-tons. */
  transpose: number;
}

// === Demos et enregistrements du groupe (F6) ===
export type BandRecordingKind = "demo" | "rehearsal" | "concert" | "other";

type RecordingAuthor = Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;

export interface BandRecording {
  id: string;
  band_id: string;
  user_id: string | null;
  title: string;
  kind: BandRecordingKind;
  note: string | null;
  band_song_id: string | null;
  rehearsal_id: string | null;
  media_path: string;
  media_type: "audio" | "video";
  mime_type: string | null;
  duration_seconds: number | null;
  file_size_bytes: number | null;
  created_at: string;
  updated_at: string;
}

export interface BandRecordingListItem extends BandRecording {
  author: RecordingAuthor | null;
  band_song: { id: string; title: string; artist: string | null } | null;
  rehearsal: { id: string; title: string | null; date: string } | null;
  comment_count: number;
}

export interface BandRecordingComment {
  id: string;
  recording_id: string;
  user_id: string | null;
  parent_id: string | null;
  start_seconds: number | null;
  end_seconds: number | null;
  content: string;
  created_at: string;
  updated_at: string;
  author: RecordingAuthor | null;
}

export interface BandRecordingDetails {
  recording: BandRecordingListItem;
  /** Lien signe pour la lecture, et un autre qui force le telechargement. */
  mediaUrl: string | null;
  downloadUrl: string | null;
  comments: BandRecordingComment[];
  /** Titulaire ou admin : peut supprimer ce que les autres ont poste. */
  canModerate: boolean;
}

/** Un enregistrement garde sur l'appareil (lib/offline/recordings). */
export interface SavedRecording {
  id: string;
  userId: string;
  bandName: string;
  bandSongId: string;
  songTitle: string;
  title: string;
  mediaType: "audio" | "video";
  bytes: number;
  durationSeconds: number | null;
  /** Efface apres cette date, sauf si `kept`. */
  until: number;
  kept: boolean;
}

export interface PreparationRecording {
  id: string;
  title: string;
  kind: BandRecordingKind;
  mediaType: "audio" | "video";
  mimeType: string;
  /** 0 : taille inconnue. */
  bytes: number;
  durationSeconds: number | null;
  bandSongId: string;
  songTitle: string;
}

/** Une repete ou un concert a preparer (lib/actions/prepare). */
export interface Preparation {
  /** La cle de l'evenement dans l'agenda. */
  eventKey: string;
  title: string;
  startsAt: string | null;
  concertDate: string | null;
  /** Fin de l'evenement en ms, jamais dans le passe. */
  eventEnd: number;
  setlistId: string;
  setlistName: string;
  songCount: number;
  bandId: string;
  bandName: string;
  /** Faux : groupe en lecture seule, rien a preparer. */
  active: boolean;
  recordings: PreparationRecording[];
}

export interface BandRecordingInput {
  title: string;
  kind: BandRecordingKind;
  note?: string | null;
  band_song_id?: string | null;
  rehearsal_id?: string | null;
}

export interface SetlistWithDetails extends Setlist {
  band?: Band;
  items: SetlistItemWithSongOwner[];
  total_duration_seconds: number;
  song_count: number;
}

export interface CreateSetlistInput {
  name: string;
  description?: string;
  concert_date?: string;
  concert_time?: string | null;
  venue?: string;
  city?: string | null;
  ticket_url?: string | null;
  band_id?: string;
  is_personal?: boolean;
}

/** `null` efface la valeur ; une cle absente n'y touche pas. */
export interface UpdateSetlistInput {
  name?: string;
  description?: string | null;
  concert_date?: string | null;
  concert_time?: string | null;
  venue?: string | null;
  city?: string | null;
  ticket_url?: string | null;
}

// === Concerts et page publique du groupe (F7) ===
export interface BandConcert {
  id: string;
  name: string;
  concert_date: string;
  concert_time: string | null;
  venue: string | null;
  city: string | null;
  ticket_url: string | null;
}

export interface PublicBandMember {
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  is_private: boolean;
  instrument: Instrument | null;
  instrument_label: string | null;
  role: BandMemberRole;
}

export interface PublicBandConcert {
  name: string;
  date: string;
  time: string | null;
  venue: string | null;
  city: string | null;
  ticket_url?: string | null;
  songs?: { title: string; artist: string | null }[];
}

export interface PublicBand {
  name: string;
  description: string | null;
  cover_url: string | null;
  slug: string;
  updated_at: string;
  members: PublicBandMember[];
  upcoming: PublicBandConcert[];
  past: PublicBandConcert[];
}

export interface CreateSetlistItemInput {
  setlist_id: string;
  /** Absente : en fin de setlist. */
  position?: number;
  item_type: SetlistItemType;

  // For songs
  song_id?: string;
  song_title?: string;
  song_artist?: string;
  song_cover_url?: string;
  song_owner_id?: string;
  /** Un morceau choisi dans le repertoire du groupe (verifie par la base). */
  band_song_id?: string;

  // For sections
  section_name?: string;

  // For exercises
  exercise_id?: string;
  exercise_name?: string;
  exercise_category?: ExerciseCategory;

  notes?: string;
  transition_seconds?: number;
  duration_seconds?: number;
  tabs_url?: string;
  bpm?: number;
  played_sections?: PlayedSection[];
}

/** `null` efface la valeur ; une cle absente n'y touche pas. */
export interface UpdateSetlistItemInput {
  position?: number;
  notes?: string | null;
  transition_seconds?: number;
  duration_seconds?: number | null;
  section_name?: string;
  exercise_name?: string;
  exercise_category?: ExerciseCategory;
  tabs_url?: string | null;
  bpm?: number | null;
  played_sections?: PlayedSection[];
}

// Predefined section types for setlists. Le nom affiche (et ecrit dans la
// setlist) vient de setlists.presets.<key>, dans la langue de qui l'ajoute.
export const SECTION_PRESETS = [
  { key: 'intro', icon: 'play', color: 'bg-chart-2/20 text-chart-2' },
  { key: 'pause', icon: 'pause', color: 'bg-muted text-muted-foreground' },
  { key: 'encore', icon: 'repeat', color: 'bg-chart-4/20 text-chart-4' },
  { key: 'outro', icon: 'stop', color: 'bg-chart-1/20 text-chart-1' },
  { key: 'medley', icon: 'layers', color: 'bg-chart-3/20 text-chart-3' },
  { key: 'acoustic', icon: 'guitar', color: 'bg-primary/15 text-primary' },
] as const;

export type SectionPresetKey = typeof SECTION_PRESETS[number]['key'];

// =============================================
// Types pour les Routines (sessions de travail reutilisables)
// =============================================
export interface Routine {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface RoutineItem {
  id: string;
  routine_id: string;
  position: number;
  item_type: 'song' | 'exercise';

  // Morceau
  song_id?: string;
  song_title?: string;
  song_artist?: string;
  song_cover_url?: string;

  // Exercice
  exercise_id?: string;
  exercise_name?: string;
  exercise_category?: ExerciseCategory;

  // Commun
  bpm?: number;
  duration_seconds?: number;

  created_at: string;
}

/** Un element prevu : la copie gardee dans la session planifiee. */
export type PlannedItem = Pick<
  RoutineItem,
  "item_type" | "song_id" | "song_title" | "song_artist" | "song_cover_url" | "exercise_id" | "exercise_name" | "exercise_category" | "bpm"
>;

export type PlannedRemind = 0 | 15 | 60 | 1440 | null;

export interface PlannedSessionPerson {
  user_id: string;
  role: "owner" | "guest";
  rsvp: "invited" | "accepted" | "declined";
  state: "planned" | "done" | "skipped";
  remind_minutes: PlannedRemind;
  profile: Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;
}

export interface PlannedSession {
  id: string;
  user_id: string;
  series_id: string | null;
  starts_at: string;
  duration_minutes: number;
  time_zone: string;
  title: string;
  note: string | null;
  location: string | null;
  instrument: Instrument | null;
  routine_id: string | null;
  setlist_id: string | null;
  items: PlannedItem[];
  /** Ma ligne, et celle de l'autre s'il y en a un. */
  me: PlannedSessionPerson;
  other: PlannedSessionPerson | null;
}

export interface PlannedSessionInput {
  title: string;
  starts_at: string;
  duration_minutes: number;
  time_zone: string;
  note?: string;
  location?: string;
  instrument?: Instrument | null;
  routine_id?: string | null;
  setlist_id?: string | null;
  items: PlannedItem[];
  guest_id?: string | null;
  remind_minutes: PlannedRemind;
  /** Recurrence (Pro et Band) : jours (0 = dimanche) jusqu'a une date incluse. */
  weekdays?: number[];
  until?: string;
}

export interface RoutineWithItems extends Routine {
  items: RoutineItem[];
  song_count: number;
  exercise_count: number;
}

// =============================================
// Types pour les Challenges
// =============================================
export type ChallengeType = 'practice_time' | 'streak' | 'song_mastery';
export type ChallengeStatus = 'pending' | 'active' | 'completed' | 'cancelled' | 'declined';

export interface Challenge {
  id: string;
  creator_id: string;
  challenger_id: string;
  challenge_type: ChallengeType;
  status: ChallengeStatus;
  duration_days: number;
  starts_at: string | null;
  ends_at: string | null;
  song_id: string | null;
  song_title: string | null;
  song_artist: string | null;
  song_cover_url: string | null;
  winner_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChallengeProgress {
  id: string;
  challenge_id: string;
  user_id: string;
  practice_minutes: number;
  streak_days: number;
  streak_last_date: string | null;
  song_mastered_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChallengeWithDetails extends Challenge {
  creator: Profile;
  challenger: Profile;
  creator_progress: ChallengeProgress | null;
  challenger_progress: ChallengeProgress | null;
  song?: Song | null;
}

export interface CreateChallengeInput {
  challenger_id: string;
  challenge_type: ChallengeType;
  duration_days: number;
  song_id?: string;
}

// Types pour les Leaderboards
export type LeaderboardPeriod = 'week' | 'month';

export interface LeaderboardEntry {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  total_minutes: number;
  sessions_count: number;
  rank: number;
}

// =============================================
// Types pour le Mode Practice et Métronome
// =============================================

// Catégories d'exercices
export type ExerciseCategory =
  | 'scales'        // Gammes
  | 'arpeggios'     // Arpèges
  | 'picking'       // Picking/Strumming
  | 'chord_changes' // Changements d'accords
  | 'fingerstyle'   // Fingerpicking
  | 'technique'     // Technique générale
  | 'rhythm'        // Exercices rythmiques
  | 'rudiments'     // Batterie : rudiments
  | 'grooves'       // Batterie, basse : grooves
  | 'fills'         // Batterie : breaks
  | 'independence'  // Batterie, clavier : independance des membres / mains
  | 'slap'          // Basse : slap
  | 'walking_bass'  // Basse : walking bass
  | 'voicings'      // Clavier : renversements, voicings
  | 'reading';      // Lecture

export type ExerciseDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export interface Exercise {
  id: string;
  name: string;
  description?: string;
  category: ExerciseCategory;
  difficulty: ExerciseDifficulty;
  starting_bpm: number;
  target_bpm: number;
  bpm_increment: number;
  time_signature: string;
  instructions: string[];
  tips: string[];
  video_url?: string;
  duration_minutes: number;
  is_system: boolean;
  /** Exercices systeme utilises par les parcours guides : cle stable (src/lib/paths/catalog.ts). */
  system_key?: string | null;
  shared_with_friends: boolean;
  /** Les instruments concernes ; vide : tous. */
  instruments: Instrument[];
  /** Exercices systeme : le texte dans les autres langues (cf. localizeExercise). */
  translations?: Partial<Record<"en", ExerciseTranslation>>;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface ExerciseTranslation {
  name: string;
  description?: string;
  instructions?: string[];
  tips?: string[];
}

export interface UserExercise {
  id: string;
  user_id: string;
  exercise_id: string;
  current_bpm: number;
  best_bpm: number;
  total_practice_minutes: number;
  sessions_count: number;
  last_practiced_at?: string;
  created_at: string;
  updated_at: string;
}

export interface UserExerciseWithExercise extends UserExercise {
  exercise: Exercise;
}

export interface ExerciseWithProgress extends Exercise {
  user_progress?: UserExercise;
  creator_name?: string;
  is_from_friend?: boolean;
}

export interface CreateUserExerciseProgressInput {
  exercise_id: string;
  current_bpm: number;
  duration_minutes: number;
  bpm_achieved?: number;
}

export interface CreateExerciseInput {
  name: string;
  description?: string;
  category: ExerciseCategory;
  difficulty: ExerciseDifficulty;
  starting_bpm: number;
  target_bpm: number;
  bpm_increment: number;
  time_signature: string;
  instructions: string[];
  tips: string[];
  duration_minutes: number;
  shared_with_friends?: boolean;
  instruments?: Instrument[];
}

// Types pour le Métronome
export interface TimeSignature {
  beats: number;      // Numérateur (ex: 4)
  noteValue: number;  // Dénominateur (ex: 4)
}

export type Subdivision = 'none' | 'eighth' | 'triplet' | 'sixteenth';

export interface MetronomeConfig {
  bpm: number;
  timeSignature: TimeSignature;
  subdivision: Subdivision;
  accentPattern: number[];  // Ex: [1, 0, 0, 0] accent sur beat 1
  volume: number;           // 0-1
  silentMode: boolean;
  silentBeats: number[];    // Index des beats silencieux
}

// Signatures temporelles disponibles
export const TIME_SIGNATURES: TimeSignature[] = [
  { beats: 4, noteValue: 4 },   // 4/4 - Standard
  { beats: 3, noteValue: 4 },   // 3/4 - Valse
  { beats: 6, noteValue: 8 },   // 6/8 - Compound duple
  { beats: 2, noteValue: 4 },   // 2/4 - March
  { beats: 5, noteValue: 4 },   // 5/4 - Odd meter
  { beats: 7, noteValue: 8 },   // 7/8 - Balkans
  { beats: 12, noteValue: 8 },  // 12/8 - Blues shuffle
];

// =============================================
// Types pour les Jam Sessions
// =============================================
export type JamSessionStatus = 'waiting' | 'active' | 'paused' | 'ended';

export interface JamSession {
  id: string;
  band_id: string | null;
  host_id: string;
  setlist_id: string | null;
  status: JamSessionStatus;

  // Metronome state
  bpm: number;
  time_signature_beats: number;
  time_signature_value: number;
  is_metronome_playing: boolean;

  // Current song
  current_song_index: number | null;
  current_song_id: string | null;
  current_song_title: string | null;
  current_song_artist: string | null;

  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface JamSessionWithDetails extends JamSession {
  band?: BandWithMembers | null;
  host: Profile;
  setlist?: SetlistWithDetails | null;
  participants: JamSessionParticipantWithProfile[];
}

export interface JamSessionParticipant {
  id: string;
  session_id: string;
  user_id: string;
  joined_at: string;
  left_at: string | null;
  is_active: boolean;
}

export interface JamSessionParticipantWithProfile extends JamSessionParticipant {
  profile: Profile;
}

export interface JamSessionMessage {
  id: string;
  session_id: string;
  user_id: string;
  content: string;
  created_at: string;
}

export interface JamSessionMessageWithProfile extends JamSessionMessage {
  profile: Profile;
}

// Realtime Presence state for Jam Session
export interface JamPresenceState {
  user_id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  online_at: string;
}

// Realtime Broadcast Events
export interface JamMetronomeSyncEvent {
  type: 'metronome_sync';
  bpm: number;
  time_signature_beats: number;
  time_signature_value: number;
  is_playing: boolean;
  start_time?: number;
}

export interface JamSongChangeEvent {
  type: 'song_change';
  song_index: number | null;
  song_id: string | null;
  song_title: string | null;
  song_artist: string | null;
}

export interface CreateJamSessionInput {
  band_id: string;
  setlist_id?: string;
}

// =============================================
// Types pour les Playlists
// =============================================

export interface Playlist {
  id: string;
  user_id: string;
  name: string;
  description?: string;
  cover_url?: string;
  created_at: string;
  updated_at: string;
}

export interface PlaylistSong {
  id: string;
  playlist_id: string;
  song_id: string;
  position: number;
  added_at: string;
}

export interface PlaylistWithSongs extends Playlist {
  songs: Song[];
  song_count: number;
}

export interface CreatePlaylistInput {
  name: string;
  description?: string;
  cover_url?: string;
}

export interface UpdatePlaylistInput {
  name?: string;
  description?: string;
  cover_url?: string;
}

// =============================================
// Types pour la recherche de tablatures
// =============================================

export type TabSourceType = 'songsterr';

export interface TabSource {
  source: TabSourceType;
  title: string;
  artist: string;
  url: string;
  type?: string;
  rating?: number;
  songsterrId?: number;
}

// Structure de tab analysée depuis Songsterr
export interface SongsterrTabStructure {
  bpm: number;
  totalMeasures: number;
  timeSignatureBeats: number;
  timeSignatureValue: number;
  sections: PlayedSection[];
}

// =============================================
// Types pour l'accordeur
// =============================================

export interface TuningPreset {
  name: string;
  notes: string[];
  frequencies: number[];
}

export interface PitchDetectionResult {
  frequency: number;
  note: string;
  octave: number;
  cents: number;
}

// =============================================
// Types pour les Album Reviews
// =============================================

export interface AlbumReview {
  id: string;
  user_id: string;
  album_name: string;
  artist_name: string;
  cover_url?: string;
  deezer_id?: string;
  release_date?: string;
  total_tracks?: number;
  rating: number; // 0–10 integer stored in DB (stars × 2); display as rating / 2 stars
  review?: string;
  /** Les morceaux preferes, choisis apres l'ecoute, dans l'ordre de l'album. */
  favorite_tracks: FavoriteTrack[];
  created_at: string;
  updated_at: string;
}

export interface FavoriteTrack {
  name: string;
  deezer_id?: string;
}

export interface AlbumReviewWithProfile extends AlbumReview {
  user: Profile;
}

export interface CreateAlbumReviewInput {
  album_name: string;
  artist_name: string;
  cover_url?: string;
  deezer_id?: string;
  release_date?: string;
  total_tracks?: number;
  rating: number;
  review?: string;
  favorite_tracks?: FavoriteTrack[];
}

export interface UpdateAlbumReviewInput {
  rating?: number;
  review?: string;
  favorite_tracks?: FavoriteTrack[];
}

// =============================================
// Types pour la Wishlist Albums
// =============================================

export interface AlbumWishlistItem {
  id: string;
  user_id: string;
  album_name: string;
  artist_name: string;
  cover_url?: string;
  deezer_id?: string;
  release_date?: string;
  total_tracks?: number;
  created_at: string;
}

export interface CreateAlbumWishlistInput {
  album_name: string;
  artist_name: string;
  cover_url?: string;
  deezer_id?: string;
  release_date?: string;
  total_tracks?: number;
}

// =============================================
// Types pour les Repetitions (Rehearsals)
// =============================================
export type RehearsalStatus = 'scheduled' | 'cancelled' | 'completed';
export type RehearsalRsvpStatus = 'invited' | 'accepted' | 'declined' | 'maybe';
export type RecurrenceType = 'none' | 'weekly' | 'biweekly' | 'monthly';

export interface Rehearsal {
  id: string;
  band_id: string;
  setlist_id: string | null;
  created_by: string;
  title: string;
  description?: string;
  location?: string;
  location_url?: string;
  date: string;
  end_date?: string;
  /** Le fuseau de qui l'a creee : l'heure des push et de la serie. */
  time_zone?: string;
  status: RehearsalStatus;
  recurrence: RecurrenceType;
  recurrence_day_of_week?: number;
  recurrence_end_date?: string;
  parent_rehearsal_id?: string;
  notes?: string;
  /** La duree reelle, notee dans le compte rendu. */
  duration_minutes?: number | null;
  /** Rempli quand la repete a ete racontee. */
  logged_at?: string | null;
  logged_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RehearsalParticipant {
  id: string;
  rehearsal_id: string;
  user_id: string;
  status: RehearsalRsvpStatus;
  responded_at?: string;
}

export interface RehearsalParticipantWithProfile extends RehearsalParticipant {
  profile: Profile;
}

export interface RehearsalWithDetails extends Rehearsal {
  /** `members` : les postes du groupe, charges par la fiche d'une repete. */
  band: Band & { members?: Pick<BandMember, "user_id" | "instrument" | "instrument_label">[] };
  setlist?: Setlist | null;
  participants: RehearsalParticipantWithProfile[];
  creator: Profile;
  message_count?: number;
}

export interface CreateRehearsalInput {
  band_id: string;
  setlist_id?: string;
  title: string;
  description?: string;
  location?: string;
  location_url?: string;
  date: string;
  end_date?: string;
  time_zone?: string;
  participant_ids: string[];
  recurrence: RecurrenceType;
  recurrence_end_date?: string;
}

export interface UpdateRehearsalInput {
  title: string;
  description?: string;
  location?: string;
  location_url?: string;
  date: string;
  end_date?: string;
  setlist_id?: string | null;
}

export type RehearsalVerdict = 'rework' | 'solid' | 'ready';
export type RehearsalAttendeeStatus = 'pending' | 'confirmed' | 'declined';

type RehearsalPerson = Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;

/** Qui etait a la repete. `pending` : tague, n'a pas encore repondu. */
export interface RehearsalAttendee {
  rehearsal_id: string;
  user_id: string;
  instrument: Instrument | null;
  instrument_label: string | null;
  status: RehearsalAttendeeStatus;
  tagged_by: string | null;
  responded_at: string | null;
  created_at: string;
  profile: RehearsalPerson;
}

export interface RehearsalSong {
  id: string;
  rehearsal_id: string;
  position: number;
  song_key: string;
  setlist_item_id: string | null;
  song_title: string;
  song_artist: string | null;
  song_cover_url: string | null;
  deezer_id: string | null;
  verdict: RehearsalVerdict | null;
}

/** Sondage de dates : la reponse d'un musicien a un creneau. */
export type RehearsalPollAnswer = "yes" | "maybe" | "no";

export interface RehearsalPollOption {
  id: string;
  starts_at: string;
  ends_at: string | null;
  position: number;
  votes: { user_id: string; answer: RehearsalPollAnswer }[];
}

export interface RehearsalPoll {
  id: string;
  band_id: string;
  created_by: string | null;
  title: string;
  location: string | null;
  setlist_id: string | null;
  status: "open" | "closed";
  created_at: string;
  options: RehearsalPollOption[];
}

export interface CreateRehearsalPollInput {
  band_id: string;
  title: string;
  location?: string;
  setlist_id?: string;
  options: { starts_at: string; ends_at: string | null }[];
}

/** Un point a bosser. Sans `assignee_id`, c'est pour tout le groupe. */
export interface RehearsalTask {
  id: string;
  band_id: string;
  rehearsal_id: string;
  assignee_id: string | null;
  content: string;
  created_by: string | null;
  done_at: string | null;
  done_by: string | null;
  created_at: string;
  assignee?: RehearsalPerson | null;
}

export interface RehearsalLogDetails {
  attendees: RehearsalAttendee[];
  songs: RehearsalSong[];
  tasks: RehearsalTask[];
}

export interface ConfirmRehearsalInput {
  instrument: Instrument;
  duration_minutes: number;
  mood?: SessionMood | null;
  /** Montrer la repete a ses amis (sans les notes ni les verdicts). */
  share: boolean;
}

export interface SaveRehearsalLogInput {
  /** Absent : une repete qui n'avait pas ete planifiee. */
  rehearsal_id?: string | null;
  /** `updated_at` lu a l'ouverture du formulaire : refuse si la repete a change depuis. */
  expected_updated_at?: string | null;
  band_id: string;
  /** Vide : « Répète du 5 novembre ». */
  title?: string;
  date: string;
  duration_minutes: number;
  location?: string;
  setlist_id?: string | null;
  notes?: string;
  attendee_ids: string[];
  songs: {
    setlist_item_id?: string | null;
    title: string;
    artist?: string | null;
    cover_url?: string | null;
    deezer_id?: string | null;
    verdict?: RehearsalVerdict | null;
  }[];
  tasks: { id?: string; content: string; assignee_id?: string | null }[];
  /** Ajouter ce temps a son propre carnet en meme temps. */
  carnet?: Omit<ConfirmRehearsalInput, "duration_minutes"> | null;
}

export interface PendingRehearsalConfirmation {
  rehearsal_id: string;
}

export interface BandRehearsalJournal {
  stats: {
    count: number;
    minutes: number;
    topSongs: { title: string; artist: string | null; count: number }[];
  };
  logs: {
    id: string;
    title: string;
    date: string;
    duration_minutes: number | null;
    location: string | null;
    song_count: number;
    attendee_count: number;
  }[];
  /** Passees, jamais racontees. */
  unlogged: { id: string; title: string; date: string }[];
  openTasks: RehearsalTask[];
}

export interface SetlistReadinessRow {
  item_id: string;
  title: string;
  artist: string | null;
  verdict: RehearsalVerdict | null;
  date: string | null;
}

export interface SetlistReadiness {
  rows: SetlistReadinessRow[];
  total: number;
  ready: number;
  solid: number;
  rework: number;
  unplayed: number;
}

export interface SetlistMemberCell {
  in_library: boolean;
  status: SongStatus | null;
  progress_percent: number | null;
}

/** « Prets pour la repete » : les morceaux en lignes, les musiciens en colonnes. */
export interface SetlistMemberReadiness {
  setlist_id: string;
  current_user_id: string;
  members: {
    user_id: string;
    name: string;
    instrument: Instrument | null;
    instrument_label: string | null;
  }[];
  rows: {
    item_id: string;
    title: string;
    artist: string | null;
    cells: Record<string, SetlistMemberCell>;
  }[];
  total: number;
  /** Morceaux maitrises par tout le groupe. */
  ready: number;
}

export const RSVP_COLORS: Record<RehearsalRsvpStatus, string> = {
  invited: 'bg-muted text-muted-foreground',
  accepted: 'bg-success/15 text-success',
  declined: 'bg-destructive/15 text-destructive',
  maybe: 'bg-primary/15 text-primary',
};

// =============================================
// Types pour la Messagerie de Groupe (Band Chat)
// =============================================
export interface BandMessage {
  id: string;
  band_id: string;
  rehearsal_id: string | null;
  user_id: string;
  content: string;
  created_at: string;
}

export interface BandMessageWithProfile extends BandMessage {
  profile: Profile;
}

// =============================================
// Types pour les Fiches Techniques (Tech Riders)
// =============================================
export interface TechRiderMusician {
  id: string;
  name: string;
  instrument: string;
  needs: string;
  monitor: boolean;
  monitor_notes?: string;
  position_x: number;
  position_y: number;
}

export interface TechRiderChannel {
  id: string;
  number: number;
  source: string;
  musician: string;
  mic_type: string;
  stand_type: string;
  phantom: boolean;
  notes?: string;
}

export interface TechRiderStageElement {
  id: string;
  type: 'monitor' | 'amp' | 'drums' | 'keyboard' | 'di_box' | 'mic_stand' | 'custom';
  label: string;
  x: number;
  y: number;
}

export interface TechRider {
  id: string;
  band_id: string;
  sound_engineer_name?: string;
  sound_engineer_phone?: string;
  musicians: TechRiderMusician[];
  channels: TechRiderChannel[];
  stage_elements: TechRiderStageElement[];
  general_notes?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface SaveTechRiderInput {
  sound_engineer_name?: string;
  sound_engineer_phone?: string;
  musicians: TechRiderMusician[];
  channels: TechRiderChannel[];
  stage_elements: TechRiderStageElement[];
  general_notes?: string;
}

// =============================================
// Types pour le Matériel (Gear Library)
// =============================================
export type GearType =
  | 'guitar' | 'bass' | 'amp' | 'effect'
  | 'drums' | 'cymbals' | 'keyboard'
  | 'accessory' | 'recording' | 'other';
export type GearCondition = 'mint' | 'excellent' | 'good' | 'fair' | 'poor';
export type GearVisibility = 'private' | 'friends' | 'public';
export type GearPriority = 'low' | 'medium' | 'high';

/** Le detail prive d'un matos (`gear_item_private`), lisible par son seul proprietaire. */
export interface GearItemDetails {
  serial_number?: string;
  condition?: GearCondition;
  purchase_price?: number;
  purchase_date?: string;
  notes?: string;
}

/** Un matos tel que les autres le voient (`PUBLIC_GEAR_COLUMNS`). */
export interface PublicGearItem {
  id: string;
  user_id: string;
  type: GearType;
  brand: string;
  model: string;
  year?: number;
  color?: string;
  image_url?: string;
  is_active: boolean;
  visibility: GearVisibility;
  created_at: string;
  updated_at: string;
}

/** Mon matos : le public et le detail prive, a plat. */
export interface GearItem extends PublicGearItem, GearItemDetails {}

export interface CreateGearItemInput {
  type: GearType;
  brand: string;
  model: string;
  year?: number;
  color?: string;
  serial_number?: string;
  condition?: GearCondition;
  purchase_price?: number;
  purchase_date?: string;
  image_url?: string;
  notes?: string;
  is_active?: boolean;
  visibility?: GearVisibility;
}

export interface UpdateGearItemInput {
  type?: GearType;
  brand?: string;
  model?: string;
  year?: number;
  color?: string;
  // null efface le champ, absent le laisse tel quel
  serial_number?: string | null;
  condition?: GearCondition | null;
  purchase_price?: number | null;
  purchase_date?: string | null;
  image_url?: string;
  notes?: string | null;
  is_active?: boolean;
  visibility?: GearVisibility;
}

// Gear Setups (combinaisons de matériel)
export interface GearSetup {
  id: string;
  user_id: string;
  name: string;
  description?: string;
  cover_url?: string;
  created_at: string;
  updated_at: string;
}

export interface GearSetupItem {
  id: string;
  setup_id: string;
  gear_id: string;
  position: number;
  role?: string;
  created_at: string;
}

export interface GearSetupItemWithGear extends GearSetupItem {
  gear: GearItem;
}

export interface GearSetupWithItems extends GearSetup {
  items: GearSetupItemWithGear[];
}

export interface CreateGearSetupInput {
  name: string;
  description?: string;
  cover_url?: string;
}

export interface UpdateGearSetupInput {
  name?: string;
  description?: string;
  cover_url?: string;
}

// Gear Wishlist
export interface GearWishlistItem {
  id: string;
  user_id: string;
  type: GearType;
  brand: string;
  model: string;
  estimated_price?: number;
  image_url?: string;
  url?: string;
  notes?: string;
  priority: GearPriority;
  /** « Public » suit le profil (amis seulement sur un profil prive), « Amis » reste entre amis. */
  visibility: GearVisibility;
  created_at: string;
}

export interface CreateGearWishlistItemInput {
  type: GearType;
  brand: string;
  model: string;
  estimated_price?: number;
  image_url?: string;
  url?: string;
  notes?: string;
  priority?: GearPriority;
  visibility?: GearVisibility;
}

// Gear Favoris (profil, 4 max)
export interface FavoriteGear {
  id: string;
  user_id: string;
  gear_id: string;
  position: number;
  created_at: string;
  gear: PublicGearItem;
}

export interface SetFavoriteGearInput {
  gear_id: string;
  position: number; // 1-4
}

// Gear taggé sur une cover
export interface CoverGear {
  id: string;
  cover_id: string;
  gear_id: string;
  created_at: string;
  gear: GearItem;
}

export const GEAR_TYPE_ICONS: Record<GearType, string> = {
  guitar: 'guitar',
  bass: 'bass',
  amp: 'amp',
  effect: 'effect',
  drums: 'drums',
  cymbals: 'drums',
  keyboard: 'piano',
  accessory: 'tune',
  recording: 'mic',
  other: 'more_horiz',
};

export const GEAR_CONDITION_COLORS: Record<GearCondition, string> = {
  mint: 'bg-success/15 text-success',
  excellent: 'bg-chart-2/20 text-chart-2',
  good: 'bg-primary/15 text-primary',
  fair: 'bg-chart-1/20 text-chart-1',
  poor: 'bg-destructive/15 text-destructive',
};

export const GEAR_PRIORITY_COLORS: Record<GearPriority, string> = {
  low: 'bg-muted text-muted-foreground',
  medium: 'bg-primary/15 text-primary',
  high: 'bg-destructive/15 text-destructive',
};

// Marques courantes pour l'autocomplétion
export const GEAR_BRANDS: Record<GearType, string[]> = {
  guitar: ['Fender', 'Gibson', 'PRS', 'Ibanez', 'Epiphone', 'Squier', 'Taylor', 'Martin', 'Yamaha', 'Gretsch', 'ESP', 'Jackson', 'Schecter', 'Suhr', 'Music Man', 'Rickenbacker', 'Guild', 'Takamine', 'Godin', 'Charvel', 'EVH', 'Cort', 'Lag', 'Vigier', 'Eastman'],
  bass: ['Fender', 'Music Man', 'Ibanez', 'Yamaha', 'Rickenbacker', 'Warwick', 'Squier', 'Epiphone', 'Gibson', 'Spector', 'Sandberg', 'Dingwall', 'Lakland', 'G&L', 'Cort', 'Sterling'],
  amp: ['Marshall', 'Fender', 'Vox', 'Mesa/Boogie', 'Orange', 'Blackstar', 'Boss', 'Roland', 'Line 6', 'Peavey', 'Hughes & Kettner', 'Kemper', 'Neural DSP', 'Positive Grid', 'Two-Rock', 'Friedman', 'Laney'],
  effect: ['Boss', 'MXR', 'Electro-Harmonix', 'TC Electronic', 'Strymon', 'JHS', 'Walrus Audio', 'Way Huge', 'Dunlop', 'Eventide', 'Chase Bliss', 'EarthQuaker Devices', 'Keeley', 'Wampler', 'Fulltone', 'Line 6', 'Ibanez', 'ProCo', 'Zvex', 'Neural DSP'],
  drums: ['Pearl', 'Tama', 'DW', 'Ludwig', 'Gretsch', 'Yamaha', 'Sonor', 'Mapex', 'Ddrum', 'Roland', 'Alesis', 'Premier', 'Natal'],
  cymbals: ['Zildjian', 'Sabian', 'Meinl', 'Paiste', 'Istanbul Agop', 'Istanbul Mehmet', 'Dream', 'Bosphorus', 'UFIP'],
  keyboard: ['Yamaha', 'Roland', 'Korg', 'Nord', 'Kawai', 'Casio', 'Arturia', 'Native Instruments', 'Novation', 'Akai', 'Moog', 'Sequential', 'Studiologic'],
  accessory: ['Ernie Ball', "D'Addario", 'Elixir', 'Dunlop', 'Shubb', 'Kyser', 'Planet Waves', 'Levy\'s', 'Mono', 'SKB', 'Hercules', 'Peterson', 'TC Electronic', 'Snark'],
  recording: ['Focusrite', 'Universal Audio', 'PreSonus', 'Audient', 'MOTU', 'RME', 'Shure', 'Rode', 'Audio-Technica', 'Sennheiser', 'AKG', 'Neumann', 'Beyerdynamic', 'KRK', 'Yamaha', 'Adam Audio', 'JBL'],
  other: [],
};

// ---------------------------------------------------------------------------
// Recherche globale
//
// L'app comptait quatorze champs de recherche locaux et aucun point
// d'entree unique : chercher « Blackbird » supposait de savoir d'avance
// si c'etait un morceau, une cover ou un album. Une seule recherche, un
// seul format de resultat, quel que soit l'ecran d'ou on part.
// ---------------------------------------------------------------------------

export type SearchResultKind =
  | "song"
  | "album"
  | "cover"
  | "gear"
  | "friend"
  | "exercise";

export interface SearchResult {
  kind: SearchResultKind;
  id: string;
  title: string;
  subtitle?: string;
  /** Pochette, photo de matos ou avatar. */
  imageUrl?: string;
  /** Repli quand il n'y a pas d'image — nom Material Symbols. */
  icon: string;
  /** Lien profond : il ouvre la fiche, pas seulement l'ecran. */
  href: string;
}

export interface SearchResultGroup {
  kind: SearchResultKind;
  label: string;
  results: SearchResult[];
}

// ---------------------------------------------------------------------------
// Plan de travail hebdomadaire
//
// L'app sait tres bien dire ce qui a ete joue. Elle ne disait rien de la
// semaine qui vient. Trois objectifs, derives du statut des morceaux, de la
// serie en cours et des sections faibles — et cochables.
// ---------------------------------------------------------------------------

export type WeeklyGoalKind =
  | "tempo"
  | "mastery"
  | "minutes"
  | "days"
  | "section"
  | "cover"
  | "song_start";

export interface WeeklyGoal {
  id: string;
  user_id: string;
  /** Le lundi de la semaine, en YYYY-MM-DD. */
  week_start: string;
  kind: WeeklyGoalKind;
  title: string;
  detail: string | null;
  song_id: string | null;
  target_value: number | null;
  baseline_value: number;
  unit: string | null;
  position: number;
  completed_at: string | null;
  created_at: string;
}

/**
 * Un objectif et sa mesure.
 *
 * `current` est recalcule a chaque lecture depuis le journal : cocher est
 * un geste, pas la seule source de verite. Un objectif atteint par la
 * mesure s'affiche atteint meme si personne n'a coche.
 */
export interface WeeklyGoalWithProgress extends WeeklyGoal {
  song: Song | null;
  current: number;
  /** 0 a 100, borne. */
  percent: number;
  /** Mesure atteinte, coche manuelle, ou les deux. */
  done: boolean;
  checked: boolean;
}

export interface WeeklyPlan {
  weekStart: string;
  /** Le dimanche soir, pour l'echeance affichee. */
  weekEnd: string;
  goals: WeeklyGoalWithProgress[];
  /** Objectifs atteints sur le total. */
  completedCount: number;
}

// ---------------------------------------------------------------------------
// Progression au tempo
// ---------------------------------------------------------------------------

/**
 * Ou en est un morceau, mesure en BPM et non en pourcentage saisi a la main.
 *
 * `floor` est le depart du travail lent, `achieved` le meilleur tempo tenu
 * en session, `target` la cible. Le pourcentage n'est qu'une lecture de ces
 * trois valeurs — il n'est jamais saisi.
 */
export interface SongTempoProgress {
  target: number;
  achieved: number;
  floor: number;
  percent: number;
  atTempo: boolean;
  /** D'ou vient la cible : reglee a la main, lue dans la tab, ou Spotify. */
  source: "manual" | "tab" | "spotify";
}

/** Un point de la courbe BPM/temps d'un morceau. */
export interface SongBpmPoint {
  date: string;
  bpm: number;
}

// ---------------------------------------------------------------------------
// Feed de covers
// ---------------------------------------------------------------------------

export interface CoverFeedItem extends CoverWithSong {
  author: Pick<Profile, "id" | "username" | "display_name" | "avatar_url" | "plan">;
  /** L'activite portant reactions et commentaires, quand elle existe. */
  activityId: string | null;
  reactions: ReactionSummary[];
  currentUserReactions: string[];
  commentCount: number;
  /** La cover a laquelle celle-ci repond. */
  replyTo: {
    id: string;
    authorName: string;
    songTitle: string;
    thumbnailUrl?: string;
  } | null;
  replyCount: number;
  isOwn: boolean;
}

// ---------------------------------------------------------------------------
// Hors ligne
// ---------------------------------------------------------------------------

/**
 * Ce qui doit rester lisible au sous-sol : la bibliotheque et le journal.
 * Rien d'autre — un instantane doit tenir dans IndexedDB et se rafraichir
 * en une requete.
 */
export interface OfflineSnapshot {
  generatedAt: string;
  userId: string;
  songs: Song[];
  sessions: OfflineSession[];
  stats: PracticeStats;
  // Absents des copies faites avant janvier 2027.
  /** Mes feuilles de paroles et d'accords, par morceau. */
  charts?: Record<string, OfflineChart>;
  agenda?: AgendaEvent[];
  setlists?: OfflineSetlist[];
  /** Mes groupes et leur repertoire. */
  bands?: OfflineBand[];
  // De quoi jouer sans reseau : tout ou rien, cf. `canPlayOffline`.
  plan?: UserPlan;
  instruments?: ProfileInstrument[];
  exercises?: ExerciseWithProgress[];
  routines?: RoutineWithItems[];
  paths?: OfflinePath[];
  // De quoi modifier sans reseau (lib/offline/changes).
  /** Ce qu'il reste a bosser : pour moi, ou pour tout le groupe. */
  tasks?: OfflineTask[];
  /** Ma reponse aux repetes a venir, par repete. */
  rsvp?: Record<string, RehearsalRsvpStatus>;
  albums?: OfflineAlbum[];
}

export interface OfflineTask {
  id: string;
  content: string;
  bandName: string;
  /** Pour moi ; sinon pour tout le groupe. */
  mine: boolean;
  done: boolean;
}

/** Un album note (`reviewId`), ou a ecouter. */
export interface OfflineAlbum {
  id: string;
  reviewId: string | null;
  album_name: string;
  artist_name: string;
  cover_url?: string | null;
  deezer_id?: string | null;
  release_date?: string | null;
  total_tracks?: number | null;
  /** 0 a 10 (etoiles x 2) ; null : pas encore note. */
  rating: number | null;
  review: string | null;
}

export interface OfflinePathItem {
  exerciseId: string;
  name: string;
  category: ExerciseCategory;
  bpm: number;
  minutes: number;
}

export interface OfflinePath {
  id: string;
  total: number;
  /** Seances faites et seance du jour, au moment de la copie. */
  done: number;
  todayDone: boolean;
  exerciseIds: string[];
  /** Les prochaines seances : une copie doit tenir plusieurs jours. */
  sessions: { day: number; items: OfflinePathItem[] }[];
}

export type OfflineSession = PracticeSession & { song: Pick<Song, "id" | "title" | "artist"> | null };

export interface OfflineChart {
  content: string;
  transpose: number;
}

export type OfflineSetlistItem = Pick<SetlistItem, "id" | "position" | "item_type"> & {
  song_id: string | null;
  song_title: string | null;
  song_artist: string | null;
  section_name: string | null;
  exercise_name: string | null;
  notes: string | null;
  bpm: number | null;
  band_song_id: string | null;
};

export interface OfflineSetlist {
  id: string;
  name: string;
  bandName: string | null;
  concert_date: string | null;
  items: OfflineSetlistItem[];
}

export interface OfflineBandSong {
  id: string;
  title: string;
  artist: string | null;
  cover_url: string | null;
  key_note: number | null;
  key_mode: MusicalMode | null;
  bpm: number | null;
  tuning: string | null;
  capo: number | null;
  structure: PlayedSection[];
  notes: string | null;
  /** Ma note, sur mon poste. */
  myNote: string | null;
  chart: OfflineChart | null;
}

export interface OfflineBand {
  id: string;
  name: string;
  songs: OfflineBandSong[];
}

/** Une session enregistree sans reseau, en attente d'envoi. */
export interface QueuedPracticeSession {
  /** Identifiant local : il ne vient pas de la base. */
  localId: string;
  /** Le compte qui a joue. Absent des sessions gardees avant decembre 2026. */
  userId?: string;
  queuedAt: string;
  input: CreatePracticeSessionInput;
  /** Nombre d'envois rates — au-dela, on cesse de reessayer en boucle. */
  attempts: number;
  lastError?: string;
}
