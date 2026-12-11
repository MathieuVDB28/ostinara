"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Equal, Star } from "lucide-react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type CollisionDetection,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useIntlLocale } from "@/i18n/intl-locale";
import { Cover } from "@/components/ui/cover";
import { Avatar } from "@/components/social/activity-card";
import { TIER_STYLE } from "./tier-list-summary";
import { saveArtistTierList, resetArtistTierList } from "@/lib/actions/tier-lists";
import type { ArtistTierLists } from "@/lib/actions/tier-lists";
import {
  TIERS,
  communityPlacements,
  communityScores,
  flattenGroups,
  groupPlacements,
  personalPlacements,
  tierDelta,
  type Tier,
  type TierGroups,
  type TierPlacement,
} from "@/lib/tier-list";
import type { AlbumCommunityStats, CatalogAlbum, CatalogArtist } from "@/types";

interface Props {
  artist: CatalogArtist;
  albums: CatalogAlbum[];
  communityStats: Record<string, AlbumCommunityStats>;
  /** Mes notes des albums de l'artiste : identifiant Deezer -> note sur 10. */
  myRatings: Record<string, number>;
  tierLists: ArtistTierLists;
  /** `?classement=` : « commu », « moi » ou le pseudo d'un ami. */
  initialView?: string;
}

type View = "community" | "me" | { friendId: string };

const tileSize = "h-14 w-14 sm:h-16 sm:w-16";

function tierMap(placements: TierPlacement[]): Map<string, Tier> {
  return new Map(placements.map((p) => [p.id, p.tier]));
}

/**
 * Le classement des albums d'un artiste : celui de la commu, le mien et
 * celui de mes amis, avec l'ecart de chaque album par rapport a la commu
 * (ou a moi, quand je regarde un ami).
 */
