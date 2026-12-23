"use client";

import { useState, useEffect, useCallback } from "react";
import { useTranslations } from "next-intl";
import { CoverVisibilityField } from "./cover-visibility-field";
import { VideoUpload } from "./video-upload";
import { createCover, canUploadCover } from "@/lib/actions/covers";
import { getUpcomingRehearsalSetlists } from "@/lib/actions/rehearsals";
import { useNextSteps } from "@/components/next-steps/next-steps-provider";
import type { Song, CoverVisibility } from "@/types";
import { Icon } from "@/components/ui/icon";
import { pricingHref } from "@/lib/usage-features";
import { trackUsage } from "@/lib/usage";
import Link from "next/link";

interface AddCoverModalProps {
  song: Song;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  /** La cover a laquelle celle-ci repond, quand c'en est une. */
  replyToCoverId?: string;
  /** « Auteur · Morceau », affiche en tete pour dire a quoi l'on repond. */
  replyToLabel?: string;
}


export function AddCoverModal({
  song,
  isOpen,
  onClose,
  onSuccess,
  replyToCoverId,
  replyToLabel,
}: AddCoverModalProps) {
  const t = useTranslations("covers.add");
  const td = useTranslations("covers.detail");
  const tc = useTranslations("common");
  const nextSteps = useNextSteps();
  const [step, setStep] = useState<"upload" | "details">("upload");
  const [uploadedFile, setUploadedFile] = useState<{
    url: string;
    previewUrl: string;
    mediaType: "video" | "audio";
    fileSize: number;
  } | null>(null);
  // « Public » suit le profil : tout le monde, ou les amis sur un profil prive.
  const [visibility, setVisibility] = useState<CoverVisibility>("public");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const tl = useTranslations("plans.limitNotice");
  const [error, setError] = useState<string | null>(null);
  const [canUpload, setCanUpload] = useState<{ allowed: boolean; limit?: number; current?: number }>({ allowed: true });

  useEffect(() => {
    if (isOpen) {
      canUploadCover().then((status) => {
        setCanUpload(status);
        if (!status.allowed && status.limit) trackUsage("upsell_view", "covers");
      });
    }
  }, [isOpen]);

  const handleUploadComplete = (result: typeof uploadedFile) => {
    setUploadedFile(result);
    setStep("details");
    setError(null);
  };

  const handleSave = async () => {
    if (!uploadedFile) return;

    setSaving(true);
    setError(null);

    const result = await createCover({
      song_id: song.id,
      media_url: uploadedFile.url,
      media_type: uploadedFile.mediaType,
      file_size_bytes: uploadedFile.fileSize,
      visibility,
      description: description || undefined,
      reply_to_cover_id: replyToCoverId,
    });

    if (result.success) {
      onSuccess();
      handleClose();
      // Une cover enregistree est un morceau pret pour le groupe : si une
      // repete avec setlist arrive, on propose de l'y ajouter.
      getUpcomingRehearsalSetlists()
        .then((rehearsals) => {
          if (rehearsals.length > 0) nextSteps.show({ kind: "cover_posted", song, rehearsals });
        })
        .catch(console.error);
    } else {
      setError(result.error || tc("genericError"));
    }

    setSaving(false);
  };

  // L'apercu lit le fichier local : on le libere quand il ne sert plus.
  useEffect(() => {
    if (!uploadedFile) return;
    return () => URL.revokeObjectURL(uploadedFile.previewUrl);
  }, [uploadedFile]);

  const handleClose = useCallback(() => {
    setStep("upload");
    setUploadedFile(null);
    setVisibility("public");
    setDescription("");
    setError(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    if (isOpen) {
      document.addEventListener("keydown", handleEsc);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", handleEsc);
      document.body.style.overflow = "";
    };
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-background/80 backdrop-blur-sm"
        onClick={handleClose}
      />

      {/* Modal */}
      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-md">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="font-display text-3xl font-extrabold uppercase leading-none">
              {replyToCoverId
                ? t("reply")
                : step === "upload"
                  ? t("add")
                  : t("details")}
            </h2>
            <p className="text-sm text-muted-foreground">
              {song.title} - {song.artist}
            </p>
            {replyToLabel && (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Icon name="reply" className="h-[14px] w-[14px]" />
                {t("replyTo", { label: replyToLabel })}
              </p>
            )}
          </div>
          <button aria-label={tc("close")}
            onClick={handleClose}
            className="rounded-lg p-2 text-muted-foreground hover:bg-accent"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Limite pour les utilisateurs free */}
        {!canUpload.allowed ? (
          <div className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive mb-4">
            {canUpload.limit && canUpload.current !== undefined && (
              <p>{t("limit", { limit: canUpload.limit, current: canUpload.current })}</p>
            )}
            <Link
              href={pricingHref("covers")}
              onClick={() => trackUsage("upsell_click", "covers")}
              className="mt-2 inline-block font-semibold underline underline-offset-2">
              {tl("cta")}
            </Link>
          </div>
        ) : canUpload.limit && canUpload.current !== undefined && (
          <div className="mb-4 text-sm text-muted-foreground">
            {t("used", { current: canUpload.current, limit: canUpload.limit })}
          </div>
        )}

        {error && (
          <div className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive mb-4">
            {error}
          </div>
        )}

        {step === "upload" ? (
          <VideoUpload
            songId={song.id}
            onUploadComplete={handleUploadComplete}
            onError={setError}
            disabled={!canUpload.allowed}
          />
        ) : (
          <div className="space-y-4">
            {/* Aperçu vidéo */}
            {uploadedFile && uploadedFile.mediaType === "video" && (
              <video
                src={uploadedFile.previewUrl}
                controls
                className="w-full rounded-lg"
              />
            )}

            {uploadedFile && uploadedFile.mediaType === "audio" && (
              <div className="rounded-lg bg-muted p-4">
                <audio src={uploadedFile.previewUrl} controls className="w-full" />
              </div>
            )}

            {/* Visibilité */}
            <div>
              <label className="mb-2 block text-sm font-medium">{td("visibility")}</label>
              <CoverVisibilityField value={visibility} onChange={setVisibility} />
            </div>

            {/* Description */}
            <div>
              <label className="mb-1 block text-sm font-medium">{t("descriptionOptional")}</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={td("descriptionPlaceholder")}
                rows={3}
                className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm focus:border-primary"
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setStep("upload")}
                className="flex-1 rounded-lg border border-border py-2.5 font-medium transition-colors hover:bg-accent"
              >
                {tc("back")}
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 rounded-lg bg-primary py-2.5 font-medium text-primary-foreground transition-all hover:opacity-90 disabled:opacity-50"
              >
                {saving
                  ? t("publishing")
                  : replyToCoverId
                    ? t("publishReply")
                    : t("publish")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
