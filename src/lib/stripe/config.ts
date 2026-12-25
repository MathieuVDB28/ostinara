import { UserPlan } from '@/types';
import type { Translator } from '@/i18n/types';

/** Descriptions et fonctionnalites : messages/<langue>/plans.json. */
export type PlansT = Translator<'plans'>;

export type PlanFeature =
  | 'metronomeNotebook'
  | 'levelRecaps'
  | 'path1'
  | 'goals2'
  | 'planned3'
  | 'songs10'
  | 'wishlist20'
  | 'instruments2'
  | 'albums20'
  | 'gear5'
  | 'friends5'
  | 'covers3'
  | 'challengesForum'
  | 'joinBands'
  | 'autoTempo'
  | 'tempoGoals'
  | 'allPaths'
  | 'compareTakes'
  | 'monthRecap'
  | 'advancedStats'
  | 'recurringSessions'
  | 'unlimitedSongs'
  | 'unlimitedInstruments'
  | 'unlimitedGear'
  | 'audioRecognition'
  | 'albumRecommendations'
  | 'tabs'
  | 'deezerPlayer'
  | 'charts'
  | 'stageMode'
  | 'bandCharts'
  | 'bandStage'
  | 'bandCash'
  | 'slowDown'
  | 'loops'
  | 'pdfSheets'
  | 'oneBeforeAfter'
  | 'unlimitedFriends'
  | 'coverStorage20'
  | 'liveSessions'
  | 'dataExport'
  | 'proBadge'
  | 'fivePeople'
  | 'everythingPro'
  | 'bandForAll'
  | 'bandRepertoire'
  | 'datePoll'
  | 'bandReady'
  | 'rehearsals'
  | 'sharedSetlists'
  | 'bandChat'
  | 'jamSessions'
  | 'bandRecordings'
  | 'concertsPage'
  | 'techRider'
  | 'bandBadge';

/** Les themes des cartes : cles de plans.groups. */
export type PlanGroup = 'practice' | 'library' | 'share' | 'progress' | 'everyone' | 'prepare' | 'perform' | 'show';

export type BillingInterval = 'monthly' | 'yearly';

export interface PlanConfig {
  name: string;
  /** Cles de plans.groups et plans.features. La description : plans.description.<plan>. */
  groups: { key: PlanGroup; features: PlanFeature[] }[];
  limits?: {
    songs: number;
    covers: number;
    friends: number;
    wishlist: number;
    albumWishlist: number;
    instruments: number;
    gear: number;
    gearSetups: number;
    gearWishlist: number;
  };
  monthly?: {
    price: number;
  };
  yearly?: {
    price: number;
  };
}

/** Par personne, en base aussi : migration 20261126_usage_caps. */
export const COVER_STORAGE_LIMIT_GB = 20;
export const COVER_STORAGE_LIMIT_BYTES = COVER_STORAGE_LIMIT_GB * 1024 * 1024 * 1024;
export const AUDIO_IDENTIFICATIONS_PER_DAY = 30;

export const PLANS: Record<UserPlan, PlanConfig> = {
  free: {
    name: 'Free',
    groups: [
      { key: 'practice', features: ['metronomeNotebook', 'slowDown', 'levelRecaps', 'path1', 'goals2', 'planned3', 'oneBeforeAfter'] },
      { key: 'library', features: ['songs10', 'wishlist20', 'instruments2', 'albums20', 'gear5', 'deezerPlayer', 'charts'] },
      { key: 'share', features: ['friends5', 'covers3', 'challengesForum', 'joinBands'] },
    ],
    limits: {
      songs: 10,
      covers: 3,
      friends: 5,
      wishlist: 20,
      albumWishlist: 20,
      instruments: 2,
      gear: 5,
      gearSetups: 1,
      gearWishlist: 10,
    },
  },
  pro: {
    name: 'Pro',
    groups: [
      { key: 'progress', features: ['loops', 'autoTempo', 'tempoGoals', 'allPaths', 'compareTakes', 'monthRecap', 'advancedStats', 'recurringSessions'] },
      { key: 'library', features: ['unlimitedSongs', 'unlimitedInstruments', 'unlimitedGear', 'audioRecognition', 'albumRecommendations', 'pdfSheets', 'stageMode', 'tabs'] },
      { key: 'share', features: ['unlimitedFriends', 'coverStorage20', 'liveSessions', 'dataExport', 'proBadge'] },
    ],
    monthly: {
      price: 9,
    },
    yearly: {
      price: 86,
    },
  },
  band: {
    name: 'Band',
    groups: [
      { key: 'everyone', features: ['fivePeople', 'everythingPro', 'bandForAll'] },
      { key: 'prepare', features: ['bandRepertoire', 'bandCharts', 'datePoll', 'bandReady', 'rehearsals', 'sharedSetlists', 'bandChat'] },
      { key: 'perform', features: ['jamSessions', 'bandRecordings'] },
      { key: 'show', features: ['bandStage', 'concertsPage', 'bandCash', 'techRider', 'bandBadge'] },
    ],
    monthly: {
      price: 24,
    },
    yearly: {
      price: 230,
    },
  },
};

// Server-side only: get price ID from environment variables
export function getPriceIdFromEnv(plan: UserPlan, interval: BillingInterval): string | null {
  if (plan === 'free') return null;

  const priceIds: Record<string, string | undefined> = {
    'pro_monthly': process.env.STRIPE_PRICE_PRO_MONTHLY,
    'pro_yearly': process.env.STRIPE_PRICE_PRO_YEARLY,
    // Le Band a 3 places. Sans ces variables, le paiement echoue plutot que de
    // facturer l'ancien prix en affichant le nouveau.
    'band_monthly': process.env.STRIPE_PRICE_BAND_SHARED_MONTHLY,
    'band_yearly': process.env.STRIPE_PRICE_BAND_SHARED_YEARLY,
  };

  return priceIds[`${plan}_${interval}`] || null;
}

// Server-side only: get plan from price ID
export function getPlanFromPriceId(priceId: string): UserPlan {
  if (
    priceId === process.env.STRIPE_PRICE_PRO_MONTHLY ||
    priceId === process.env.STRIPE_PRICE_PRO_YEARLY
  ) {
    return 'pro';
  }
  // Les anciens prix (19 et 182 EUR) restent reconnus : leurs abonnes gardent
  // leur tarif, et un prix inconnu les ferait retomber en Free.
  if (
    priceId === process.env.STRIPE_PRICE_BAND_SHARED_MONTHLY ||
    priceId === process.env.STRIPE_PRICE_BAND_SHARED_YEARLY ||
    priceId === process.env.STRIPE_PRICE_BAND_MONTHLY ||
    priceId === process.env.STRIPE_PRICE_BAND_YEARLY
  ) {
    return 'band';
  }
  return 'free';
}

export function formatPrice(price: number, interval: BillingInterval, t: PlansT): string {
  return interval === 'yearly' ? t('pricePerYear', { price }) : t('pricePerMonth', { price });
}

export function getYearlySavings(plan: 'pro' | 'band'): number {
  const planConfig = PLANS[plan];
  if (!planConfig.monthly || !planConfig.yearly) return 0;
  const monthlyTotal = planConfig.monthly.price * 12;
  const yearlyPrice = planConfig.yearly.price;
  return monthlyTotal - yearlyPrice;
}
