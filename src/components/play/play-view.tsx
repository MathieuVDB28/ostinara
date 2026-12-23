"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useState, useCallback, useSyncExternalStore } from "react";
import { AudioLines, Gauge, Timer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Metronome } from "@/components/practice/metronome/metronome";
import { ExerciseList } from "@/components/practice/exercises/exercise-list";
import { ExerciseDetailModal } from "@/components/practice/exercises/exercise-detail-modal";
import { ExerciseProgress } from "@/components/practice/exercises/exercise-progress";
import { CreateExerciseModal } from "@/components/practice/exercises/create-exercise-modal";
import { SongSelector } from "@/components/practice/song-practice/song-selector";
import { BpmTargetIndicator } from "@/components/practice/song-practice/bpm-target-indicator";
import { TunerSheet } from "@/components/audio/tuner-sheet";
import { SongTabPanel } from "@/components/practice/song-practice/song-tab-panel";
import { ResumeCard } from "./resume-card";
import { plannedProgram } from "@/lib/planned-program";
import type { SkillMap } from "@/lib/skill-map";
import { SkillMapCard } from "@/components/progress/skill-map-card";
import { PlannedSessionsSection } from "./planned-sessions-section";
import { PlanSessionModal, type PlanPreset } from "./plan-session-modal";
import type { AgendaEvent } from "@/lib/agenda";
import { AgendaView } from "./agenda-view";
import type { GoalView } from "@/lib/goals-server";
import { CarnetView } from "./carnet-view";
import { PlaySetlistPanel } from "./play-setlist-panel";
import { PlayQueuePanel, STORAGE_KEY } from "./play-queue-panel";
import {
  usePracticeSession,
  type SessionExercise,
} from "@/components/providers/practice-session-provider";
import { useMyInstruments } from "@/components/providers/instruments-provider";
import { updateSong } from "@/lib/actions/songs";
import { deleteRoutine } from "@/lib/actions/routines";
import { songTargetBpm, slowPracticeFloor } from "@/lib/song-progress";
import type {
  Song,
  ExerciseWithProgress,
  HeatmapData,
  SongPracticeStats,
  PracticeSessionWithSong,
  PracticeStats,
  SetlistWithDetails,
  PlannedSession,
  RoutineWithItems,
  UserPlan,
  WeeklyPlan,
} from "@/types";
import { PracticePlayerSection } from "@/components/practice/practice-player-section";
import { ChartSection } from "@/components/charts/chart-section";
import { SongSheetsSection } from "@/components/sheets/song-sheets-section";

type PlayTab = "carnet" | "agenda" | "song" | "exercises" | "file" | "setlist";

/*
 * Deux segments, pas trois. L'accordeur etait le seul onglet qui ne
 * decrivait pas une facon de travailler mais un outil ponctuel : il
 * remplacait tout le contenu, metronome compris, pour une action de
 * trente secondes. Il vit maintenant dans une feuille (TunerSheet),
 * atteignable depuis l'en-tete quel que soit le segment actif.
 */
const TABS: PlayTab[] = [
  // Le Carnet ouvre l'onglet : ce qu'on a joue, et ce qu'on va jouer.
  "carnet",
  // Sessions planifiees, repetes et concerts.
  "agenda",
  // Monter une session (morceaux + exos) à la volée et la dérouler.
  "file",
  "song",
  "exercises",
  // Dérouler une setlist enregistrée.
  "setlist",
];

/** L'exercice tel que le chrono le compte. */
function sessionExercise(exercise: ExerciseWithProgress): SessionExercise {
  return { id: exercise.id, name: exercise.name, category: exercise.category };
}

/** Ce que la session plein ecran affiche du morceau. */
function sessionSong(song: Song | null) {
  return song ? { title: song.title, artist: song.artist, cover_url: song.cover_url ?? null } : null;
}

