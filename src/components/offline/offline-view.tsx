"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { applyChanges, changeKey, isNoop, mergeChange, type QueuedChange } from "@/lib/offline/changes";
import { putChange, readChanges, removeChange } from "@/lib/offline/changes-db";
import { eventDay, type AgendaEvent } from "@/lib/agenda";
import { MAX_SYNC_ATTEMPTS, readQueue, readSnapshot } from "@/lib/offline/db";
import { parseOfflineRoute, type OfflineRoute, type OfflineTab } from "@/lib/offline/route";
import { listSavedStages, type SavedStage } from "@/lib/offline/stage";
import { rehearsalSongKey } from "@/lib/rehearsal-log";
import { stageHref } from "@/lib/stage";
import { deviceTimeZone } from "@/lib/time-zone";
import type { OfflineSnapshot, OfflineTask, QueuedPracticeSession } from "@/types";
import { Cover } from "@/components/ui/cover";
import { Icon } from "@/components/ui/icon";
import { BackLink, Empty, EventRow, HEADING, LABEL, PILL, useMinutes, useOfflineLocale } from "./offline-kit";
import { PracticeSessionProvider } from "@/components/providers/practice-session-provider";
import { InstrumentsProvider } from "@/components/providers/instruments-provider";
import { DeviceSessionProvider } from "./offline-provider";
import { DeviceStorage } from "./device-storage";
import { OfflineAlbumView } from "./offline-albums";
import { OfflineEditProvider, RsvpEdit, useOfflineEdit, type OfflineEdit } from "./offline-edit";
import { OfflineLibrary, OfflineSetlistView } from "./offline-library";
import { EMPTY_PROGRAM, OfflineExercise, OfflineExercises, OfflinePlay, songItem, WorkButton } from "./offline-play";
import { OfflineBandSongView, OfflineSong } from "./offline-song";

/**
 * Ostinara sans reseau.
 *
 * Une salle de repet' au sous-sol, c'est zero barre. Cette page est ce que
 * l'app installee affiche a ce moment-la : accueil, jouer, biblio et agenda, lus dans
 * IndexedDB. Aucune requete n'est tentee : ce serait un spinner de plus devant
 * quelqu'un qui sait deja qu'il n'a pas de reseau. Les ecrans : lib/offline/route.
 */

const TABS: { tab: OfflineTab; hash: string; icon: string }[] = [
  { tab: "home", hash: "#accueil", icon: "home" },
  { tab: "play", hash: "#jouer", icon: "metronome" },
  { tab: "library", hash: "#biblio", icon: "library" },
  { tab: "agenda", hash: "#agenda", icon: "calendar_month" },
];

function subscribeHash(notify: () => void) {
  window.addEventListener("hashchange", notify);
  window.addEventListener("popstate", notify);
  return () => {
    window.removeEventListener("hashchange", notify);
    window.removeEventListener("popstate", notify);
  };
}

/** La vraie page a cette adresse ; depuis /offline meme, l'accueil. */
function leaveOffline() {
  if (window.location.pathname === "/offline") window.location.href = "/accueil";
  else window.location.reload();
}

