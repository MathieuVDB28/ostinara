"use client";

import { useMyInstruments } from "@/components/providers/instruments-provider";
import { gearTypesFor } from "@/lib/instruments";
import { useState, useMemo, useCallback } from "react";
import { useTranslations } from "next-intl";
import type {
  GearItem,
  GearType,
  GearCondition,
  GearSetupWithItems,
  GearWishlistItem,
  GearPriority,
  UserPlan,
} from "@/types";
import {
  getGearItems,
  getGearSetups,
  createGearSetup,
  deleteGearSetup,
  removeGearFromSetup,
  getGearWishlist,
  addToGearWishlist,
  removeFromGearWishlist,
} from "@/lib/actions/gear";
import { GearCard } from "@/components/gear/gear-card";
import { AddGearModal } from "@/components/gear/add-gear-modal";
import { GearDetailModal } from "@/components/gear/gear-detail-modal";
import { GearSetupCard } from "@/components/gear/gear-setup-card";
import { GearWishlistCard } from "@/components/gear/gear-wishlist-card";
import { AudienceField, type Audience } from "@/components/ui/audience-field";
import { ProUpsell } from "@/components/subscription/pro-upsell";
import { PLANS } from "@/lib/stripe/config";
import { Icon } from "@/components/ui/icon";

interface GearViewProps {
  initialGearItems: GearItem[];
  initialGearSetups: GearSetupWithItems[];
  initialWishlistItems: GearWishlistItem[];
  userPlan: UserPlan;
  /** Materiel a ouvrir a l'arrivee — lien profond de la recherche globale. */
  initialGearId?: string;
}


const SORT_VALUES = ["date_desc", "date_asc", "brand_asc", "type"] as const;

const CONDITION_VALUES: (GearCondition | "all")[] = ["all", "mint", "excellent", "good", "fair", "poor"];

type MainTab = "gear" | "setups" | "wishlist";
type SortBy = "date_desc" | "date_asc" | "brand_asc" | "type";