interface PlayViewProps {
  songs: Song[];
  exercises: ExerciseWithProgress[];
  songPracticeStats: Record<string, SongPracticeStats>;
  currentFocus: Song | null;
  focusBestBpm: number | null;
  /** La derniere session enregistree, pour reprendre sans rien ressaisir. */
  lastSession: PracticeSessionWithSong | null;
  /** Exercice a ouvrir a l'arrivee — lien profond de la recherche globale. */
  initialExerciseId?: string;
  /**
   * Morceau a ouvrir a l'arrivee (`/jouer?song=<id>`).
   *
   * C'est le lien que posent la bibliotheque et le plan de la semaine :
   * il ouvre le morceau avec sa tab, son tempo et le metronome deja cale.
   */
  initialSongId?: string;
  /** Le plan de la semaine — la raison de revenir le lundi. */
  weeklyPlan: WeeklyPlan | null;
  goals: GoalView[];
  today: string;
  /** Les chiffres du Carnet. */
  practiceStats: PracticeStats;
  /** Quinze semaines de calendrier de pratique. */
  calendar: HeatmapData;
  recentSessions: PracticeSessionWithSong[];
  /** Les setlists de l'utilisateur (perso + groupes), a dérouler en session. */
  setlists: SetlistWithDetails[];
  /** Les routines de l'utilisateur, a relancer depuis le Carnet. */
  routines: RoutineWithItems[];
  /** Membre d'un groupe : le Carnet propose de raconter une repete. */
  hasBand: boolean;
  plannedSessions: PlannedSession[];
  /** Mes amis, pour en inviter un. */
  friends: { id: string; name: string }[];
  /** Session planifiee a charger a l'arrivee (`/jouer?planned=<id>`, les rappels). */
  initialPlannedId?: string;
  /** `?routine=<id>` : la session proposee de l'accueil charge cette routine. */
  initialRoutineId?: string;
  /** Carte des competences de l'instrument principal, en tete des exercices. */
  skillMap?: SkillMap | null;
  /** `?parcours=<id>` : la seance du jour d'un parcours guide, en routine. */
  initialPathRoutine?: RoutineWithItems | null;
  /** Planifier ce morceau a l'arrivee (`/jouer?plan=<id>`). */
  planSongId?: string;
  agenda: AgendaEvent[];
  calendarToken: string | null;
  /** `/jouer?vue=agenda`, depuis l'accueil. */
  openAgenda?: boolean;
  userPlan: UserPlan;
  isPaid: boolean;
  /** Arrive par « Travailler un passage » : le lecteur s'ouvre deplie. */
  openPlayer?: boolean;
  /** `?partition=1` : les partitions du morceau deja depliees. */
  openSheets?: boolean;
}

function formatDuration(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;

  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/** Combien de morceaux dans la derniere file de session retenue. */
function readLastSessionCount(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.length : 0;
  } catch {
    return 0;
  }
}

