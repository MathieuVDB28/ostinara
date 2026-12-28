"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { TunerSheet } from "@/components/audio/tuner-sheet";
import { Metronome } from "@/components/practice/metronome/metronome";
import { useMyInstruments } from "@/components/providers/instruments-provider";
import { usePracticeSession, type SessionSong } from "@/components/providers/practice-session-provider";
import { Icon } from "@/components/ui/icon";
import { offlinePathState } from "@/lib/offline/paths";
import { slowPracticeFloor, songTargetBpm } from "@/lib/song-progress";
import { parisDay } from "@/lib/streak";
import type { ExerciseCategory, ExerciseWithProgress, OfflineSnapshot, QueuedPracticeSession, RoutineItem, Song } from "@/types";
import { BackLink, Empty, HEADING, LABEL, PILL } from "./offline-kit";

/** Un element a jouer : un morceau, ou un exercice (`id` null : exo express). */
export type ProgramItem = { bpm: number | null } & (
  | { kind: "song"; id: string | null; song: SessionSong }
  | { kind: "exercise"; id: string | null; name: string; category: ExerciseCategory | null }
);

export interface OfflineProgram {
  items: ProgramItem[];
  index: number;
  /** Change a chaque choix : le metronome se recale, meme sur le meme tempo. */
  request: number;
}

export const EMPTY_PROGRAM: OfflineProgram = { items: [], index: 0, request: 0 };
const PRIMARY = "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-primary px-5 font-bold text-primary-foreground transition-opacity hover:opacity-90";

const nameOf = (item: ProgramItem) => (item.kind === "song" ? item.song.title : item.name);

/** Le tempo ou reprendre un morceau : le meilleur, sinon un depart lent. */
export function songItem(song: Song, bestBpm: number | null): ProgramItem {
  const target = songTargetBpm(song)?.bpm;
  return {
    kind: "song",
    id: song.id,
    bpm: bestBpm ?? (target ? slowPracticeFloor(target) : null),
    song: { title: song.title, artist: song.artist, cover_url: song.cover_url },
  };
}

const exerciseItem = (exercise: ExerciseWithProgress): ProgramItem => ({
  kind: "exercise",
  id: exercise.id,
  name: exercise.name,
  category: exercise.category,
  bpm: exercise.user_progress?.current_bpm || exercise.starting_bpm,
});

const routineItem = (item: RoutineItem): ProgramItem =>
  item.item_type === "song"
    ? { kind: "song", id: item.song_id ?? null, bpm: item.bpm ?? null, song: { title: item.song_title ?? "", artist: item.song_artist ?? "", cover_url: item.song_cover_url } }
    : { kind: "exercise", id: item.exercise_id ?? null, name: item.exercise_name ?? "", category: item.exercise_category ?? null, bpm: item.bpm ?? null };

/** Charger un programme et suivre l'element choisi, chrono en marche ou non. */
export function useOfflineProgram(program: OfflineProgram, setProgram: (program: OfflineProgram) => void) {
  const session = usePracticeSession();

  const follow = (item: ProgramItem) => {
    if (!session.isActive) return;
    if (item.kind === "song") session.setSongId(item.id, item.song);
    else session.setExercise({ id: item.id, name: item.name, category: item.category });
    if (item.bpm) session.setBpm(item.bpm);
  };
  const set = (items: ProgramItem[], index: number) => {
    setProgram({ items, index, request: program.request + 1 });
    if (items[index]) follow(items[index]);
  };

  return {
    load: (items: ProgramItem[]) => set(items, 0),
    select: (index: number) => set(program.items, index),
    clear: () => setProgram({ items: [], index: 0, request: program.request }),
    /** Un element de plus ; deja la, on y revient. */
    work: (item: ProgramItem) => {
      const known = program.items.findIndex((one) => one.kind === item.kind && one.id === item.id && nameOf(one) === nameOf(item));
      if (known >= 0) set(program.items, known);
      else set([...program.items, item], program.items.length);
    },
  };
}

interface OfflinePlayProps {
  snapshot: OfflineSnapshot;
  queue: QueuedPracticeSession[];
  program: OfflineProgram;
  setProgram: (program: OfflineProgram) => void;
}

/**
 * Jouer sans reseau. Reste monte quand on lit des paroles : le metronome
 * continue de battre.
 */
