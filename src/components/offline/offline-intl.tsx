"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "@/i18n/config";
import offlineFr from "../../../messages/fr/offline.json";
import offlineEn from "../../../messages/en/offline.json";
import commonFr from "../../../messages/fr/common.json";
import commonEn from "../../../messages/en/common.json";
import chartsFr from "../../../messages/fr/charts.json";
import chartsEn from "../../../messages/en/charts.json";
import enumsFr from "../../../messages/fr/enums.json";
import enumsEn from "../../../messages/en/enums.json";
import repertoireFr from "../../../messages/fr/repertoire.json";
import repertoireEn from "../../../messages/en/repertoire.json";
import sheetsFr from "../../../messages/fr/sheets.json";
import sheetsEn from "../../../messages/en/sheets.json";
import audioFr from "../../../messages/fr/audio.json";
import audioEn from "../../../messages/en/audio.json";
import errorsFr from "../../../messages/fr/errors.json";
import errorsEn from "../../../messages/en/errors.json";
import liveFr from "../../../messages/fr/live.json";
import liveEn from "../../../messages/en/live.json";
import metronomeFr from "../../../messages/fr/metronome.json";
import metronomeEn from "../../../messages/en/metronome.json";
import pathsFr from "../../../messages/fr/paths.json";
import pathsEn from "../../../messages/en/paths.json";
import plansFr from "../../../messages/fr/plans.json";
import plansEn from "../../../messages/en/plans.json";
import practiceFr from "../../../messages/fr/practice.json";
import practiceEn from "../../../messages/en/practice.json";
import progressFr from "../../../messages/fr/progress.json";
import progressEn from "../../../messages/en/progress.json";
import tuningsFr from "../../../messages/fr/tunings.json";
import tuningsEn from "../../../messages/en/tunings.json";

const MESSAGES = {
  fr: {
    offline: offlineFr,
    common: commonFr,
    charts: chartsFr,
    enums: enumsFr,
    repertoire: repertoireFr,
    sheets: sheetsFr,
    audio: audioFr,
    errors: errorsFr,
    live: liveFr,
    metronome: metronomeFr,
    paths: pathsFr,
    plans: plansFr,
    practice: practiceFr,
    progress: progressFr,
    tunings: tuningsFr,
  },
  en: {
    offline: offlineEn,
    common: commonEn,
    charts: chartsEn,
    enums: enumsEn,
    repertoire: repertoireEn,
    sheets: sheetsEn,
    audio: audioEn,
    errors: errorsEn,
    live: liveEn,
    metronome: metronomeEn,
    paths: pathsEn,
    plans: plansEn,
    practice: practiceEn,
    progress: progressEn,
    tunings: tuningsEn,
  },
} as const;

/** La langue du cookie, a defaut celle du navigateur. */
function clientLocale(): Locale {
  const match = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]+)`));
  if (match && isLocale(match[1])) return match[1];
  return navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
}

/**
 * La page hors ligne est pre-rendue au build, sans cookie : elle sortirait
 * toujours en francais. Elle embarque donc ses messages, et ceux des
 * composants de l'app qu'elle reprend, dans les deux langues et choisit au montage, comme le reste de l'app l'aurait fait.
 */
const noSubscribe = () => () => {};

export function OfflineIntl({ children }: { children: ReactNode }) {
  // Le rendu du build sort en francais ; au montage, React relit la
  // langue du navigateur et rerend sans erreur d'hydratation.
  const locale = useSyncExternalStore(noSubscribe, clientLocale, () => DEFAULT_LOCALE);

  return (
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
      {children}
    </NextIntlClientProvider>
  );
}
