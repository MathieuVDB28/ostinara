"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Maximize2, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { ProUpsell } from "@/components/subscription/pro-upsell";
import {
  addSheet,
  listSheets,
  readSheetFile,
  removeSheet,
  renameSheet,
  SHEET_MAX_BYTES,
  SHEET_NAME_MAX,
  SHEETS_PER_SONG,
  type SheetSong,
  type SongSheet,
} from "@/lib/offline/song-sheets";
import { openPdf, type PDFDocumentProxy } from "@/lib/pdf";
import { createClient } from "@/lib/supabase/client";
import { SheetFullscreen } from "./sheet-fullscreen";
import { SheetPage } from "./sheet-page";

const PILL =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-semibold transition-colors hover:bg-accent disabled:opacity-50";

type SheetError = "wrongType" | "tooLarge" | "unreadable" | "deviceFull" | "saveFailed" | "missing";

interface SongSheetsProps extends SheetSong {
  isPro: boolean;
  /**
   * Version hors ligne : le compte vient de la copie (sans reseau, une session
   * expiree ne se renouvelle pas), et on lit sans rien modifier.
   */
  offline?: { userId: string; heading: string };
}

/**
 * Les partitions PDF d'un morceau : gardees sur l'appareil, vues par soi seul.
 * En ajouter est Pro et Band ; celles deja la restent lisibles apres un retour
 * en Free. A remonter a chaque morceau (`key`).
 */