export function OfflinePlay({ snapshot, queue, program, setProgram }: OfflinePlayProps) {
  const t = useTranslations("offline.view");
  const tp = useTranslations("paths");
  const session = usePracticeSession();
  const { plays } = useMyInstruments();
  const { load, select, clear } = useOfflineProgram(program, setProgram);
  const [bpm, setBpm] = useState(100);
  const [tunerOpen, setTunerOpen] = useState(false);
  const current = program.items[program.index] as ProgramItem | undefined;

  // Le tempo de l'element choisi, au moment ou on le choisit.
  const [seen, setSeen] = useState(program.request);
  const [request, setRequest] = useState<{ bpm: number; id: number } | null>(null);
  if (seen !== program.request) {
    setSeen(program.request);
    if (current?.bpm) {
      setBpm(current.bpm);
      setRequest({ bpm: current.bpm, id: program.request });
    }
  }

  const start = () =>
    session.start({
      songId: current?.kind === "song" ? current.id : null,
      song: current?.kind === "song" ? current.song : null,
      exerciseId: current?.kind === "exercise" ? current.id : null,
      exercise: current?.kind === "exercise" ? { id: current.id, name: current.name, category: current.category } : null,
      bpm,
    });

  const copiedDay = parisDay(snapshot.generatedAt);
  const paths = (snapshot.paths ?? []).map((path) => ({ path, state: offlinePathState(path, copiedDay, queue) }));
  const routines = (snapshot.routines ?? []).filter((routine) => routine.items.length > 0);
  const loadAndShow = (items: ProgramItem[]) => {
    load(items);
    window.scrollTo(0, 0);
  };

  return (
    <>
      <div className="flex items-end justify-between gap-3">
        <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.9]">{t("play")}</h1>
        {(plays("guitar") || plays("bass") || plays("other")) && (
          <button type="button" onClick={() => setTunerOpen(true)} className={PILL}>
            <Icon name="tuner" className="h-4 w-4" />
            {t("tune")}
          </button>
        )}
      </div>

      <section className="mt-6">
        <div className="flex items-center justify-between">
          <h2 className={HEADING}>{t("program")}</h2>
          {program.items.length > 0 && (
            <button type="button" onClick={clear} className="min-h-[44px] px-2 text-sm font-semibold text-muted-foreground hover:text-foreground">
              {t("clear")}
            </button>
          )}
        </div>
        {program.items.length === 0 ? (
          <Empty>{t("programHint")}</Empty>
        ) : (
          <ol className="mt-1 border-t border-border">
            {program.items.map((item, index) => (
              <li key={index} className="border-b border-border">
                <button
                  type="button"
                  onClick={() => select(index)}
                  aria-current={index === program.index ? "step" : undefined}
                  className={`flex min-h-[52px] w-full items-center gap-3 px-2 py-2 text-left ${index === program.index ? "bg-secondary" : "hover:bg-accent/50"}`}
                >
                  <Icon name={item.kind === "song" ? "music_note" : "exercise"} className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{nameOf(item)}</span>
                  {item.bpm && <span className="tabular shrink-0 text-xs text-muted-foreground">{item.bpm} BPM</span>}
                </button>
              </li>
            ))}
          </ol>
        )}
        {!session.isActive && (
          <button type="button" onClick={start} className={`${PRIMARY} mt-4 w-full`}>
            <Icon name="play_arrow" className="h-5 w-5" />
            {t("startSession")}
          </button>
        )}
      </section>

      <Metronome
        className="mt-8"
        initialBpm={bpm}
        bpmRequest={request}
        onBpmChange={(value) => {
          setBpm(value);
          if (session.isActive) session.setBpm(value);
        }}
        // En Free, la montee de tempo n'afficherait qu'un lien vers les tarifs.
        userPlan={snapshot.plan === "free" ? undefined : snapshot.plan}
      />

      {paths.length > 0 && (
        <section className="mt-10">
          <h2 className={HEADING}>{t("paths")}</h2>
          <ul>
            {paths.map(({ path, state }) => (
              <li key={path.id} className="border-b border-border py-4">
                <p className="font-semibold">{tp(`catalog.${path.id}.name` as Parameters<typeof tp>[0])}</p>
                <p className="text-sm text-muted-foreground">
                  {state.day === null ? t("pathFinished") : t("pathDay", { day: state.day, total: path.total })}
                  {state.todayDone && state.day !== null && ` · ${t("pathDone")}`}
                </p>
                {state.day !== null && !state.todayDone && (state.items ? (
                  <button
                    type="button"
                    className={`${PILL} mt-3`}
                    onClick={() => loadAndShow(state.items!.map((item) => ({ kind: "exercise", id: item.exerciseId, name: item.name, category: item.category, bpm: item.bpm })))}
                  >
                    {t("launch")}
                  </button>
                ) : (
                  <p className="mt-2 text-sm">{t("pathMissing")}</p>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}

      {routines.length > 0 && (
        <section className="mt-10">
          <h2 className={HEADING}>{t("routines")}</h2>
          <ul>
            {routines.map((routine) => (
              <li key={routine.id} className="border-b border-border">
                <button type="button" onClick={() => loadAndShow(routine.items.map(routineItem))} className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left hover:bg-accent/50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{routine.name}</span>
                    <span className="block text-sm text-muted-foreground">{t("routineItems", { count: routine.items.length })}</span>
                  </span>
                  <Icon name="playlist_add" className="h-5 w-5 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10">
        <h2 className={HEADING}>{t("exercises")}</h2>
        <a href="#exercices" className={`${PILL} mt-3`}>
          {t("allExercises", { count: snapshot.exercises?.length ?? 0 })}
          <Icon name="chevron_right" className="h-4 w-4" />
        </a>
      </section>

      <TunerSheet isOpen={tunerOpen} onClose={() => setTunerOpen(false)} />
    </>
  );
}

const plain = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function OfflineExercises({ exercises }: { exercises: ExerciseWithProgress[] }) {
  const t = useTranslations("offline.view");
  const te = useTranslations("enums");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ExerciseCategory | null>(null);
  const categories = [...new Set(exercises.map((exercise) => exercise.category))];
  const found = exercises.filter(
    (exercise) => (!category || exercise.category === category) && plain(exercise.name).includes(plain(query.trim()))
  );
  return (
    <>
      <BackLink href="#jouer" />
      <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.9]">{t("exercises")}</h1>
      <label className="mt-4 flex min-h-[48px] items-center gap-2 rounded-xl border border-input bg-card px-3">
        <Icon name="search" className="h-[18px] w-[18px] text-muted-foreground" />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchExercise")} aria-label={t("searchExercise")}
          className="min-w-0 flex-1 bg-transparent text-base outline-none" />
      </label>
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {[null, ...categories].map((one) => (
          <button key={one ?? "all"} type="button" aria-pressed={category === one} onClick={() => setCategory(one)}
            className={`${PILL} shrink-0 ${category === one ? "bg-secondary" : "text-muted-foreground"}`}>
            {one ? te(`exerciseCategory.${one}`) : t("allCategories")}
          </button>
        ))}
      </div>
      <ul className="mt-2">
        {found.map((exercise) => (
          <li key={exercise.id} className="border-b border-border">
            <a href={`#exercice/${exercise.id}`} className="flex items-center gap-3 py-3 hover:bg-accent/50">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{exercise.name}</span>
                <span className="block text-sm text-muted-foreground">{te(`exerciseCategory.${exercise.category}`)}</span>
              </span>
              <span className="tabular shrink-0 text-xs text-muted-foreground">
                {exercise.user_progress?.best_bpm || exercise.starting_bpm}/{exercise.target_bpm}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {found.length === 0 && <Empty>{t("noExercise")}</Empty>}
    </>
  );
}

export function OfflineExercise({ exercise, program, setProgram }: { exercise: ExerciseWithProgress } & Pick<OfflinePlayProps, "program" | "setProgram">) {
  const t = useTranslations("offline.view");
  const te = useTranslations("enums");
  const facts: [string, string | null][] = [
    [t("best"), exercise.user_progress?.best_bpm ? `${exercise.user_progress.best_bpm} BPM` : null],
    [t("start"), `${exercise.starting_bpm} BPM`],
    [t("target"), `${exercise.target_bpm} BPM`],
  ];
  return (
    <article className="space-y-7">
      <header>
        <BackLink href="#exercices" />
        <p className={LABEL}>{te(`exerciseCategory.${exercise.category}`)} · {t("minutes", { count: exercise.duration_minutes })}</p>
        <h1 className="mt-1 break-words font-display text-4xl font-extrabold uppercase leading-[0.95]">{exercise.name}</h1>
        {exercise.description && <p className="mt-2 text-muted-foreground">{exercise.description}</p>}
        <dl className="mt-5 grid grid-cols-3 gap-3 border-y border-border py-3">
          {facts.filter(([, value]) => value).map(([label, value]) => (
            <div key={label}>
              <dt className={LABEL}>{label}</dt>
              <dd className="tabular mt-0.5 font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4">
          <WorkButton item={exerciseItem(exercise)} program={program} setProgram={setProgram} />
        </div>
      </header>
      {([["instructions", exercise.instructions], ["tips", exercise.tips]] as const).map(([key, lines]) =>
        lines?.length ? (
          <section key={key}>
            <h2 className={`${HEADING} mb-3`}>{t(key)}</h2>
            <ol className="list-outside list-decimal space-y-2 pl-5 text-[15px]">
              {lines.map((line, index) => <li key={index}>{line}</li>)}
            </ol>
          </section>
        ) : null
      )}
    </article>
  );
}

/** Ajoute l'element au programme et ouvre Jouer. */
export function WorkButton({ item, program, setProgram }: { item: ProgramItem } & Pick<OfflinePlayProps, "program" | "setProgram">) {
  const t = useTranslations("offline.view");
  const { work } = useOfflineProgram(program, setProgram);
  return (
    <button
      type="button"
      className={`${PRIMARY} w-full`}
      onClick={() => {
        work(item);
        window.location.hash = "#jouer";
      }}
    >
      <Icon name="metronome" className="h-5 w-5" />
      {t("work")}
    </button>
  );
}
