'use client';

import Link from 'next/link';
import { Download, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  dismissInstallPrompt,
  promptInstall,
  useInstallDetected,
  useInstallPrompt,
} from '@/lib/pwa-install';

const IOS_STEPS = ['share', 'home', 'add'] as const;
const ANDROID_STEPS = ['menu', 'install'] as const;

/**
 * « Installe Ostinara », en tete de l'Accueil, tant que l'app tourne dans
 * un onglet du navigateur.
 *
 * Quand le navigateur sait installer en un geste (Chrome, Android ou
 * ordinateur), un bouton suffit ; sur iPhone, les trois etapes de Safari,
 * et le tuto video de /installer pour qui veut plus. « Pas interesse » ne
 * revient pas sur cet appareil ; la ligne « Installer l'app » de
 * Profil > Reglages reste la pour changer d'avis.
 *
 * Le parent decide s'il s'affiche (`useShowInstallPrompt`).
 */
export function InstallPrompt() {
  const t = useTranslations('install.prompt');
  const tc = useTranslations('common');
  const detected = useInstallDetected();
  const event = useInstallPrompt();

  if (!detected) return null;

  const ios = detected.platform === 'ios';
  const steps = event ? null : ios ? (detected.iosNotSafari ? null : IOS_STEPS) : ANDROID_STEPS;

  return (
    <section
      aria-labelledby="install-prompt-title"
      className="mb-5 flex items-start gap-3 rounded-xl border border-border bg-card p-4"
    >
      <Download className="mt-0.5 h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <h2 id="install-prompt-title" className="text-sm font-semibold">
          {detected.platform ? t('title') : t('titleDesktop')}
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {ios && detected.iosNotSafari ? t('notSafari') : t('body')}
        </p>

        {steps ? (
          <ol className="mt-3 space-y-1.5">
            {steps.map((step, i) => (
              <li key={step} className="flex gap-2.5 text-xs">
                <span className="w-3 shrink-0 font-display text-sm font-extrabold leading-4 text-primary">{i + 1}</span>
                <span>{t(`${ios ? 'ios' : 'android'}.${step}` as 'ios.share')}</span>
              </li>
            ))}
          </ol>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {event ? (
            <button
              type="button"
              onClick={() => void promptInstall()}
              className="inline-flex min-h-[36px] items-center rounded-full bg-primary px-4 text-[13px] font-bold text-primary-foreground transition-opacity hover:opacity-90"
            >
              {t('install')}
            </button>
          ) : (
            <Link
              href="/installer"
              className="inline-flex min-h-[36px] items-center rounded-full bg-primary px-4 text-[13px] font-bold text-primary-foreground transition-opacity hover:opacity-90"
            >
              {ios ? t('video') : t('guide')}
            </Link>
          )}
          <button
            type="button"
            onClick={dismissInstallPrompt}
            className="inline-flex min-h-[36px] items-center rounded-full border border-border px-4 text-[13px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            {t('notInterested')}
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={dismissInstallPrompt}
        aria-label={tc('close')}
        className="-m-1 rounded-full p-1 text-muted-foreground transition-colors hover:text-foreground"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
}