export function SongSheets({ songId, title, artist, isPro, offline }: SongSheetsProps) {
  const t = useTranslations("sheets");
  const [userId, setUserId] = useState<string | null>(null);
  const [sheets, setSheets] = useState<SongSheet[]>([]);
  const [ready, setReady] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SheetError | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const offlineUserId = offline?.userId;
  const selected = sheets.find((sheet) => sheet.id === selectedId) ?? null;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // La session du navigateur, pas le serveur : les partitions s'ouvrent sans reseau.
      const id = offlineUserId ?? (await createClient().auth.getSession()).data.session?.user.id ?? null;
      const mine = id ? await listSheets(id, { songId, title, artist }) : [];
      if (cancelled) return;
      setUserId(id);
      setSheets(mine);
      setSelectedId(mine[0]?.id ?? null);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [songId, title, artist, offlineUserId]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    let opened: PDFDocumentProxy | null = null;
    (async () => {
      const file = await readSheetFile(selectedId);
      if (cancelled) return;
      if (!file) return setError("missing");
      try {
        opened = await openPdf(file);
        if (cancelled) void opened.destroy();
        else setDoc(opened);
      } catch (cause) {
        console.error("Error opening sheet:", cause);
        if (!cancelled) setError("unreadable");
      }
    })();
    return () => {
      cancelled = true;
      setDoc(null);
      setPage(1);
      setFullscreen(false);
      void opened?.destroy();
    };
  }, [selectedId]);

  const select = (id: string | null) => {
    setError(null);
    setRenaming(null);
    setConfirming(false);
    setSelectedId(id);
  };

  const add = async (file: File | undefined) => {
    if (!file || !userId) return;
    setError(null);
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return setError("wrongType");
    if (file.size > SHEET_MAX_BYTES) return setError("tooLarge");
    setBusy(true);
    try {
      let pages: number;
      try {
        // On l'ouvre avant de le garder : un fichier illisible ne prend pas de place.
        const opened = await openPdf(file);
        pages = opened.numPages;
        void opened.destroy();
      } catch {
        return setError("unreadable");
      }
      try {
        const name = file.name.replace(/\.pdf$/i, "") || t("defaultName");
        const sheet = await addSheet(userId, { songId, title, artist }, { name, pages, file });
        setSheets((old) => [...old, sheet]);
        select(sheet.id);
      } catch (cause) {
        console.error("Error keeping sheet:", cause);
        setError("deviceFull");
      }
    } finally {
      setBusy(false);
    }
  };

  const rename = async () => {
    if (!selected || !renaming?.trim()) return;
    try {
      const next = await renameSheet(selected, renaming);
      setSheets((old) => old.map((sheet) => (sheet.id === next.id ? next : sheet)));
      setRenaming(null);
    } catch {
      setError("saveFailed");
    }
  };

  const remove = async () => {
    if (!selected) return;
    try {
      await removeSheet(selected.id);
      const left = sheets.filter((sheet) => sheet.id !== selected.id);
      setSheets(left);
      select(left[0]?.id ?? null);
    } catch {
      setError("saveFailed");
    }
  };

  // Hors ligne, un morceau sans partition n'en parle pas.
  if (offline && sheets.length === 0) return null;
  if (!ready) return <p className="py-2 text-sm text-muted-foreground">{t("loading")}</p>;

  return (
    <div className="space-y-3">
      {offline && <h2 className="font-display text-2xl font-extrabold uppercase leading-none">{offline.heading}</h2>}
      {sheets.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {sheets.map((sheet) => (
            <button
              key={sheet.id}
              type="button"
              aria-pressed={sheet.id === selectedId}
              onClick={() => sheet.id !== selectedId && select(sheet.id)}
              className={`${PILL} max-w-full ${sheet.id === selectedId ? "border-primary bg-accent" : ""}`}
            >
              <span className="truncate">{sheet.name}</span>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <>
          {renaming !== null ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void rename();
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                autoFocus
                aria-label={t("name")}
                value={renaming}
                maxLength={SHEET_NAME_MAX}
                onChange={(event) => setRenaming(event.target.value)}
                className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-base"
              />
              <button type="submit" disabled={!renaming.trim()} className={PILL}>
                {t("save")}
              </button>
              <button type="button" onClick={() => setRenaming(null)} className={PILL}>
                {t("cancel")}
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-1">
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">{selected.name}</p>
              {!offline && (<>
              <button
                type="button"
                onClick={() => setRenaming(selected.name)}
                aria-label={t("rename")}
                title={t("rename")}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-accent"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setConfirming(true)}
                aria-label={t("remove")}
                title={t("remove")}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-accent"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
              </>)}
            </div>
          )}

          {confirming && (
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 basis-48 text-sm text-destructive">{t("removeConfirm")}</p>
              <button type="button" onClick={remove} className={`${PILL} text-destructive`}>
                {t("remove")}
              </button>
              <button type="button" onClick={() => setConfirming(false)} className={PILL}>
                {t("cancel")}
              </button>
            </div>
          )}

          {doc ? (
            <>
              <button
                type="button"
                onClick={() => setFullscreen(true)}
                aria-label={t("fullscreen")}
                className="block w-full overflow-hidden rounded-xl border border-border bg-white"
              >
                <SheetPage
                  doc={doc}
                  page={page}
                  fit="width"
                  label={t("pageOf", { page, pages: doc.numPages })}
                  onError={() => setError("unreadable")}
                />
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage(page - 1)}
                  disabled={page <= 1}
                  aria-label={t("previous")}
                  className={PILL}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <span aria-live="polite" className="tabular min-w-14 text-center text-sm">
                  {page} / {doc.numPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage(page + 1)}
                  disabled={page >= doc.numPages}
                  aria-label={t("next")}
                  className={PILL}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => setFullscreen(true)} className={`${PILL} ml-auto`}>
                  <Maximize2 className="h-4 w-4" aria-hidden="true" />
                  {t("fullscreen")}
                </button>
              </div>
            </>
          ) : (
            !error && <p className="text-sm text-muted-foreground">{t("loading")}</p>
          )}
        </>
      )}

      {offline ? null : isPro ? (
        sheets.length < SHEETS_PER_SONG ? (
          <div>
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              tabIndex={-1}
              aria-label={t("add")}
              onChange={(event) => {
                void add(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <button type="button" disabled={busy || !userId} onClick={() => inputRef.current?.click()} className={PILL}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              {busy ? t("adding") : t("add")}
            </button>
            <p className="mt-2 text-xs text-muted-foreground">{t("hint")}</p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{t("full", { count: SHEETS_PER_SONG })}</p>
        )
      ) : (
        <ProUpsell source="sheets" compact feature={t("upsell")} description="" />
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {t(`errors.${error}`)}
        </p>
      )}

      {fullscreen && doc && selected && (
        <SheetFullscreen
          doc={doc}
          name={selected.name}
          page={page}
          onPage={setPage}
          onClose={() => setFullscreen(false)}
          onError={() => {
            setFullscreen(false);
            setError("unreadable");
          }}
        />
      )}
    </div>
  );
}
