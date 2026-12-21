import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { YearRecapBanner } from "@/components/year-recap/year-recap-banner";
import { useIntlLocale } from "@/i18n/intl-locale";
import type { CommonT } from "@/i18n/types";
import { ArrowRight, ChevronRight, Music, Play, Search, Star, Trophy, UserPlus, Users } from "lucide-react";
import { Cover } from "@/components/ui/cover";
import { Frets } from "@/components/ui/frets";
import { songTempoProgress } from "@/lib/song-progress";
import { calendarDaysAgo } from "@/lib/streak";
import { profileHref } from "@/lib/navigation";
import { activityMessage, formatActivityDate } from "@/lib/activity-messages";
import type { AgendaEvent } from "@/lib/agenda";
import { EventTime } from "./event-time";
import type {
  ActivityWithDetails,
  AlbumReview,
  CoverFeedItem,
  PracticeSessionWithSong,
  PracticeStats,
  Song,
  WeeklyAlbum,
  WeeklyPlan,
} from "@/types";

interface HomeViewProps {
  displayName: string | null;
  practiceStats: PracticeStats;
  weeklyPlan: WeeklyPlan | null;
  resume: {
    song: Song;
    bestBpm: number | null;
    /** La derniere session, quand elle portait sur ce morceau. */
    lastSession: PracticeSessionWithSong | null;
  } | null;
  pending: {
    friends: number;
    challenges: number;
    bands: number;
    /** Les repetes ou l'on m'a tague : la plus recente ouvre la liste. */
    rehearsals: number;
    nextRehearsalId: string | null;
  };
  /** Sessions planifiees, repetes et concerts a venir. */
  upcoming: AgendaEvent[];
  recentSongs: Song[];
  recentAlbums: AlbumReview[];
  weeklyAlbums: WeeklyAlbum[];
  friendActivities: ActivityWithDetails[];
  friendCovers: CoverFeedItem[];
  /** L'annee dont le bilan attend d'etre ouvert, sinon null. */
  yearRecap: number | null;
}

/**
 * L'accueil, dans les styles de chaque domaine (docs/refonte-ui.md) :
 * ta semaine en Atelier (chiffres condenses, filets), tes ajouts en
 * Etagere (pochettes), la communaute en Fanzine (pochettes plein cadre,
 * capitales condensees).
 *
 * Sur ordi, ce qui te concerne a gauche, les autres a droite. Sur mobile,
 * le meme ordre empile : on lit d'abord sa propre semaine.
 */