export function PlayView({
  songs,
  exercises,
  songPracticeStats,
  currentFocus,
  focusBestBpm,
  lastSession,
  initialExerciseId,
  initialSongId,
  weeklyPlan,
  goals,
  today,
  practiceStats,
  calendar,
  recentSessions,
  setlists,
  routines,
  userPlan,
  isPaid,
  openPlayer = false,
  openSheets = false,
  hasBand,
  plannedSessions,
  friends,
  initialPlannedId,
  initialRoutineId,
  skillMap = null,
  initialPathRoutine = null,
  planSongId,
  agenda,
  calendarToken,
  openAgenda = false,
}: PlayViewProps) {
  const t = useTranslations("play.view");
  const tPaths = useTranslations("paths");
  const router = useRouter();

  // Arrivee depuis la recherche globale : l'exercice demande ouvre sa
  // fiche des le premier rendu, sur le bon segment.
  const initialExercise =
    exercises.find((exercise) => exercise.id === initialExerciseId) ?? null;

  // Les segments de "Jouer" sont du state, pas des routes : le metronome
  // et le chrono doivent survivre au passage d'un segment a l'autre.
  // Le rappel « c'est l'heure » : la session planifiee, deja chargee.
  const initialPlanned =
    plannedSessions.find((s) => s.id === initialPlannedId && s.me.rsvp === "accepted" && s.me.state === "planned") ?? null;
  const [initialProgram] = useState(() => {
    if (initialPlanned) return plannedProgram(initialPlanned, { songs, exercises, routines, setlists });
    if (initialPathRoutine) return { routine: initialPathRoutine, missing: 0 };
    const routine = routines.find((r) => r.id === initialRoutineId);
    return routine ? { routine, missing: 0 } : null;
  });

  const [activeTab, setActiveTab] = useState<PlayTab>(() => {
    if (initialProgram?.routine.items.length) return "file";
    if (initialExercise) return "exercises";
    // `/jouer?song=<id>` vient de la bibliotheque ou du plan : on veut
    // jouer ce morceau, pas relire le carnet.
    if (initialSongId && songs.some((song) => song.id === initialSongId)) return "song";
    if (openAgenda) return "agenda";
    return "carnet";
  });

  // Le chrono vient du contexte : il survit a la navigation et sa barre
  // de controle le suit d'un ecran a l'autre.
  const practiceSession = usePracticeSession();
  const isPracticing = practiceSession.isActive;

  /*
   * Le morceau ouvert a l'arrivee.
   *
   * `?song=<id>` gagne sur « le morceau en cours » : c'est un choix
   * explicite — un clic depuis la bibliotheque ou depuis un objectif de la
   * semaine — alors que `currentFocus` n'est qu'un defaut.
   */
  const deepLinkedSong =
    songs.find((song) => song.id === initialSongId) ?? null;

  const [selectedSong, setSelectedSong] = useState<Song | null>(
    deepLinkedSong ?? currentFocus
  );
  const [selectedExercise, setSelectedExercise] =
    useState<ExerciseWithProgress | null>(initialExercise);
  const [exerciseModalOpen, setExerciseModalOpen] = useState(
    Boolean(initialExercise)
  );
  const [createExerciseModalOpen, setCreateExerciseModalOpen] = useState(false);

  /**
   * Le tempo auquel on ouvre un morceau.
   *
   * On reprend la ou on s'est arrete (le meilleur tempo tenu), pas au
   * tempo du disque : caler le metronome sur 168 BPM quand on passe le
   * morceau a 104 n'aide personne. Sans historique, on part du travail
   * lent — 60 % de la cible.
   */
  const workingBpmFor = useCallback(
    (song: Song): number | null => {
      const best = songPracticeStats[song.id]?.bestBpm ?? null;
      if (best) return best;
      const target = songTargetBpm(song);
      return target ? slowPracticeFloor(target.bpm) : null;
    },
    [songPracticeStats]
  );

  const initialBpm = deepLinkedSong ? workingBpmFor(deepLinkedSong) ?? 120 : 120;

  const [currentBpm, setCurrentBpm] = useState(initialBpm);
  const [tunerOpen, setTunerOpen] = useState(false);
  // L'accordeur sert aux cordes ; un batteur ou un claviériste ne garde
  // que la reconnaissance de morceau dans la feuille.
  const myInstruments = useMyInstruments();
  const hasStrings = ["guitar", "bass", "other"].some((i) => myInstruments.plays(i as "guitar" | "bass" | "other"));

  // Routines : relancer depuis le Carnet charge la routine dans la session.
  const [routineLoad, setRoutineLoad] = useState<{
    routine: RoutineWithItems;
    token: number;
  } | null>(initialProgram?.routine.items.length ? { routine: initialProgram.routine, token: 0 } : null);

  // Planifier : la modale, pre-remplie selon d'ou l'on vient.
  const [planning, setPlanning] = useState<PlanPreset | null>(() => {
    const song = songs.find((item) => item.id === planSongId);
    return song ? { kind: "song", song } : null;
  });
  const handleLaunchPlanned = (session: PlannedSession): number => {
    const { routine, missing } = plannedProgram(session, { songs, exercises, routines, setlists });
    if (routine.items.length > 0) {
      setRoutineLoad({ routine, token: Date.now() });
      setActiveTab("file");
    } else if (missing === 0) {
      setActiveTab("song");
    }
    return missing;
  };
  // La derniere session montee (retenue en localStorage), pour « Reprendre ».
  // Relue a chaque rendu (un changement d'onglet suffit a la rafraichir),
  // et a chaque ecriture depuis un autre onglet du navigateur.
  const lastSessionCount = useSyncExternalStore(subscribeToStorage, readLastSessionCount, () => 0);

  const handlePlayRoutine = useCallback((routine: RoutineWithItems) => {
    setRoutineLoad({ routine, token: Date.now() });
    setActiveTab("file");
  }, []);

  const handleResumeSession = useCallback(() => {
    setActiveTab("file");
  }, []);

  const handleDeleteRoutine = useCallback(
    async (routineId: string) => {
      await deleteRoutine(routineId);
      router.refresh();
    },
    [router]
  );

  // Le metronome porte son propre tempo : le regler depuis l'exterieur
  // demande une requete explicite, sinon « Reprendre a 96 BPM » lancerait
  // le chrono en laissant le metronome sur 120.
  const [bpmRequest, setBpmRequest] = useState<{ bpm: number; id: number } | null>(
    // Arrive par lien profond : le metronome est cale des le premier rendu.
    // Passer par un effet ferait battre 120 BPM pendant une frame.
    deepLinkedSong && initialBpm ? { bpm: initialBpm, id: 0 } : null
  );


  /*
   * Le morceau qu'on reprend vient de la derniere session enregistree,
   * pas du premier morceau « en cours » de la bibliotheque : c'est ce
   * qu'on travaillait, dans l'ordre ou on l'a travaille.
   *
   * Le morceau peut avoir ete supprime depuis (`song` a null) : on retombe
   * alors sur la carte « En cours ».
   */
  const resumeSong = lastSession?.song ?? null;

  const resumeTargetBpm = resumeSong
    ? songTargetBpm(resumeSong)?.bpm
    : undefined;

  // Le tempo atteint la derniere fois est le bon point de reprise. Sans
  // lui, la cible du morceau ; sans cible, le metronome ne bouge pas.
  const resumeBpm =
    lastSession?.bpm_achieved ??
    songPracticeStats[resumeSong?.id ?? ""]?.bestBpm ??
    resumeTargetBpm ??
    null;

  const handleResume = useCallback(() => {
    if (!resumeSong) return;

    setActiveTab("song");
    setSelectedSong(resumeSong);

    if (resumeBpm !== null) {
      setCurrentBpm(resumeBpm);
      setBpmRequest({ bpm: resumeBpm, id: Date.now() });
    }

    practiceSession.start({
      songId: resumeSong.id,
      exerciseId: null,
      bpm: resumeBpm ?? currentBpm,
      song: sessionSong(resumeSong),
      focus: true,
    });
  }, [practiceSession, resumeSong, resumeBpm, currentBpm]);

  const startSession = useCallback(() => {
    // Depuis le Carnet, la session porte le morceau ouvert dans
    // « Morceau » : c'est celui qu'on va jouer.
    const song = activeTab === "exercises" ? null : selectedSong;
    const exercise = activeTab === "exercises" ? selectedExercise : null;
    practiceSession.start({
      songId: song?.id ?? null,
      exerciseId: exercise?.id ?? null,
      exercise: exercise ? sessionExercise(exercise) : null,
      bpm: currentBpm,
      song: sessionSong(song),
      focus: true,
    });
  }, [practiceSession, activeTab, selectedSong, selectedExercise, currentBpm]);

  const handleStartExercisePractice = useCallback(
    (exercise: ExerciseWithProgress, bpm: number) => {
      setSelectedExercise(exercise);
      setCurrentBpm(bpm);
      setExerciseModalOpen(false);
      setActiveTab("exercises");
      // Le chrono deja lance compte desormais cet exercice.
      if (practiceSession.isActive) {
        practiceSession.setExercise(sessionExercise(exercise));
        practiceSession.setBpm(bpm);
      }
    },
    [practiceSession]
  );

  const handleUpdateTargetBpm = useCallback(
    async (songId: string, targetBpm: number) => {
      await updateSong(songId, { target_bpm: targetBpm });
      router.refresh();
    },
    [router]
  );

  /**
   * Choisir un morceau cale le metronome.
   *
   * C'etait le trou du pont annonce en v3.0 : on selectionnait un morceau
   * et le metronome restait sur 120, a charge pour le musicien d'aller
   * lire le tempo ailleurs et de le ressaisir.
   */
  const handleSelectSong = useCallback(
    (song: Song | null) => {
      setSelectedSong(song);
      if (!song) return;
      const bpm = workingBpmFor(song);
      if (bpm !== null) {
        setCurrentBpm(bpm);
        setBpmRequest({ bpm, id: Date.now() });
      }
      // Le chrono deja lance doit suivre le morceau qu'on regarde.
      if (practiceSession.isActive) {
        practiceSession.setSongId(song.id, sessionSong(song));
        if (bpm !== null) practiceSession.setBpm(bpm);
      }
    },
    [workingBpmFor, practiceSession]
  );

  /** Regler le metronome depuis un panneau, sans changer de morceau. */
  const handleRequestBpm = useCallback((bpm: number) => {
    setCurrentBpm(bpm);
    setBpmRequest({ bpm, id: Date.now() });
  }, []);

  /** Un objectif de la semaine qui designe un morceau ouvre ce morceau. */
  const handleWorkOnSong = useCallback(
    (songId: string) => {
      const song = songs.find((item) => item.id === songId);
      if (!song) return;
      setActiveTab("song");
      handleSelectSong(song);
    },
    [songs, handleSelectSong]
  );

  const resumeCard =
    resumeSong && lastSession ? (
      <ResumeCard
        session={lastSession}
        song={resumeSong}
        bpm={resumeBpm}
        bestBpm={songPracticeStats[resumeSong.id]?.bestBpm ?? null}
        targetBpm={resumeTargetBpm}
        disabled={isPracticing}
        onResume={handleResume}
      />
    ) : null;

  return (
    <div className="space-y-6">
      {/*
        En-tete, style Atelier (docs/refonte-ui.md) : le titre en condense,
        l'accordeur et la session a droite. L'accordeur reste une feuille,
        pas un onglet : c'est un outil de trente secondes, pas une facon de
        travailler.
      */}
      <div>
        <div className="flex items-end justify-between gap-3">
          <h1 className="font-display text-[40px] font-extrabold uppercase leading-none tracking-[0.01em] lg:text-5xl">
            {t("title")}
          </h1>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setTunerOpen(true)}
              aria-haspopup="dialog"
              className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-border px-3.5 text-[13px] font-semibold transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {hasStrings ? (
                <Gauge className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <AudioLines className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              {hasStrings ? t("tune") : t("recognize")}
            </button>

            {isPracticing ? (
              /*
                Session en cours : le chrono rouvre le plein ecran. Les
                commandes sont la-bas et dans la barre du bas, pas ici.
              */
              <button
                onClick={practiceSession.openFocus}
                className="flex min-h-[38px] items-center gap-1.5 rounded-full bg-foreground px-3.5 text-background"
              >
                <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-destructive" />
                <span className="tabular font-display text-lg font-bold leading-none">
                  {formatDuration(practiceSession.elapsedSeconds)}
                </span>
                <span className="sr-only">{t("fullscreen")}</span>
              </button>
            ) : (
              // Les onglets File et Setlist ont leur propre bouton de démarrage (sur l'élément courant).
              activeTab !== "carnet" &&
              activeTab !== "agenda" &&
              activeTab !== "setlist" &&
              activeTab !== "file" && (
                <button
                  onClick={startSession}
                  className="hidden min-h-[38px] items-center gap-1.5 rounded-full border border-border px-3.5 text-[13px] font-semibold transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex"
                >
                  <Timer className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  {t("startSession")}
                </button>
              )
            )}
          </div>
        </div>

        <div
          role="tablist"
          aria-label={t("sectionsAria")}
          className="-mx-4 mt-4 flex gap-6 overflow-x-auto border-b border-border px-4 [-ms-overflow-style:none] [scrollbar-width:none] lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {TABS.map((value) => ({ value, label: t(`tabs.${value}`) })).map((tab) => (
            <button
              key={tab.value}
              role="tab"
              aria-selected={activeTab === tab.value}
              onClick={() => setActiveTab(tab.value)}
              className={`min-h-[40px] shrink-0 whitespace-nowrap pb-2.5 pt-1 text-sm font-semibold transition-colors ${
                activeTab === tab.value
                  ? "text-foreground shadow-[inset_0_-2px_0_var(--foreground)]"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "carnet" && (
        <CarnetView
          stats={practiceStats}
          calendar={calendar}
          recentSessions={recentSessions}
          weeklyPlan={weeklyPlan}
          goals={goals}
          today={today}
          resume={resumeCard}
          focusSong={currentFocus}
          focusBestBpm={focusBestBpm}
          isPracticing={isPracticing}
          onStartSession={startSession}
          onAddPastSession={() => practiceSession.openManualEntry()}
          hasBand={hasBand}
          onWorkOnSong={handleWorkOnSong}
          routines={routines}
          onPlayRoutine={handlePlayRoutine}
          onDeleteRoutine={handleDeleteRoutine}
          lastSessionCount={lastSessionCount}
          onResumeSession={handleResumeSession}
          planned={
            <PlannedSessionsSection
              sessions={plannedSessions}
              highlightId={initialPlannedId}
              onPlan={() => setPlanning({ kind: "empty" })}
              onEdit={(session) => setPlanning({ kind: "edit", session })}
              onLaunch={handleLaunchPlanned}
            />
          }
          onPlanSong={(songId) => {
            const song = songs.find((item) => item.id === songId);
            if (song) setPlanning({ kind: "song", song });
          }}
          onPlanRoutine={(routine) => setPlanning({ kind: "routine", routine })}
        />
      )}

      {activeTab === "agenda" && (
        <AgendaView
          events={agenda}
          isPaid={isPaid}
          calendarToken={calendarToken}
          onPlan={(day) => setPlanning({ kind: "empty", day })}
          onOpenPlanned={(id) => {
            const session = plannedSessions.find((item) => item.id === id);
            if (!session || session.me.state !== "planned") return;
            if (session.me.role === "owner") setPlanning({ kind: "edit", session });
            else handleLaunchPlanned(session);
          }}
        />
      )}

      {/*
        Morceau et Exercices. Le metronome reste monte sur le Carnet,
        seulement masque : il continue de battre d'un onglet a l'autre.
      */}
      <div
        hidden={activeTab === "carnet" || activeTab === "agenda"}
        className="grid gap-x-10 gap-y-6 lg:grid-cols-[400px_1fr]"
      >
        {!isPracticing && activeTab !== "setlist" && activeTab !== "file" && (
          <button
            onClick={startSession}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold transition-colors hover:bg-accent sm:hidden"
          >
            <Timer className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {t("startSession")}
          </button>
        )}
        <Metronome
          initialBpm={currentBpm}
          bpmRequest={bpmRequest}
          onBpmChange={setCurrentBpm}
          onPlayingChange={() => {}}
          userPlan={userPlan}
        />

        <div className="min-w-0">
          {activeTab === "song" && (
            <div className="space-y-5">
              {selectedSong ? (
                <>
                  <BpmTargetIndicator
                    song={selectedSong}
                    currentBpm={currentBpm}
                    practiceStats={songPracticeStats[selectedSong.id]}
                  />
                  {/*
                    La tab, le tempo de la partition et les sections, sur
                    le meme ecran que le metronome : c'est tout le pont
                    Songsterr/Spotify annonce en v3.0.
                  */}
                  <SongTabPanel
                    song={selectedSong}
                    currentBpm={currentBpm}
                    onRequestBpm={handleRequestBpm}
                  />
                  <ChartSection key={`chart:${selectedSong.id}`} songId={selectedSong.id} />
                  <SongSheetsSection
                    key={`sheets:${selectedSong.id}`}
                    song={selectedSong}
                    isPro={isPaid}
                    initiallyOpen={openSheets}
                  />
                  <PracticePlayerSection
                    key={selectedSong.id}
                    song={selectedSong}
                    isPro={isPaid}
                    initiallyOpen={openPlayer}
                  />
                </>
              ) : (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  {t("selectSong")}
                </p>
              )}

              <SongSelector
                songs={songs}
                selectedSong={selectedSong}
                onSelectSong={handleSelectSong}
                onUpdateTargetBpm={handleUpdateTargetBpm}
              />
            </div>
          )}

          {activeTab === "exercises" && (
            <div className="space-y-4">
              {selectedExercise && isPracticing && (
                <ExerciseProgress
                  exercise={selectedExercise}
                  currentBpm={currentBpm}
                  className="mb-4"
                />
              )}

              <Link
                href="/jouer/parcours"
                className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 transition-colors hover:bg-accent"
              >
                <span className="min-w-0">
                  <span className="block font-semibold">{tPaths("entry")}</span>
                  <span className="block truncate text-xs text-muted-foreground">{tPaths("entryHint")}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>

              {skillMap && (
                <SkillMapCard
                  map={skillMap}
                  onLaunch={(exerciseId) => {
                    const exercise = exercises.find((e) => e.id === exerciseId);
                    if (!exercise) return;
                    setSelectedExercise(exercise);
                    setExerciseModalOpen(true);
                  }}
                  onCreate={() => setCreateExerciseModalOpen(true)}
                />
              )}

              <ExerciseList
                exercises={exercises}
                onSelectExercise={(exercise) => {
                  setSelectedExercise(exercise);
                  setExerciseModalOpen(true);
                }}
                onCreateExercise={() => setCreateExerciseModalOpen(true)}
              />
            </div>
          )}

          {activeTab === "file" && (
            <PlayQueuePanel
              songs={songs}
              exercises={exercises}
              songPracticeStats={songPracticeStats}
              currentBpm={currentBpm}
              onRequestBpm={handleRequestBpm}
              songWorkingBpm={workingBpmFor}
              userPlan={userPlan}
              loadRoutine={routineLoad}
            />
          )}

          {activeTab === "setlist" && (
            <PlaySetlistPanel
              setlists={setlists}
              songs={songs}
              exercises={exercises}
              songPracticeStats={songPracticeStats}
              currentBpm={currentBpm}
              onRequestBpm={handleRequestBpm}
              songWorkingBpm={workingBpmFor}
              userPlan={userPlan}
            />
          )}
        </div>
      </div>

      {selectedExercise && (
        <ExerciseDetailModal
          exercise={selectedExercise}
          isOpen={exerciseModalOpen}
          onClose={() => setExerciseModalOpen(false)}
          onStartPractice={handleStartExercisePractice}
        />
      )}

      {planning && (
        <PlanSessionModal
          preset={planning}
          songs={songs}
          exercises={exercises}
          routines={routines}
          setlists={setlists}
          friends={friends}
          isPaid={isPaid}
          agenda={agenda}
          onClose={() => setPlanning(null)}
        />
      )}

      <CreateExerciseModal
        isOpen={createExerciseModalOpen}
        onClose={() => setCreateExerciseModalOpen(false)}
      />

      <TunerSheet
        isOpen={tunerOpen}
        onClose={() => setTunerOpen(false)}
        isPaid={isPaid}
        showTuner={hasStrings}
      />
    </div>
  );
}