export function OfflineView() {
  const t = useTranslations("offline.view");
  const locale = useOfflineLocale();
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  // Revenu, pas « present » : un wifi sans internet se dit en ligne lui aussi.
  const [online, setOnline] = useState(false);
  /** La copie telle qu'elle est en ligne ; `snapshot` y ajoute ce qu'on a modifie ici. */
  const [copy, setCopy] = useState<OfflineSnapshot | null>(null);
  const [changes, setChanges] = useState<QueuedChange[]>([]);
  const snapshot = useMemo(() => copy && applyChanges(copy, changes), [copy, changes]);
  const [queue, setQueue] = useState<QueuedPracticeSession[]>([]);
  const [stages, setStages] = useState<SavedStage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [program, setProgram] = useState(EMPTY_PROGRAM);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [stored, pending] = await Promise.all([readSnapshot(), readQueue()]);
      if (cancelled) return;
      const edited = stored ? await readChanges(stored.userId) : [];
      if (cancelled) return;
      setCopy(stored);
      setChanges(edited);
      // Seulement celles du compte dont on montre la copie.
      setQueue(pending.filter((entry) => !entry.userId || !stored || entry.userId === stored.userId));
      setStages(listSavedStages());
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const back = () => setOnline(true);
    const gone = () => setOnline(false);
    window.addEventListener("online", back);
    window.addEventListener("offline", gone);
    return () => {
      window.removeEventListener("online", back);
      window.removeEventListener("offline", gone);
    };
  }, []);

  // Changer d'ecran repart du haut, comme une page.
  // Accolades voulues : Chrome rend une promesse, que React prendrait pour un nettoyage.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [hash]);

  const bestBpm = useMemo(() => {
    const map = new Map<string, number>();
    for (const session of snapshot?.sessions ?? []) {
      if (!session.song_id || session.bpm_achieved === null) continue;
      map.set(session.song_id, Math.max(map.get(session.song_id) ?? 0, session.bpm_achieved));
    }
    return map;
  }, [snapshot]);

  const edit = useCallback<OfflineEdit>(
    async (change, label) => {
      if (!copy) return false;
      const key = changeKey(change);
      try {
        // Relue sur l'appareil : deux appuis rapproches ne s'ecrasent pas.
        const previous = (await readChanges(copy.userId)).find((entry) => entry.key === key);
        const next = mergeChange(previous?.change, change);
        // Revenue au depart et jamais partie : il n'y a plus rien a envoyer.
        if (isNoop(copy, next) && !previous?.sent) {
          if (previous) await removeChange(previous);
        } else {
          await putChange({ key, userId: copy.userId, label, changedAt: Date.now(), attempts: 0, sent: previous?.sent, change: next });
        }
        setChanges(await readChanges(copy.userId));
        return true;
      } catch {
        return false;
      }
    },
    [copy]
  );

  // Avant le montage, l'adresse n'est pas connue (page pre-rendue).
  const route: OfflineRoute = loaded
    ? parseOfflineRoute(hash, window.location.pathname, window.location.search)
    : { tab: "home" };
  const pending = queue.filter((entry) => entry.attempts < MAX_SYNC_ATTEMPTS).length;

  // Les copies d'avant n'ont ni instruments ni exercices : une session y serait mal rangee.
  const canPlay = Boolean(snapshot?.instruments && snapshot.exercises);

  // Les copies d'avant ne portent pas tout ce qu'une modification doit connaitre.
  const canEdit = canPlay && Boolean(snapshot?.albums);
  const toCheck = changes.filter((entry) => entry.theirs !== undefined || entry.attempts >= MAX_SYNC_ATTEMPTS).length;

  let screen: React.ReactNode;
  if (!loaded) screen = <div className="h-40 animate-pulse rounded-2xl bg-muted" />;
  else if (!snapshot) {
    screen = (
      <div className="p-6 text-center">
        <p className="font-semibold">{t("nothing")}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t("nothingHint")}</p>
      </div>
    );
  } else if (route.tab === "agenda") screen = <AgendaScreen snapshot={snapshot} />;
  else if (route.tab === "home" && route.device) screen = <><BackLink href="#accueil" /><DeviceStorage userId={snapshot.userId} /></>;
  else if (route.tab === "home") screen = <HomeScreen snapshot={snapshot} />;
  else if (route.tab === "play") {
    const exercise = route.exercise ? snapshot.exercises?.find((one) => one.id === route.exercise) : null;
    if (!canPlay) screen = <Empty>{t("needCopy")}</Empty>;
    else if (route.exercise) {
      screen = exercise ? <OfflineExercise exercise={exercise} program={program} setProgram={setProgram} /> : <Missing back="#exercices" />;
    } else if (route.list) screen = <OfflineExercises exercises={snapshot.exercises ?? []} />;
    // Sinon Jouer lui-meme, toujours monte plus bas.
  } else if (route.song) {
    const song = snapshot.songs.find((one) => one.id === route.song);
    screen = song ? <OfflineSong key={song.id} song={song} snapshot={snapshot} bestBpm={bestBpm.get(song.id) ?? null} action={canPlay && <WorkButton item={songItem(song, bestBpm.get(song.id) ?? null)} program={program} setProgram={setProgram} />} /> : <Missing />;
  } else if (route.bandSong) {
    const band = snapshot.bands?.find((one) => one.songs.some((song) => song.id === route.bandSong));
    const song = band?.songs.find((one) => one.id === route.bandSong);
    const key = song && rehearsalSongKey(song.title, song.artist);
    screen =
      band && song ? (
        <OfflineBandSongView
          key={song.id}
          song={song}
          bandId={band.id}
          snapshot={snapshot}
          mine={snapshot.songs.find((one) => rehearsalSongKey(one.title, one.artist) === key) ?? null}
        />
      ) : (
        <Missing />
      );
  } else if (route.album) {
    const album = snapshot.albums?.find((one) => one.id === route.album);
    screen = album ? <OfflineAlbumView key={album.id} album={album} /> : <Missing back="#biblio/albums" />;
  } else if (route.setlist) {
    const setlist = snapshot.setlists?.find((one) => one.id === route.setlist);
    screen = setlist ? <OfflineSetlistView setlist={setlist} snapshot={snapshot} stages={stages} /> : <Missing />;
  } else screen = <OfflineLibrary key={route.shelf} snapshot={snapshot} bestBpm={bestBpm} shelf={route.shelf} />;

  const page = (
    <div className="mx-auto max-w-2xl p-4 pb-[calc(11rem+env(safe-area-inset-bottom))]">
      <header className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border pb-3 text-sm">
        <p className="flex items-center gap-2 font-semibold" role="status">
          <Icon name={online ? "check_circle" : "cloud_off"} className="h-[18px] w-[18px]" />
          {online ? t("backOnline") : t("offline")}
        </p>
        <p className="text-muted-foreground">
          {snapshot
            ? t("copyOf", {
                date: new Date(snapshot.generatedAt).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
              })
            : loaded && t("noCopy")}
        </p>
        <button
          type="button"
          onClick={leaveOffline}
          className={`ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 font-semibold ${online ? "bg-primary text-primary-foreground" : "border border-border hover:bg-accent"}`}
        >
          <Icon name="refresh" className="h-4 w-4" />
          {online ? t("openOnline") : t("retry")}
        </button>
        {queue.length > 0 && <p className="tabular w-full text-muted-foreground">{t("pending", { count: pending })}</p>}
        {changes.length > toCheck && <p className="tabular w-full text-muted-foreground">{t("changesPending", { count: changes.length - toCheck })}</p>}
        {toCheck > 0 && <p className="tabular w-full text-muted-foreground">{t("changesToCheck", { count: toCheck })}</p>}
      </header>

      <main>
        {screen}
        {snapshot && canPlay && (
          <div hidden={route.tab !== "play" || Boolean(route.list || route.exercise)}>
            <OfflinePlay snapshot={snapshot} queue={queue} program={program} setProgram={setProgram} />
          </div>
        )}
        {loaded && route.tab === "home" && !route.device && stages.length > 0 && (
          <section className="mt-8">
            <h2 className={`${HEADING} mb-2`}>{t("stages")}</h2>
            <ul>
              {stages.map((stage) => (
                <li key={stage.id}>
                  {/* Un vrai chargement de page : c'est lui que le service worker sait servir. */}
                  <a href={stageHref(stage.id)} className="flex min-h-[48px] items-center border-b border-border font-semibold hover:underline">
                    {stage.name}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      {snapshot && (
        <nav
          aria-label={t("nav")}
          className="glass fixed bottom-[calc(env(safe-area-inset-bottom)+12px)] left-1/2 z-40 flex -translate-x-1/2 items-center gap-0.5 rounded-full p-1"
        >
          {TABS.map(({ tab, hash: href, icon }) => (
            <a
              key={tab}
              href={href}
              aria-current={route.tab === tab ? "page" : undefined}
              className={`flex h-11 items-center justify-center rounded-full ${
                route.tab === tab
                  ? "w-16 bg-secondary text-foreground shadow-[inset_0_0_0_1px_var(--border)]"
                  : "w-[52px] text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon name={icon} className="h-[22px] w-[22px]" />
              <span className="sr-only">{t(tab)}</span>
            </a>
          ))}
        </nav>
      )}
    </div>
  );

  if (!snapshot || !canPlay) return page;
  return (
    <InstrumentsProvider instruments={snapshot.instruments ?? []}>
      <DeviceSessionProvider userId={snapshot.userId} onQueued={setQueue}>
        <PracticeSessionProvider offline={{ songs: snapshot.songs, exercises: snapshot.exercises ?? [] }}>
          <OfflineEditProvider value={canEdit ? edit : null}>{page}</OfflineEditProvider>
        </PracticeSessionProvider>
      </DeviceSessionProvider>
    </InstrumentsProvider>
  );
}

function Missing({ back = "#biblio" }: { back?: string }) {
  const t = useTranslations("offline.view");
  return (
    <>
      <BackLink href={back} />
      <Empty>{t("missing")}</Empty>
    </>
  );
}

function upcomingEvents(snapshot: OfflineSnapshot): AgendaEvent[] {
  return (snapshot.agenda ?? []).filter((event) => !event.done && new Date(event.ends_at).getTime() > Date.now());
}

const hasSetlist = (snapshot: OfflineSnapshot, event: AgendaEvent) =>
  Boolean(snapshot.setlists?.some((setlist) => setlist.id === event.setlistId));

function EventsByDay({ snapshot, events }: { snapshot: OfflineSnapshot; events: AgendaEvent[] }) {
  const locale = useOfflineLocale();
  const zone = deviceTimeZone();
  const days = new Map<string, AgendaEvent[]>();
  for (const event of events) {
    const day = eventDay(event, zone);
    days.set(day, [...(days.get(day) ?? []), event]);
  }
  return [...days].map(([day, list]) => (
    <section key={day} className="mt-5">
      <h3 className="font-display text-xl font-bold uppercase">
        {new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}
      </h3>
      <ul>
        {list.map((event) => (
          <EventRow key={event.key} event={event} hasSetlist={hasSetlist(snapshot, event)}>
            <Rsvp snapshot={snapshot} event={event} />
          </EventRow>
        ))}
      </ul>
    </section>
  ));
}

/** Ma reponse a une repete ou je suis invite. */
function Rsvp({ snapshot, event }: { snapshot: OfflineSnapshot; event: AgendaEvent }) {
  if (event.kind !== "rehearsal") return null;
  const id = event.key.slice("rehearsal-".length);
  const status = snapshot.rsvp?.[id];
  return status ? <RsvpEdit rehearsalId={id} title={event.title} date={event.starts_at} status={status} /> : null;
}

/** A bosser pour la prochaine repete. Coche, le point reste jusqu'a l'envoi : on peut se raviser. */
function Tasks({ tasks }: { tasks: OfflineTask[] }) {
  const t = useTranslations("offline.view");
  const edit = useOfflineEdit();
  return (
    <ul>
      {tasks.map((task) => (
        <li key={task.id} className="border-b border-border">
          <label className="flex min-h-[52px] cursor-pointer items-center gap-3 py-2.5">
            <input type="checkbox" checked={task.done} disabled={!edit} className="h-5 w-5 shrink-0 accent-primary"
              onChange={(event) => void edit?.({ kind: "task", taskId: task.id, done: event.target.checked }, task.content)} />
            <span className="min-w-0 flex-1">
              <span className={`block break-words font-semibold ${task.done ? "text-muted-foreground line-through" : ""}`}>{task.content}</span>
              <span className="block text-sm text-muted-foreground">{task.bandName} · {task.mine ? t("taskMine") : t("taskBand")}</span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

function AgendaScreen({ snapshot }: { snapshot: OfflineSnapshot }) {
  const t = useTranslations("offline.view");
  const events = upcomingEvents(snapshot);
  return (
    <>
      <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.9]">{t("agenda")}</h1>
      {events.length > 0 ? <EventsByDay snapshot={snapshot} events={events} /> : <Empty>{t("noAgenda")}</Empty>}
    </>
  );
}

function HomeScreen({ snapshot }: { snapshot: OfflineSnapshot }) {
  const t = useTranslations("offline.view");
  const tc = useTranslations("common");
  const locale = useOfflineLocale();
  const minutes = useMinutes();
  const next = upcomingEvents(snapshot).slice(0, 2);
  const learning = snapshot.songs.filter((song) => song.status === "learning").slice(0, 6);
  const stats: [string, string][] = [
    [t("streak"), tc("duration.days", { d: snapshot.stats.currentStreak })],
    [t("thisWeek"), minutes(snapshot.stats.minutesThisWeek)],
    [t("songs"), String(snapshot.songs.length)],
  ];
  return (
    <>
      <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.9]">Ostinara</h1>
      <dl className="mt-5 grid grid-cols-3 gap-3 border-y border-border py-3">
        {stats.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse gap-1">
            <dt className={LABEL}>{label}</dt>
            <dd className="tabular font-display text-[28px] font-bold leading-none">{value}</dd>
          </div>
        ))}
      </dl>

      {next.length > 0 && (
        <section className="mt-8">
          <h2 className={HEADING}>{t("next")}</h2>
          <EventsByDay snapshot={snapshot} events={next} />
        </section>
      )}

      {(snapshot.tasks ?? []).length > 0 && (
        <section className="mt-8">
          <h2 className={`${HEADING} mb-2`}>{t("tasks")}</h2>
          <Tasks tasks={snapshot.tasks ?? []} />
        </section>
      )}

      {learning.length > 0 && (
        <section className="mt-8">
          <h2 className={`${HEADING} mb-2`}>{t("learning")}</h2>
          <ul>
            {learning.map((song) => (
              <li key={song.id} className="border-b border-border">
                <a href={`#morceau/${song.id}`} className="flex items-center gap-3 py-2.5 hover:bg-accent/50">
                  <Cover src={song.cover_url} className="h-12 w-12 rounded-md" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{song.title}</span>
                    <span className="block truncate text-sm text-muted-foreground">{song.artist}</span>
                  </span>
                  <Icon name="chevron_right" className="h-4 w-4 text-muted-foreground" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {snapshot.sessions.length > 0 && (
        <section className="mt-8">
          <h2 className={`${HEADING} mb-2`}>{t("lastSessions")}</h2>
          <ul>
            {snapshot.sessions.slice(0, 10).map((session) => (
              <li key={session.id} className="flex items-baseline justify-between gap-3 border-b border-border py-2.5">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{session.song?.title ?? t("freeSession")}</p>
                  <p className="text-sm text-muted-foreground">
                    {new Date(session.practiced_at).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" })}
                  </p>
                </div>
                <p className="tabular shrink-0 text-sm text-muted-foreground">
                  {minutes(session.duration_minutes)}
                  {session.bpm_achieved ? <span className="ml-2 font-semibold text-primary">{session.bpm_achieved} BPM</span> : null}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <a href="#appareil" className={`${PILL} mt-8`}>
        <Icon name="download" className="h-4 w-4" />
        {t("device")}
      </a>
    </>
  );
}