export function GearView({
  initialGearItems,
  initialGearSetups,
  initialWishlistItems,
  userPlan,
  initialGearId,
}: GearViewProps) {
  const t = useTranslations("gear.view");
  const tc = useTranslations("common");
  const te = useTranslations("enums");
  const tw = useTranslations("gear.wishlist");
  const SORT_OPTIONS = SORT_VALUES.map((value) => ({ value, label: t(`sort.${value}`) }));
  // « Mauvais » et non « Usé » ici : le filtre lit l'etat comme une echelle.
  const CONDITION_OPTIONS = CONDITION_VALUES.map((value) => ({
    value,
    label: value === "all" ? t("conditionAll") : value === "poor" ? t("conditionPoor") : te(`gearCondition.${value}`),
  }));
  // Les types de matos, ceux de mes instruments d'abord.
  const myInstruments = useMyInstruments();
  const GEAR_TYPES: { value: GearType | "all"; label: string }[] = [
    { value: "all", label: t("all") },
    ...gearTypesFor(myInstruments.instruments.map((i) => i.instrument)).map((value) => ({
      value,
      label: te(`gearType.${value}`),
    })),
  ];

  // Le type propose par defaut dans la wishlist : le premier de mes instruments.
  const defaultWishlistType = GEAR_TYPES[1].value as GearType;

  // --- Tab state ---
  const [mainTab, setMainTab] = useState<MainTab>("gear");

  // --- Data state ---
  const [gearItems, setGearItems] = useState<GearItem[]>(initialGearItems);
  const [gearSetups, setGearSetups] = useState<GearSetupWithItems[]>(initialGearSetups);
  const [wishlistItems, setWishlistItems] = useState<GearWishlistItem[]>(initialWishlistItems);

  // --- Filter / search state (Mon Matos) ---
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<GearType | "all">("all");
  const [conditionFilter, setConditionFilter] = useState<GearCondition | "all">("all");
  const [activeOnlyFilter, setActiveOnlyFilter] = useState(false);
  const [sortBy, setSortBy] = useState<SortBy>("date_desc");
  const [showFilters, setShowFilters] = useState(false);

  // --- Modal state ---
  const [showAddModal, setShowAddModal] = useState(false);
  // Arrivee depuis la recherche globale : la fiche du materiel s'ouvre des
  // le premier rendu.
  const [selectedGear, setSelectedGear] = useState<GearItem | null>(
    () => initialGearItems.find((item) => item.id === initialGearId) ?? null
  );

  // --- Setup creation state ---
  const [showSetupForm, setShowSetupForm] = useState(false);
  const [setupName, setSetupName] = useState("");
  const [setupDescription, setSetupDescription] = useState("");
  const [isCreatingSetup, setIsCreatingSetup] = useState(false);

  // --- Wishlist addition state ---
  const [showWishlistForm, setShowWishlistForm] = useState(false);
  const [wishlistBrand, setWishlistBrand] = useState("");
  const [wishlistModel, setWishlistModel] = useState("");
  const [wishlistType, setWishlistType] = useState<GearType>(defaultWishlistType);
  const [wishlistPriority, setWishlistPriority] = useState<GearPriority>("medium");
  const [wishlistEstimatedPrice, setWishlistEstimatedPrice] = useState("");
  const [wishlistNotes, setWishlistNotes] = useState("");
  const [wishlistUrl, setWishlistUrl] = useState("");
  // « Public » suit le profil : amis seulement sur un profil prive.
  const [wishlistVisibility, setWishlistVisibility] = useState<Audience>("public");
  const [isAddingWishlist, setIsAddingWishlist] = useState(false);

  // --- Plan limits ---
  const isFree = userPlan === "free";
  const GEAR_LIMIT_FREE = PLANS.free.limits!.gear;
  const SETUP_LIMIT_FREE = PLANS.free.limits!.gearSetups;
  const WISHLIST_LIMIT_FREE = PLANS.free.limits!.gearWishlist;
  const canAddGear = !isFree || gearItems.length < GEAR_LIMIT_FREE;
  const canAddSetup = !isFree || gearSetups.length < SETUP_LIMIT_FREE;
  const canAddWishlist = !isFree || wishlistItems.length < WISHLIST_LIMIT_FREE;

  // --- Refresh functions ---
  const refreshGear = useCallback(async () => {
    setGearItems(await getGearItems());
  }, []);

  const refreshSetups = useCallback(async () => {
    setGearSetups(await getGearSetups());
  }, []);

  const refreshWishlist = useCallback(async () => {
    setWishlistItems(await getGearWishlist());
  }, []);

  // --- Filtering and sorting (Mon Matos) ---
  const filteredGearItems = useMemo(() => {
    let items = [...gearItems];

    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      items = items.filter(
        (item) =>
          item.brand?.toLowerCase().includes(q) ||
          item.model?.toLowerCase().includes(q)
      );
    }

    // Type filter
    if (typeFilter !== "all") {
      items = items.filter((item) => item.type === typeFilter);
    }

    // Condition filter
    if (conditionFilter !== "all") {
      items = items.filter((item) => item.condition === conditionFilter);
    }

    // Active only filter
    if (activeOnlyFilter) {
      items = items.filter((item) => item.is_active);
    }

    // Sort
    switch (sortBy) {
      case "date_desc":
        items.sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        break;
      case "date_asc":
        items.sort(
          (a, b) =>
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );
        break;
      case "brand_asc":
        items.sort((a, b) =>
          (a.brand || "").localeCompare(b.brand || "", "fr")
        );
        break;
      case "type":
        items.sort((a, b) =>
          (a.type || "").localeCompare(b.type || "", "fr")
        );
        break;
    }

    return items;
  }, [gearItems, searchQuery, typeFilter, conditionFilter, activeOnlyFilter, sortBy]);

  // --- Handlers ---
  const handleGearAdded = useCallback(async () => {
    setShowAddModal(false);
    await refreshGear();
  }, [refreshGear]);

  const handleGearUpdated = useCallback(async () => {
    setSelectedGear(null);
    await refreshGear();
  }, [refreshGear]);

  const handleGearDeleted = useCallback(async () => {
    setSelectedGear(null);
    await refreshGear();
  }, [refreshGear]);

  const handleCreateSetup = useCallback(async () => {
    if (!setupName.trim()) return;
    setIsCreatingSetup(true);
    try {
      await createGearSetup({
        name: setupName.trim(),
        description: setupDescription.trim() || undefined,
      });
      setSetupName("");
      setSetupDescription("");
      setShowSetupForm(false);
      await refreshSetups();
    } finally {
      setIsCreatingSetup(false);
    }
  }, [setupName, setupDescription, refreshSetups]);

  const handleDeleteSetup = useCallback(
    async (setupId: string) => {
      await deleteGearSetup(setupId);
      await refreshSetups();
    },
    [refreshSetups]
  );

  const handleAddWishlistItem = useCallback(async () => {
    if (!wishlistBrand.trim() || !wishlistModel.trim()) return;
    setIsAddingWishlist(true);
    try {
      await addToGearWishlist({
        brand: wishlistBrand.trim(),
        model: wishlistModel.trim(),
        type: wishlistType,
        priority: wishlistPriority,
        estimated_price: wishlistEstimatedPrice
          ? parseFloat(wishlistEstimatedPrice)
          : undefined,
        notes: wishlistNotes.trim() || undefined,
        url: wishlistUrl.trim() || undefined,
        visibility: wishlistVisibility,
      });
      setWishlistBrand("");
      setWishlistModel("");
      setWishlistType(defaultWishlistType);
      setWishlistPriority("medium");
      setWishlistEstimatedPrice("");
      setWishlistNotes("");
      setWishlistUrl("");
      setWishlistVisibility("public");
      setShowWishlistForm(false);
      await refreshWishlist();
    } finally {
      setIsAddingWishlist(false);
    }
  }, [
    wishlistBrand,
    wishlistModel,
    wishlistType,
    wishlistPriority,
    wishlistEstimatedPrice,
    wishlistNotes,
    wishlistUrl,
    wishlistVisibility,
    refreshWishlist,
    defaultWishlistType,
  ]);

  const handleRemoveWishlistItem = useCallback(
    async (itemId: string) => {
      await removeFromGearWishlist(itemId);
      await refreshWishlist();
    },
    [refreshWishlist]
  );

  // --- Tab config ---
  const tabs: { key: MainTab; label: string; count: number; icon: React.ReactNode }[] = [
    {
      key: "gear",
      label: t("tabs.gear"),
      count: gearItems.length,
      icon: (
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11.5 2l1 2.5L14 6l-1.5 1.5L14 9l-2 1-1 3.5c-.3 1-.8 2-1.8 2.8-1.5 1.2-2.5 2.2-2.5 3.7a3 3 0 006 0c0-1-.3-1.7-.7-2.3" />
          <circle cx="10.5" cy="18" r="1" />
          <path d="M14 6l3-3" />
          <path d="M15.5 2.5l2 2" />
        </svg>
      ),
    },
    {
      key: "setups",
      label: t("tabs.setups"),
      count: gearSetups.length,
      icon: <Icon name="settings" className="h-4 w-4" />,
    },
    {
      key: "wishlist",
      label: t("tabs.wishlist"),
      count: wishlistItems.length,
      icon: <Icon name="favorite" className="h-4 w-4" />,
    },
  ];

  return (
    /*
      Le titre « Mon Matos » et son sous-titre repetaient l'onglet du profil
      juste au-dessus ; les marges propres doublaient celles de la page.
    */
    <div className="max-w-3xl space-y-5">

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setMainTab(tab.key)}
            aria-pressed={mainTab === tab.key}
            className={`flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold transition-colors [&_svg]:h-3.5 [&_svg]:w-3.5 ${
              mainTab === tab.key
                ? "bg-secondary text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            <span
              className="tabular opacity-70"
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* ========== Mon Matos Tab ========== */}
      {mainTab === "gear" && (
        <div className="space-y-4">
          {/* Search + Filter bar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Icon name="search" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder={t("search")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-border/50 bg-card py-2.5 pl-10 pr-4 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  aria-label={t("clearSearch")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <Icon name="close" className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowFilters(!showFilters)}
                className={`flex items-center gap-2 rounded-xl border border-border/50 px-3 py-2.5 text-sm font-medium transition-colors ${
                  showFilters || typeFilter !== "all" || conditionFilter !== "all" || activeOnlyFilter
                    ? "border-primary bg-primary/10 text-primary"
                    : "bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon name="tune" className="h-4 w-4" />
                <span className="hidden sm:inline">{t("filters")}</span>
              </button>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortBy)}
                className="appearance-none rounded-xl border border-border/50 bg-card py-2.5 pl-3 pr-8 text-sm text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {canAddGear ? (
                <button
                  onClick={() => setShowAddModal(true)}
                  className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  <Icon name="add" className="h-4 w-4" />
                  <span className="hidden sm:inline">{t("add")}</span>
                </button>
              ) : (
                <ProUpsell source="gear"
                  feature={t("upsellGear")}
                  description={t("upsellGearHint")}
                  compact
                />
              )}
            </div>
          </div>

          {/* Expanded filters */}
          {showFilters && (
            <div className="rounded-xl border border-border/50 bg-card p-4 space-y-4">
              <div className="flex flex-wrap gap-4">
                {/* Type filter */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    {t("type")}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {GEAR_TYPES.map((type) => (
                      <button
                        key={type.value}
                        onClick={() => setTypeFilter(type.value)}
                        className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                          typeFilter === type.value
                            ? "bg-primary text-primary-foreground"
                            : "bg-accent text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {type.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Condition filter */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    {t("condition")}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CONDITION_OPTIONS.map((cond) => (
                      <button
                        key={cond.value}
                        onClick={() => setConditionFilter(cond.value)}
                        className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                          conditionFilter === cond.value
                            ? "bg-primary text-primary-foreground"
                            : "bg-accent text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {cond.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Active only toggle */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    {t("status")}
                  </label>
                  <button
                    onClick={() => setActiveOnlyFilter(!activeOnlyFilter)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      activeOnlyFilter
                        ? "bg-primary text-primary-foreground"
                        : "bg-accent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t("inUse")}
                  </button>
                </div>
              </div>

              {/* Clear filters */}
              {(typeFilter !== "all" || conditionFilter !== "all" || activeOnlyFilter) && (
                <button
                  onClick={() => {
                    setTypeFilter("all");
                    setConditionFilter("all");
                    setActiveOnlyFilter(false);
                  }}
                  className="text-xs text-primary hover:underline"
                >
                  {t("resetFilters")}
                </button>
              )}
            </div>
          )}

          {/* Gear items list */}
          {filteredGearItems.length > 0 ? (
            <div className="border-t border-border">
              {filteredGearItems.map((item) => (
                <GearCard
                  key={item.id}
                  gear={item}
                  onClick={() => setSelectedGear(item)}
                />
              ))}
            </div>
          ) : gearItems.length > 0 ? (
            // Has items but filters hide them
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Icon name="search" className="h-12 w-12 text-muted-foreground/40 mb-4" />
              <h3 className="text-lg font-semibold">{t("noResult")}</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                {t("noResultHint")}
              </p>
              <button
                onClick={() => {
                  setSearchQuery("");
                  setTypeFilter("all");
                  setConditionFilter("all");
                  setActiveOnlyFilter(false);
                }}
                className="mt-4 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                {t("resetFilters")}
              </button>
            </div>
          ) : (
            // Empty state
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <svg className="mb-4 h-12 w-12 text-muted-foreground/40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11.5 2l1 2.5L14 6l-1.5 1.5L14 9l-2 1-1 3.5c-.3 1-.8 2-1.8 2.8-1.5 1.2-2.5 2.2-2.5 3.7a3 3 0 006 0c0-1-.3-1.7-.7-2.3" />
                <circle cx="10.5" cy="18" r="1" />
                <path d="M14 6l3-3" />
                <path d="M15.5 2.5l2 2" />
              </svg>
              <h3 className="text-lg font-semibold">{t("none")}</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                {t("noneHint")}
              </p>
              {canAddGear ? (
                <button
                  onClick={() => setShowAddModal(true)}
                  className="mt-4 flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <Icon name="add" className="h-4 w-4" />
                  {t("addFirst")}
                </button>
              ) : (
                <div className="mt-4">
                  <ProUpsell source="gear"
                    feature={t("upsellGear")}
                    description={t("upsellGearHint")}
                  />
                </div>
              )}
            </div>
          )}

          {/* Plan limit info for free users */}
          {isFree && gearItems.length > 0 && (
            <p className="text-center text-xs text-muted-foreground">
              {t("gearUsage", { count: gearItems.length, limit: GEAR_LIMIT_FREE })}
            </p>
          )}
        </div>
      )}

      {/* ========== Setups Tab ========== */}
      {mainTab === "setups" && (
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              {t("setupsIntro")}
            </p>
            {canAddSetup ? (
              <button
                onClick={() => setShowSetupForm(!showSetupForm)}
                className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <Icon name="add" className="h-4 w-4" />
                <span className="hidden sm:inline">{t("createSetup")}</span>
              </button>
            ) : (
              <ProUpsell source="setups"
                feature={t("upsellSetups")}
                description={t("upsellSetupsHint")}
                compact
              />
            )}
          </div>

          {/* Inline setup creation form */}
          {showSetupForm && (
            <div className="rounded-xl border border-border/50 bg-card p-4 space-y-3">
              <h3 className="text-sm font-semibold">{t("newSetup")}</h3>
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder={t("setupName")}
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  className="w-full rounded-xl border border-border/50 bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <textarea
                  placeholder={t("descriptionOptional")}
                  value={setupDescription}
                  onChange={(e) => setSetupDescription(e.target.value)}
                  rows={2}
                  className="w-full resize-none rounded-xl border border-border/50 bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => {
                    setShowSetupForm(false);
                    setSetupName("");
                    setSetupDescription("");
                  }}
                  className="rounded-xl px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                  {tc("cancel")}
                </button>
                <button
                  onClick={handleCreateSetup}
                  disabled={!setupName.trim() || isCreatingSetup}
                  className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {isCreatingSetup ? t("creating") : t("create")}
                </button>
              </div>
            </div>
          )}

          {/* Setups list */}
          {gearSetups.length > 0 ? (
            <div className="border-t border-border">
              {gearSetups.map((setup) => (
                <GearSetupCard
                  key={setup.id}
                  setup={setup}
                  onEdit={async () => {
                    // Edit is handled via the card's own UI;
                    // trigger update then refresh
                    await refreshSetups();
                  }}
                  onDelete={() => handleDeleteSetup(setup.id)}
                  onRemoveItem={async (gearId) => {
                    await removeGearFromSetup(setup.id, gearId);
                    await refreshSetups();
                  }}
                />
              ))}
            </div>
          ) : (
            // Empty state
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Icon name="layers" className="h-12 w-12 text-muted-foreground/40 mb-4" />
              <h3 className="text-lg font-semibold">{t("noSetup")}</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                {t("noSetupHint")}
              </p>
              {canAddSetup ? (
                <button
                  onClick={() => setShowSetupForm(true)}
                  className="mt-4 flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <Icon name="add" className="h-4 w-4" />
                  {t("createFirstSetup")}
                </button>
              ) : (
                <div className="mt-4">
                  <ProUpsell source="setups"
                    feature={t("upsellSetups")}
                    description={t("upsellSetupsHint")}
                  />
                </div>
              )}
            </div>
          )}

          {/* Plan limit info */}
          {isFree && gearSetups.length > 0 && (
            <p className="text-center text-xs text-muted-foreground">
              {t("setupsUsage", { count: gearSetups.length, limit: SETUP_LIMIT_FREE })}
            </p>
          )}
        </div>
      )}

      {/* ========== Wishlist Tab ========== */}
      {mainTab === "wishlist" && (
        <div className="space-y-4">
          {/* Header */}
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              {t("wishlistIntro")}
            </p>
            {canAddWishlist ? (
              <button
                onClick={() => setShowWishlistForm(!showWishlistForm)}
                className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <Icon name="add" className="h-4 w-4" />
                <span className="hidden sm:inline">{t("add")}</span>
              </button>
            ) : (
              <ProUpsell source="gear_wishlist"
                feature={t("upsellWishlist")}
                description={t("upsellWishlistHint")}
                compact
              />
            )}
          </div>

          {/* Inline wishlist form */}
          {showWishlistForm && (
            <div className="rounded-xl border border-border/50 bg-card p-4 space-y-3">
              <h3 className="text-sm font-semibold">
                {t("addToWishlist")}
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder={t("brandRequired")}
                  value={wishlistBrand}
                  onChange={(e) => setWishlistBrand(e.target.value)}
                  className="rounded-xl border border-border/50 bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <input
                  type="text"
                  placeholder={t("modelRequired")}
                  value={wishlistModel}
                  onChange={(e) => setWishlistModel(e.target.value)}
                  className="rounded-xl border border-border/50 bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <select
                  value={wishlistType}
                  onChange={(e) => setWishlistType(e.target.value as GearType)}
                  className="w-full appearance-none rounded-xl border border-border/50 bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  {GEAR_TYPES.filter((option) => option.value !== "all").map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
                <select
                  value={wishlistPriority}
                  onChange={(e) =>
                    setWishlistPriority(e.target.value as GearPriority)
                  }
                  className="w-full appearance-none rounded-xl border border-border/50 bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="low">{t("priorityLow")}</option>
                  <option value="medium">{t("priorityMedium")}</option>
                  <option value="high">{t("priorityHigh")}</option>
                </select>
                <input
                  type="number"
                  placeholder={t("estimatedPrice")}
                  value={wishlistEstimatedPrice}
                  onChange={(e) => setWishlistEstimatedPrice(e.target.value)}
                  className="rounded-xl border border-border/50 bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <input
                  type="url"
                  placeholder={t("linkOptional")}
                  value={wishlistUrl}
                  onChange={(e) => setWishlistUrl(e.target.value)}
                  className="rounded-xl border border-border/50 bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <textarea
                placeholder={t("notesOptional")}
                value={wishlistNotes}
                onChange={(e) => setWishlistNotes(e.target.value)}
                rows={2}
                className="w-full resize-none rounded-xl border border-border/50 bg-background px-3 py-2.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <AudienceField
                value={wishlistVisibility}
                onChange={setWishlistVisibility}
                texts={{
                  friendsOnly: tw("friendsOnly"),
                  friendsOnlyHint: tw("friendsOnlyHint"),
                  publicHint: tw("publicHint"),
                  privateProfile: tw("privateProfile"),
                }}
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => {
                    setShowWishlistForm(false);
                    setWishlistBrand("");
                    setWishlistModel("");
                    setWishlistType(GEAR_TYPES[1].value as GearType);
                    setWishlistPriority("medium");
                    setWishlistEstimatedPrice("");
                    setWishlistNotes("");
                    setWishlistUrl("");
                    setWishlistVisibility("public");
                  }}
                  className="rounded-xl px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                  {tc("cancel")}
                </button>
                <button
                  onClick={handleAddWishlistItem}
                  disabled={
                    !wishlistBrand.trim() ||
                    !wishlistModel.trim() ||
                    isAddingWishlist
                  }
                  className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {isAddingWishlist ? t("adding") : t("add")}
                </button>
              </div>
            </div>
          )}

          {/* Wishlist items */}
          {wishlistItems.length > 0 ? (
            <div className="border-t border-border">
              {wishlistItems.map((item) => (
                <GearWishlistCard
                  key={item.id}
                  item={item}
                  onRemove={() => handleRemoveWishlistItem(item.id)}
                  onVisibilityChange={refreshWishlist}
                />
              ))}
            </div>
          ) : (
            // Empty state
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Icon name="shopping_bag" className="h-12 w-12 text-muted-foreground/40 mb-4" />
              <h3 className="text-lg font-semibold">{t("emptyWishlist")}</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                {t("emptyWishlistHint")}
              </p>
              {canAddWishlist ? (
                <button
                  onClick={() => setShowWishlistForm(true)}
                  className="mt-4 flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <Icon name="add" className="h-4 w-4" />
                  {t("addFirstWish")}
                </button>
              ) : (
                <div className="mt-4">
                  <ProUpsell source="gear_wishlist"
                    feature={t("upsellWishlist")}
                    description={t("upsellWishlistHint")}
                  />
                </div>
              )}
            </div>
          )}

          {/* Plan limit info */}
          {isFree && wishlistItems.length > 0 && (
            <p className="text-center text-xs text-muted-foreground">
              {t("wishlistUsage", { count: wishlistItems.length, limit: WISHLIST_LIMIT_FREE })}
            </p>
          )}
        </div>
      )}

      {/* ========== Modals ========== */}
      <AddGearModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSaved={handleGearAdded}
      />

      {selectedGear && (
        <GearDetailModal
          gear={selectedGear}
          isOpen={!!selectedGear}
          onClose={() => setSelectedGear(null)}
          onUpdated={handleGearUpdated}
          onDeleted={handleGearDeleted}
        />
      )}
    </div>
  );
}