export function ArtistTierList({ artist, albums, communityStats, myRatings, tierLists, initialView }: Props) {
  const t = useTranslations("albums.tiers");
  const intlLocale = useIntlLocale();
  const router = useRouter();

  const albumById = useMemo(() => new Map(albums.map((album) => [album.id, album])), [albums]);
  const scores = useMemo(() => communityScores(communityStats), [communityStats]);
  const community = useMemo(() => communityPlacements(scores), [scores]);

  // Apres un enregistrement, la page se recharge : on garde la version
  // enregistree en attendant, pour ne pas revoir l'ancienne un instant.
  const [savedOverride, setSavedOverride] = useState<{ placements: TierPlacement[] | null; at: string | null }>();
  const mySaved = savedOverride ? savedOverride.placements : tierLists.mySaved;
  const myUpdatedAt = savedOverride ? savedOverride.at : tierLists.myUpdatedAt;
  const mine = useMemo(() => personalPlacements(myRatings, mySaved, scores), [myRatings, mySaved, scores]);

  const friends = tierLists.friends;
  const hasMine = mine.length > 0;

  const [view, setView] = useState<View>(() => {
    if (initialView === "commu") return "community";
    if (initialView === "moi") return "me";
    const friend = friends.find((f) => f.person.username === initialView);
    if (friend) return { friendId: friend.person.id };
    return hasMine ? "me" : "community";
  });
  const [editing, setEditing] = useState(false);

  if (community.length === 0 && !hasMine && friends.length === 0) return null;

  const friend = typeof view === "object" ? friends.find((f) => f.person.id === view.friendId) : undefined;
  const communityTiers = tierMap(community);
  const myTiers = tierMap(mine);

  const tabs: { key: string; label: React.ReactNode; active: boolean; onSelect: () => void; aria?: string }[] = [
    { key: "community", label: t("tabCommunity"), active: view === "community", onSelect: () => setView("community") },
    { key: "me", label: t("tabMe"), active: view === "me", onSelect: () => setView("me") },
    ...friends.map((f) => {
      const name = f.person.display_name || f.person.username;
      return {
        key: f.person.id,
        label: (
          <span className="flex items-center gap-1.5">
            <Avatar url={f.person.avatar_url} name={name} size={20} />
            {name}
          </span>
        ),
        aria: t("friendTab", { name }),
        active: friend?.person.id === f.person.id,
        onSelect: () => setView({ friendId: f.person.id }),
      };
    }),
  ];

  let body: React.ReactNode;
  if (editing) {
    body = (
      <TierEditor
        artist={artist}
        initial={mine}
        albumById={albumById}
        onCancel={() => setEditing(false)}
        onSaved={(placements) => {
          setSavedOverride({ placements, at: new Date().toISOString() });
          setEditing(false);
          router.refresh();
        }}
      />
    );
  } else if (view === "community") {
    body =
      community.length === 0 ? (
        <Empty>{t("communityEmpty", { artist: artist.name })}</Empty>
      ) : (
        <>
          <p className="mb-3 text-xs text-muted-foreground">
            {t("communityHint", { count: Object.values(scores).reduce((sum, s) => sum + s.count, 0) })}
          </p>
          <TierBoard
            placements={community}
            albumById={albumById}
            badge={(id) => {
              const s = scores[id];
              if (!s) return null;
              return (
                <span
                  className="flex items-center gap-0.5 text-[11px] font-semibold text-muted-foreground"
                  aria-label={t("communityRating", {
                    rating: (s.avg / 2).toLocaleString(intlLocale, { maximumFractionDigits: 1 }),
                    count: s.count,
                  })}
                >
                  <Star className="h-2.5 w-2.5 fill-current" strokeWidth={0} aria-hidden="true" />
                  {(s.avg / 2).toLocaleString(intlLocale, { maximumFractionDigits: 1 })}
                  <span className="font-normal">· {s.count}</span>
                </span>
              );
            }}
          />
        </>
      );
  } else if (view === "me") {
    body = !hasMine ? (
      <Empty>{t("meEmpty", { artist: artist.name })}</Empty>
    ) : (
      <>
        <Agreement placements={mine} reference={communityTiers} label={(same, total) => t("agreementCommunity", { same, total })} />
        <TierBoard
          placements={mine}
          albumById={albumById}
          badge={(id, tier) => <Delta tier={tier} reference={communityTiers.get(id)} kind="community" />}
        />
        <MyControls
          artistId={artist.id}
          saved={mySaved !== null}
          updatedAt={myUpdatedAt}
          onAdjust={() => setEditing(true)}
          onReset={() => {
            setSavedOverride({ placements: null, at: null });
            router.refresh();
          }}
        />
      </>
    );
  } else if (friend) {
    const placements = personalPlacements(friend.ratings, friend.saved, scores);
    body = (
      <>
        {hasMine && (
          <Agreement placements={placements} reference={myTiers} label={(same, total) => t("agreementYou", { same, total })} />
        )}
        <TierBoard
          placements={placements}
          albumById={albumById}
          badge={(id, tier) =>
            myTiers.has(id) ? (
              <Delta tier={tier} reference={myTiers.get(id)} kind="you" />
            ) : (
              <span className="text-[11px] text-muted-foreground">{t("notRatedByYou")}</span>
            )
          }
        />
        <p className="mt-3 text-xs text-muted-foreground">
          {friend.saved ? t("friendAdjusted") : t("friendFollowsRatings")}
        </p>
      </>
    );
  }

  return (
    <section className="mb-8" aria-labelledby="artist-tier-list">
      <h2 id="artist-tier-list" className="mb-2 border-b border-border pb-2 text-lg font-extrabold tracking-[-0.01em]">
        {t("title")}
      </h2>

      {!editing && (
        <div role="tablist" aria-label={t("tabsLabel")} className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={tab.active}
              aria-label={tab.aria}
              onClick={tab.onSelect}
              className={`inline-flex min-h-[34px] shrink-0 items-center rounded-full border px-3 text-xs font-bold transition-colors ${
                tab.active
                  ? "border-foreground bg-foreground text-background"
                  : "border-border text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {body}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

function TierLabel({ tier }: { tier: Tier }) {
  return (
    <span
      className={`flex w-10 shrink-0 items-center justify-center self-stretch rounded-md font-display text-xl font-extrabold sm:w-12 ${TIER_STYLE[tier]}`}
    >
      {tier}
    </span>
  );
}

/** Lecture seule : une rangee par tier, les pochettes dans l'ordre. */
function TierBoard({
  placements,
  albumById,
  badge,
}: {
  placements: TierPlacement[];
  albumById: Map<string, CatalogAlbum>;
  badge: (id: string, tier: Tier) => React.ReactNode;
}) {
  const t = useTranslations("albums.tiers");
  const groups = groupPlacements(placements);
  // Le rang dans tout le classement, pas dans le tier.
  const rankOf = new Map(TIERS.flatMap((tier) => groups[tier]).map((id, index) => [id, index + 1]));

  return (
    <ol className="flex flex-col gap-1.5">
      {TIERS.map((tier) => (
        <li key={tier} className="flex min-h-[64px] gap-2" aria-label={t("tierAria", { tier, count: groups[tier].length })}>
          <TierLabel tier={tier} />
          <ol className="flex min-w-0 flex-1 flex-wrap items-start gap-2 rounded-md bg-muted/40 p-1.5">
            {groups[tier].length === 0 && (
              <li className="self-center px-1 text-xs text-muted-foreground/70">{t("emptyTier")}</li>
            )}
            {groups[tier].map((id) => {
              const rank = rankOf.get(id) ?? 0;
              const album = albumById.get(id);
              return (
                <li key={id} className="flex w-14 flex-col items-center gap-1 sm:w-16">
                  <Link
                    href={`/albums/${id}`}
                    title={album?.name}
                    aria-label={t("albumAria", { rank, name: album?.name ?? "" })}
                    className="relative block"
                  >
                    <Cover src={album?.images[0]?.url} alt="" className={`${tileSize} rounded`} />
                    <span className="absolute left-0.5 top-0.5 rounded bg-black/60 px-1 font-display text-[10px] font-bold leading-tight text-white">
                      {rank}
                    </span>
                  </Link>
                  {badge(id, tier)}
                </li>
              );
            })}
          </ol>
        </li>
      ))}
    </ol>
  );
}

/** L'ecart d'un album avec la reference (la commu, ou moi). */
function Delta({ tier, reference, kind }: { tier: Tier; reference?: Tier; kind: "community" | "you" }) {
  const t = useTranslations("albums.tiers");
  if (!reference) {
    return <span className="text-[11px] text-muted-foreground">{t("newAlbum")}</span>;
  }
  const delta = tierDelta(tier, reference);
  if (delta === 0) {
    return (
      <span className="flex items-center text-[11px] text-muted-foreground" aria-label={t(kind === "community" ? "sameAsCommunity" : "sameAsYou")}>
        <Equal className="h-3 w-3" strokeWidth={2.25} aria-hidden="true" />
      </span>
    );
  }
  const up = delta > 0;
  const Arrow = up ? ArrowUp : ArrowDown;
  const label = t(
    kind === "community" ? (up ? "aboveCommunity" : "belowCommunity") : up ? "aboveYou" : "belowYou",
    { count: Math.abs(delta) }
  );
  return (
    <span
      className={`flex items-center gap-0.5 text-[11px] font-bold ${up ? "text-success" : "text-primary"}`}
      aria-label={label}
      title={label}
    >
      <Arrow className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
      {Math.abs(delta)}
    </span>
  );
}

function Agreement({
  placements,
  reference,
  label,
}: {
  placements: TierPlacement[];
  reference: Map<string, Tier>;
  label: (same: number, total: number) => string;
}) {
  const common = placements.filter((p) => reference.has(p.id));
  if (common.length === 0) return null;
  const same = common.filter((p) => reference.get(p.id) === p.tier).length;
  return <p className="mb-3 text-xs text-muted-foreground">{label(same, common.length)}</p>;
}

function MyControls({
  artistId,
  saved,
  updatedAt,
  onAdjust,
  onReset,
}: {
  artistId: string;
  saved: boolean;
  updatedAt: string | null;
  onAdjust: () => void;
  onReset: () => void;
}) {
  const t = useTranslations("albums.tiers");
  const intlLocale = useIntlLocale();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const handleReset = () => {
    setError(null);
    startTransition(async () => {
      const result = await resetArtistTierList(artistId);
      if (!result.success) {
        setError(result.error ?? null);
        return;
      }
      setConfirming(false);
      onReset();
    });
  };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <p className="mr-auto text-xs text-muted-foreground">
        {saved && updatedAt
          ? t("adjustedOn", { date: new Date(updatedAt).toLocaleDateString(intlLocale, { day: "numeric", month: "long" }) })
          : t("followsRatings")}
      </p>
      {confirming ? (
        <>
          <span className="text-xs font-semibold">{t("resetConfirm")}</span>
          <button
            type="button"
            onClick={handleReset}
            disabled={pending}
            className="inline-flex min-h-[34px] items-center rounded-full bg-destructive px-3 text-xs font-bold text-destructive-foreground disabled:opacity-50"
          >
            {t("resetYes")}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={pending}
            className="inline-flex min-h-[34px] items-center rounded-full border border-border px-3 text-xs font-bold hover:bg-accent"
          >
            {t("cancel")}
          </button>
        </>
      ) : (
        <>
          {saved && (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="inline-flex min-h-[34px] items-center rounded-full px-3 text-xs font-bold text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              {t("reset")}
            </button>
          )}
          <button
            type="button"
            onClick={onAdjust}
            className="inline-flex min-h-[34px] items-center rounded-full bg-primary px-4 text-xs font-bold text-primary-foreground hover:opacity-90"
          >
            {t("adjust")}
          </button>
        </>
      )}
      {error && <p className="w-full text-xs text-destructive">{error}</p>}
    </div>
  );
}

// === Ajuster son classement ===

const containerId = (tier: Tier) => `tier:${tier}`;

/**
 * Ce qui est sous le pointeur d'abord (une pochette plutot que sa rangee),
 * sinon le plus proche. `closestCorners` seul ne trouvait jamais une
 * rangee vide : ses coins, a l'autre bout de l'ecran, perdaient toujours
 * contre les pochettes de la rangee de depart.
 */
const tierCollision: CollisionDetection = (args) => {
  const under = pointerWithin(args);
  if (under.length > 0) {
    const albums = under.filter((collision) => !String(collision.id).startsWith("tier:"));
    return albums.length > 0 ? albums : under;
  }
  return closestCorners(args);
};

function TierEditor({
  artist,
  initial,
  albumById,
  onCancel,
  onSaved,
}: {
  artist: CatalogArtist;
  initial: TierPlacement[];
  albumById: Map<string, CatalogAlbum>;
  onCancel: () => void;
  onSaved: (placements: TierPlacement[]) => void;
}) {
  const t = useTranslations("albums.tiers");
  const tc = useTranslations("common");
  const [groups, setGroups] = useState<TierGroups>(() => groupPlacements(initial));
  const [selected, setSelected] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const findTier = (id: string): Tier | undefined => {
    if (id.startsWith("tier:")) return id.slice(5) as Tier;
    return TIERS.find((tier) => groups[tier].includes(id));
  };

  const handleDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    setSelected(null);
  };

  // Changer de rangee pendant le glisser : l'album suit le pointeur.
  const handleDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const from = findTier(String(active.id));
    const to = findTier(String(over.id));
    if (!from || !to || from === to) return;
    setGroups((prev) => {
      const id = String(active.id);
      const target = prev[to];
      const overIndex = target.indexOf(String(over.id));
      const index = overIndex >= 0 ? overIndex : target.length;
      return {
        ...prev,
        [from]: prev[from].filter((item) => item !== id),
        [to]: [...target.slice(0, index), id, ...target.slice(index)],
      };
    });
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over) return;
    const tier = findTier(String(active.id));
    if (!tier || tier !== findTier(String(over.id))) return;
    setGroups((prev) => {
      const from = prev[tier].indexOf(String(active.id));
      const to = prev[tier].indexOf(String(over.id));
      if (from < 0 || to < 0 || from === to) return prev;
      return { ...prev, [tier]: arrayMove(prev[tier], from, to) };
    });
  };

  // Sans glisser : toucher une pochette, puis choisir son tier ou sa place.
  const moveTo = (tier: Tier) => {
    if (!selected) return;
    setGroups((prev) => {
      const from = findTier(selected);
      if (!from || from === tier) return prev;
      return { ...prev, [from]: prev[from].filter((id) => id !== selected), [tier]: [...prev[tier], selected] };
    });
  };
  const shift = (step: -1 | 1) => {
    if (!selected) return;
    const tier = findTier(selected);
    if (!tier) return;
    setGroups((prev) => {
      const from = prev[tier].indexOf(selected);
      const to = from + step;
      if (to < 0 || to >= prev[tier].length) return prev;
      return { ...prev, [tier]: arrayMove(prev[tier], from, to) };
    });
  };

  const handleSave = () => {
    setError(null);
    const placements = flattenGroups(groups);
    startTransition(async () => {
      const result = await saveArtistTierList({
        artist: { id: artist.id, name: artist.name, picture_url: artist.images[0]?.url ?? null },
        placements,
      });
      if (!result.success) {
        setError(result.error ?? null);
        return;
      }
      onSaved(placements);
    });
  };

  const selectedTier = selected ? findTier(selected) : undefined;
  const selectedAlbum = selected ? albumById.get(selected) : undefined;
  const activeAlbum = activeId ? albumById.get(activeId) : undefined;

  return (
    <div>
      <p className="mb-3 text-xs text-muted-foreground">{t("editHint")}</p>

      <DndContext
        sensors={sensors}
        collisionDetection={tierCollision}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <div className="flex flex-col gap-1.5">
          {TIERS.map((tier) => (
            <EditableRow key={tier} tier={tier} ids={groups[tier]}>
              {groups[tier].map((id) => (
                <SortableAlbum
                  key={id}
                  id={id}
                  album={albumById.get(id)}
                  selected={selected === id}
                  onSelect={() => setSelected((current) => (current === id ? null : id))}
                />
              ))}
            </EditableRow>
          ))}
        </div>
        <DragOverlay>
          {activeId ? <Cover src={activeAlbum?.images[0]?.url} alt="" className={`${tileSize} rounded shadow-lg`} /> : null}
        </DragOverlay>
      </DndContext>

      {selected && selectedTier && (
        <div className="mt-3 rounded-xl border border-border p-3" role="group" aria-label={t("selected", { name: selectedAlbum?.name ?? "" })}>
          <p className="mb-2 truncate text-xs font-semibold">{selectedAlbum?.name}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {TIERS.map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => moveTo(tier)}
                aria-label={t("moveTo", { tier })}
                aria-pressed={tier === selectedTier}
                className={`flex h-9 w-9 items-center justify-center rounded-md font-display text-base font-extrabold ${TIER_STYLE[tier]} ${
                  tier === selectedTier ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : "opacity-80 hover:opacity-100"
                }`}
              >
                {tier}
              </button>
            ))}
            <span className="mx-1 h-6 w-px bg-border" aria-hidden="true" />
            <button
              type="button"
              onClick={() => shift(-1)}
              aria-label={t("moveBefore")}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border hover:bg-accent"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => shift(1)}
              aria-label={t("moveAfter")}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-border hover:bg-accent"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <p className="mr-auto text-xs text-muted-foreground">{t("visibleToFriends")}</p>
        <button
          type="button"
          onClick={onCancel}
          disabled={pending}
          className="inline-flex min-h-[34px] items-center rounded-full border border-border px-3 text-xs font-bold hover:bg-accent"
        >
          {t("cancel")}
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={pending}
          className="inline-flex min-h-[34px] items-center rounded-full bg-primary px-4 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {pending ? tc("saving") : t("save")}
        </button>
        {error && <p className="w-full text-right text-xs text-destructive">{error}</p>}
      </div>
    </div>
  );
}

function EditableRow({ tier, ids, children }: { tier: Tier; ids: string[]; children: React.ReactNode }) {
  const t = useTranslations("albums.tiers");
  const { setNodeRef, isOver } = useDroppable({ id: containerId(tier) });
  return (
    <div className="flex min-h-[72px] gap-2">
      <TierLabel tier={tier} />
      <SortableContext id={containerId(tier)} items={ids} strategy={rectSortingStrategy}>
        <div
          ref={setNodeRef}
          className={`flex min-w-0 flex-1 flex-wrap items-center gap-2 rounded-md p-1.5 transition-colors ${
            isOver ? "bg-accent" : "bg-muted/40"
          }`}
        >
          {ids.length === 0 && <span className="px-1 text-xs text-muted-foreground/70">{t("dropHere")}</span>}
          {children}
        </div>
      </SortableContext>
    </div>
  );
}

function SortableAlbum({
  id,
  album,
  selected,
  onSelect,
}: {
  id: string;
  album?: CatalogAlbum;
  selected: boolean;
  onSelect: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <button
      {...attributes}
      {...listeners}
      ref={setNodeRef}
      type="button"
      onClick={onSelect}
      title={album?.name}
      aria-label={album?.name}
      aria-pressed={selected}
      style={{ transform: CSS.Transform.toString(transform), transition, touchAction: "manipulation" }}
      className={`relative cursor-grab rounded active:cursor-grabbing ${isDragging ? "opacity-30" : ""} ${
        selected ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : ""
      }`}
    >
      <Cover src={album?.images[0]?.url} alt="" className={`${tileSize} rounded`} />
    </button>
  );
}