export function HomeView({
  displayName,
  practiceStats,
  weeklyPlan,
  resume,
  pending,
  upcoming,
  recentSongs,
  recentAlbums,
  weeklyAlbums,
  friendActivities,
  friendCovers,
  yearRecap,
}: HomeViewProps) {
  const t = useTranslations("home");
  const tc = useTranslations("common");
  const intlLocale = useIntlLocale();
  const today = new Date().toLocaleDateString(intlLocale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/Paris",
  });

  return (
    <div className="space-y-8">
      <header className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            {today}
          </p>
          <h1 className="mt-1 truncate font-display text-[40px] font-extrabold uppercase leading-none tracking-[0.01em] lg:text-5xl">
            {displayName ? t("hello", { name: displayName }) : t("helloAnonymous")}
          </h1>
        </div>
        {/*
          La recherche a quitte la pilule du bas pour laisser sa place a
          l'accueil : elle s'ouvre d'ici. Sur ordi, cmd-K et la sidebar
          s'en chargent.
        */}
        <Link
          href="/recherche"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:hidden"
        >
          <Search className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">{tc("search")}</span>
        </Link>
      </header>

      <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-8">
          {yearRecap !== null && <YearRecapBanner year={yearRecap} />}
          <WeekStats stats={practiceStats} plan={weeklyPlan} />
          <ResumeBlock resume={resume} />
          <UpcomingBlock events={upcoming} />
          <PendingBlock pending={pending} />
          <RecentSongsShelf songs={recentSongs} />
          <RecentAlbumsShelf albums={recentAlbums} />
        </div>

        <div className="min-w-0 space-y-8">
          <WeeklyAlbumsBlock albums={weeklyAlbums} />
          <FriendsFeedBlock activities={friendActivities} />
          <FriendCoversBlock covers={friendCovers} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Briques communes
// ---------------------------------------------------------------------------

/** Le titre de bloc : un filet, un libelle en mono, et « Tout voir ». */
function BlockHeading({ id, title, href, linkLabel }: {
  id: string;
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  const t = useTranslations("common");
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-border pb-2">
      <h2
        id={id}
        className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
      >
        {title}
      </h2>
      {href && (
        <Link
          href={href}
          className="inline-flex items-center gap-0.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          {linkLabel ?? t("seeAll")}
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

/** Ce qui manque, et le geste pour le combler — en une ligne. */
function EmptyLine({ children, href, action }: {
  children: React.ReactNode;
  href: string;
  action: string;
}) {
  return (
    <p className="text-sm text-muted-foreground">
      {children}{" "}
      <Link href={href} className="font-semibold text-foreground underline-offset-4 hover:underline">
        {action}
      </Link>
    </p>
  );
}

/** « 4,5 » : la note stockee sur 10, lue en etoiles sur 5. */
function formatRating(rating: number, intlLocale: string): string {
  return (Math.round(rating) / 2).toLocaleString(intlLocale, { maximumFractionDigits: 1 });
}

function Avatar({ url, name, size = 32 }: { url?: string | null; name: string; size?: number }) {
  return url ? (
    <Image
      src={url}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-full object-cover"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full bg-secondary font-display font-extrabold text-muted-foreground"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
    >
      {name[0]?.toUpperCase()}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Toi — style Atelier
// ---------------------------------------------------------------------------

function WeekStats({ stats, plan }: { stats: PracticeStats; plan: WeeklyPlan | null }) {
  const t = useTranslations("home");
  return (
    <section aria-labelledby="home-week">
      <BlockHeading id="home-week" title={t("week")} href="/jouer" linkLabel={t("logbook")} />
      <dl className="grid grid-cols-4 gap-3">
        <Stat
          label={t("statMinutes")}
          value={stats.minutesThisWeek}
        />
        <Stat label={t("statSessions", { count: stats.sessionsThisWeek })} value={stats.sessionsThisWeek} />
        <Stat
          label={t("statStreak", { record: stats.longestStreak })}
          value={
            <>
              {stats.currentStreak}
              <small className="text-[0.55em] text-muted-foreground">{t("dayShort")}</small>
            </>
          }
        />
        <Stat
          label={t("statGoals")}
          value={
            plan && plan.goals.length > 0 ? (
              <>
                {plan.completedCount}
                <small className="text-[0.55em] text-muted-foreground">/{plan.goals.length}</small>
              </>
            ) : (
              <span className="text-muted-foreground">–</span>
            )
          }
        />
      </dl>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col-reverse gap-1">
      <dt className="truncate font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
        {label}
      </dt>
      <dd className="tabular font-display text-[32px] font-bold leading-none">{value}</dd>
    </div>
  );
}

function formatWhen(practicedAt: string, t: CommonT, intlLocale: string): string {
  const then = new Date(practicedAt);
  const days = calendarDaysAgo(then);
  if (days <= 0) return t("relative.today");
  if (days === 1) return t("relative.yesterday");
  if (days < 7) return t("relative.daysAgo", { count: days });
  return t("relative.onDate", { date: then.toLocaleDateString(intlLocale, { day: "numeric", month: "long" }) });
}

/**
 * Le seul bouton ambre de la page : reprendre. Il ouvre le morceau dans
 * Jouer, ou le metronome se cale sur son tempo.
 */
function ResumeBlock({ resume }: { resume: HomeViewProps["resume"] }) {
  const t = useTranslations("home");
  const tc = useTranslations("common");
  const intlLocale = useIntlLocale();
  if (!resume) {
    return (
      <section aria-labelledby="home-resume">
        <BlockHeading id="home-resume" title={t("resume")} />
        <EmptyLine href="/biblio" action={t("chooseSong")}>
          {t("noSongInProgress")}
        </EmptyLine>
      </section>
    );
  }

  const { song, bestBpm, lastSession } = resume;
  const tempo = songTempoProgress(song, bestBpm);
  const percent = tempo ? tempo.percent : song.progress_percent;

  const recap = lastSession
    ? [
        t("lastSession", { when: formatWhen(lastSession.practiced_at, tc, intlLocale) }),
        lastSession.bpm_achieved ? `${lastSession.bpm_achieved} BPM` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : t("inProgress");

  return (
    <section aria-labelledby="home-resume">
      <BlockHeading id="home-resume" title={t("resume")} />
      <div className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1">
        <Cover src={song.cover_url} className="row-span-2 h-14 w-14 rounded-[4px]" priority />
        <p id="home-resume-title" className="min-w-0 truncate text-[15px] font-bold">
          {song.title}
          {song.artist && <span className="font-medium text-muted-foreground"> · {song.artist}</span>}
        </p>
        <span className="row-span-2 grid justify-items-end gap-1">
          <span className="tabular font-display text-xl font-bold leading-none">
            {tempo ? (
              <>
                {tempo.achieved}
                <span className="text-sm text-muted-foreground">/{tempo.target}</span>
              </>
            ) : (
              <>
                {percent}
                <span className="text-sm text-muted-foreground"> %</span>
              </>
            )}
          </span>
          <Frets value={percent} label={tempo ? t("bpmOf", { achieved: tempo.achieved, target: tempo.target }) : `${percent} %`} />
        </span>
        <p className="tabular min-w-0 truncate text-[13px] text-muted-foreground">{recap}</p>
      </div>

      <Link
        href={`/jouer?song=${song.id}`}
        className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <Play className="h-4 w-4 fill-current" strokeWidth={0} aria-hidden="true" />
        {t("playThisSong")}
      </Link>
    </section>
  );
}

/** Les prochains rendez-vous, tous genres confondus. */
function UpcomingBlock({ events }: { events: AgendaEvent[] }) {
  const t = useTranslations("home");
  return (
    <section aria-labelledby="home-upcoming">
      <BlockHeading id="home-upcoming" title={t("upcoming")} href="/jouer?vue=agenda" linkLabel={t("agenda")} />
      {events.length === 0 ? (
        <EmptyLine href="/jouer?vue=agenda" action={t("planSession")}>
          {t("nothingPlanned")}
        </EmptyLine>
      ) : (
        <ul>
          {events.map((event) => (
            <li key={event.key} className="border-b border-border last:border-b-0">
              <Link href={event.href} className="flex min-h-[48px] items-center gap-3 py-2 transition-colors hover:text-primary">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{event.title}</span>
                  <span className="tabular block truncate text-xs text-muted-foreground">
                    <EventTime event={event} />
                    {[event.withName, event.location].filter(Boolean).map((part) => ` · ${part}`)}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** N'apparait que s'il y a quelque chose a faire. */
function PendingBlock({ pending }: { pending: HomeViewProps["pending"] }) {
  const t = useTranslations("home");
  const rows = [
    {
      count: pending.friends,
      label: (n: number) => t("friendRequests", { count: n }),
      href: "/commu/amis",
      icon: UserPlus,
    },
    {
      count: pending.challenges,
      label: (n: number) => t("pendingChallenges", { count: n }),
      href: "/commu/defis",
      icon: Trophy,
    },
    {
      count: pending.bands,
      label: (n: number) => t("bandInvitations", { count: n }),
      href: "/commu/groupes",
      icon: Users,
    },
    {
      count: pending.rehearsals,
      label: (n: number) => t("rehearsalConfirmations", { count: n }),
      href: `/setlists/rehearsals/${pending.nextRehearsalId}`,
      icon: Music,
    },
  ].filter((row) => row.count > 0);

  if (rows.length === 0) return null;

  return (
    <section aria-labelledby="home-pending">
      <BlockHeading id="home-pending" title={t("todo")} />
      <ul>
        {rows.map(({ count, label, href, icon: RowIcon }) => (
          <li key={href} className="border-b border-border last:border-b-0">
            <Link
              href={href}
              className="flex min-h-[48px] items-center gap-3 py-2 text-sm font-semibold transition-colors hover:text-primary"
            >
              <RowIcon className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
              <span className="flex-1">{label(count)}</span>
              <span className="h-2 w-2 rounded-full bg-destructive" aria-hidden="true" />
              <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Tes ajouts — style Etagere
// ---------------------------------------------------------------------------

/** Une etagere : des pochettes qui defilent, le bord coupe a l'ecran. */
function Shelf({ children }: { children: React.ReactNode }) {
  return (
    <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
      {children}
    </ul>
  );
}

function ShelfItem({ href, cover, title, subtitle, badge }: {
  href: string;
  cover?: string | null;
  title: string;
  subtitle?: string | null;
  badge?: React.ReactNode;
}) {
  return (
    <li className="w-[104px] shrink-0 snap-start">
      <Link href={href} className="group block">
        <Cover src={cover} className="aspect-square w-full rounded-[4px]">
          {badge}
        </Cover>
        <p className="mt-1.5 truncate text-[13px] font-semibold group-hover:underline">{title}</p>
        {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
      </Link>
    </li>
  );
}

function RecentSongsShelf({ songs }: { songs: Song[] }) {
  const t = useTranslations("home");
  const tn = useTranslations("nav");
  return (
    <section aria-labelledby="home-songs">
      <BlockHeading id="home-songs" title={t("recentSongs")} href="/biblio" linkLabel={tn("library")} />
      {songs.length === 0 ? (
        <EmptyLine href="/biblio" action={t("addFirstSong")}>
          {t("emptyLibrary")}
        </EmptyLine>
      ) : (
        <Shelf>
          {songs.map((song) => (
            <ShelfItem
              key={song.id}
              href={`/biblio?song=${song.id}`}
              cover={song.cover_url}
              title={song.title}
              subtitle={song.artist}
            />
          ))}
        </Shelf>
      )}
    </section>
  );
}

function RecentAlbumsShelf({ albums }: { albums: AlbumReview[] }) {
  const t = useTranslations("home");
  const tn = useTranslations("nav");
  return (
    <section aria-labelledby="home-albums">
      <BlockHeading id="home-albums" title={t("recentAlbums")} href="/biblio/albums" linkLabel={tn("albums")} />
      {albums.length === 0 ? (
        <EmptyLine href="/biblio/albums" action={t("rateFirstAlbum")}>
          {t("noAlbums")}
        </EmptyLine>
      ) : (
        <Shelf>
          {albums.map((album) => (
            <ShelfItem
              key={album.id}
              href={album.deezer_id ? `/albums/${album.deezer_id}` : "/biblio/albums"}
              cover={album.cover_url}
              title={album.album_name}
              subtitle={album.artist_name}
              badge={<RatingBadge rating={album.rating} />}
            />
          ))}
        </Shelf>
      )}
    </section>
  );
}

function RatingBadge({ rating }: { rating: number }) {
  const t = useTranslations("common");
  const intlLocale = useIntlLocale();
  return (
    <span className="tabular absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded-[3px] bg-black/75 px-1 py-0.5 text-[11px] font-bold text-white">
      <Star className="h-2.5 w-2.5 fill-current" strokeWidth={0} aria-hidden="true" />
      {formatRating(rating, intlLocale)}
      <span className="sr-only">{t("outOf5")}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// La communaute — style Fanzine
// ---------------------------------------------------------------------------

function WeeklyAlbumsBlock({ albums }: { albums: WeeklyAlbum[] }) {
  const t = useTranslations("home");
  const intlLocale = useIntlLocale();
  return (
    <section aria-labelledby="home-weekly">
      <BlockHeading id="home-weekly" title={t("weeklyAlbums")} href="/commu/albums" />
      {albums.length === 0 ? (
        <EmptyLine href="/biblio/albums" action={t("rateListening")}>
          {t("noWeeklyAlbums")}
        </EmptyLine>
      ) : (
        <ol className="grid grid-cols-3 gap-2">
          {albums.map((album, index) => {
            const content = (
              <Cover src={album.cover_url} className="aspect-square w-full rounded-[4px]">
                <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-transparent from-35% to-black/85" />
                <span className="absolute left-2 top-1.5 font-display text-2xl font-extrabold leading-none text-white drop-shadow">
                  {index + 1}
                </span>
                <span className="absolute inset-x-2 bottom-1.5 text-white">
                  <span className="block truncate font-display text-base font-extrabold uppercase leading-[0.95]">
                    {album.album_name}
                  </span>
                  <span className="tabular flex items-center gap-1 text-[11px] text-white/80">
                    <Star className="h-2.5 w-2.5 fill-current" strokeWidth={0} aria-hidden="true" />
                    {formatRating(album.avg_rating, intlLocale)}
                    <span aria-hidden="true">·</span>
                    {t("listens", { count: album.review_count })}
                  </span>
                </span>
              </Cover>
            );

            return (
              <li key={album.key} aria-label={`${album.album_name}, ${album.artist_name}`}>
                {album.deezer_id ? (
                  <Link href={`/albums/${album.deezer_id}`} className="block transition-opacity hover:opacity-90">
                    {content}
                  </Link>
                ) : (
                  content
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** Ce dont parle une activite : le morceau, l'album, l'ami. */
function activitySubject(activity: ActivityWithDetails): { title: string; cover?: string | null } | null {
  if (activity.type === "badge_unlocked" && activity.metadata?.title) {
    return { title: String(activity.metadata.title) };
  }
  if (activity.type === "session_completed" && Array.isArray(activity.metadata?.songs)) {
    // La session : son morceau le plus travaille, sinon son premier exercice.
    const song = (activity.metadata.songs as { title?: string; cover_url?: string | null }[])[0];
    if (song?.title) return { title: song.title, cover: song.cover_url ?? null };
    const exercise = Array.isArray(activity.metadata.exercises)
      ? (activity.metadata.exercises as { name?: string }[])[0]
      : undefined;
    if (exercise?.name) return { title: exercise.name };
    return null;
  }
  if (activity.type === "artist_ranked" && activity.metadata?.artist_name) {
    const picture = activity.metadata.artist_picture_url;
    return { title: String(activity.metadata.artist_name), cover: typeof picture === "string" ? picture : null };
  }
  if (activity.albumReview) {
    return { title: activity.albumReview.album_name, cover: activity.albumReview.cover_url };
  }
  if (activity.albumWishlistItem) {
    return { title: activity.albumWishlistItem.album_name, cover: activity.albumWishlistItem.cover_url };
  }
  if (activity.wishlistSong) {
    return { title: activity.wishlistSong.title, cover: activity.wishlistSong.cover_url };
  }
  if (activity.song) {
    return { title: activity.song.title, cover: activity.song.cover_url };
  }
  if (activity.friend) {
    return { title: activity.friend.display_name || activity.friend.username };
  }
  return null;
}

function FriendsFeedBlock({ activities }: { activities: ActivityWithDetails[] }) {
  const t = useTranslations("home");
  const tn = useTranslations("nav");
  const ta = useTranslations("activity");
  const tc = useTranslations("common");
  const intlLocale = useIntlLocale();
  return (
    <section aria-labelledby="home-feed">
      <BlockHeading id="home-feed" title={t("friendsFeed")} href="/commu" linkLabel={tn("feed")} />
      {activities.length === 0 ? (
        <EmptyLine href="/commu/amis" action={t("findFriends")}>
          {t("noFriendNews")}
        </EmptyLine>
      ) : (
        <ul>
          {activities.map((activity) => {
            const name = activity.user.display_name || activity.user.username;
            const subject = activitySubject(activity);

            return (
              <li key={activity.id} className="border-b border-border last:border-b-0">
                <Link
                  href={profileHref(activity.user.username)}
                  className="grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-3 py-2.5 transition-colors hover:bg-accent/50"
                >
                  <Avatar url={activity.user.avatar_url} name={name} />
                  <span className="min-w-0 text-sm leading-snug">
                    <span className="font-semibold">{name}</span>{" "}
                    <span className="text-muted-foreground">{activityMessage(activity.type, ta)}</span>
                    {subject && <span className="block truncate font-semibold">{subject.title}</span>}
                    <span className="block text-xs text-muted-foreground">
                      {formatActivityDate(activity.created_at, tc, intlLocale)}
                    </span>
                  </span>
                  {subject && subject.cover !== undefined ? (
                    <Cover src={subject.cover} className="h-11 w-11 rounded-[3px]" />
                  ) : (
                    <span aria-hidden="true" />
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function FriendCoversBlock({ covers }: { covers: CoverFeedItem[] }) {
  const t = useTranslations("home");
  const tc = useTranslations("common");
  if (covers.length === 0) return null;

  return (
    <section aria-labelledby="home-covers">
      <BlockHeading id="home-covers" title={t("recentCovers")} href="/commu/covers" />
      <ul className="grid grid-cols-2 gap-2">
        {covers.map((cover) => {
          const name = cover.author.display_name || cover.author.username;

          return (
            <li key={cover.id}>
              <Link href="/commu/covers" className="group block">
                <Cover
                  src={cover.thumbnail_url ?? cover.song.cover_url}
                  className="aspect-[4/3] w-full rounded-[4px]"
                >
                  <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-transparent from-40% to-black/85" />
                  <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white">
                    <Play className="h-3 w-3 fill-current" strokeWidth={0} aria-hidden="true" />
                  </span>
                  <span className="absolute inset-x-2 bottom-1.5 text-white">
                    <span className="block truncate font-display text-lg font-extrabold uppercase leading-[0.95]">
                      {cover.song.title}
                    </span>
                    <span className="block truncate text-[11px] text-white/80">{tc("by", { name })}</span>
                  </span>
                </Cover>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
