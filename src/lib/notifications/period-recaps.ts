import type { SupabaseClient } from "@supabase/supabase-js";
import { INTL_LOCALE, type Locale } from "@/i18n/config";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { parisDay, shiftDay } from "@/lib/streak";
import {
  MONTH_PUSH_HOUR,
  WEEK_PUSH_HOUR,
  latestKey,
  parisHour,
  parisMidnight,
  periodDays,
  type PeriodKind,
} from "@/lib/period-recap";
import type { NotificationPayload, NotificationType, PushT } from "@/lib/notifications/send-push";

/*
 * « Ta semaine en musique est prete » (dimanche, 19 h) et « Ton mois en
 * musique est pret » (le 1er, 10 h), appeles par le cron `planning` toutes
 * les 5 minutes : la premiere passe apres l'heure reserve et envoie, les
 * suivantes ne trouvent plus personne.
 *
 * A qui : abonne aux notifications, « Rappels de pratique » pas coupe, a
 * joue sur la periode ; le mois en plus Pro ou Band (il leur est reserve).
 * `recap_notified_week` / `recap_notified_month` sont poses avant l'envoi.
 */

export interface PeriodRecapPush {
  userId: string;
  type: NotificationType;
  payload: (t: PushT, locale: Locale) => NotificationPayload;
}

function dueKind(now: Date): { kind: PeriodKind; key: string } | null {
  const today = parisDay(now);
  const hour = parisHour(now);
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  if (weekday === 0 && hour >= WEEK_PUSH_HOUR) return { kind: "week", key: latestKey("week", today) };
  if (today.endsWith("-01") && hour >= MONTH_PUSH_HOUR) return { kind: "month", key: latestKey("month", today) };
  return null;
}

export async function claimPeriodRecapPushes(db: SupabaseClient, now: Date = new Date()): Promise<PeriodRecapPush[]> {
  const due = dueKind(now);
  if (!due) return [];
  const { kind, key } = due;
  const column = kind === "week" ? "recap_notified_week" : "recap_notified_month";

  const subscriptions = await fetchAllRows<{ user_id: string }>((from, to) =>
    db.from("push_subscriptions").select("user_id").order("id").range(from, to)
  );
  const subscribed = [...new Set(subscriptions.map((s) => s.user_id))];
  if (subscribed.length === 0) return [];

  const claimed: string[] = [];
  const { first, last } = periodDays(kind, key);
  for (let i = 0; i < subscribed.length; i += 200) {
    const chunk = subscribed.slice(i, i + 200);
    const { data: pending, error } = await db
      .from("profile_private")
      .select("user_id")
      .in("user_id", chunk)
      .eq("practice_reminders", true)
      .or(`${column}.is.null,${column}.lt.${key}`);
    if (error) throw error;
    let ids = (pending ?? []).map((p) => p.user_id as string);
    if (ids.length === 0) continue;

    if (kind === "month") {
      const { data: paid } = await db.from("profiles").select("id").in("id", ids).in("plan", ["pro", "band"]);
      ids = (paid ?? []).map((p) => p.id as string);
      if (ids.length === 0) continue;
    }

    // Qui a joue sur la periode.
    const { data: played } = await db
      .from("practice_sessions")
      .select("user_id")
      .in("user_id", ids)
      .gte("practiced_at", parisMidnight(first))
      .lt("practiced_at", parisMidnight(shiftDay(last, 1)))
      .limit(10_000);
    const players = [...new Set((played ?? []).map((p) => p.user_id as string))];
    if (players.length === 0) continue;

    const { data: taken, error: claimError } = await db
      .from("profile_private")
      .update({ [column]: key })
      .in("user_id", players)
      .or(`${column}.is.null,${column}.lt.${key}`)
      .select("user_id");
    if (claimError) throw claimError;
    claimed.push(...(taken ?? []).map((row) => row.user_id as string));
  }

  const url = kind === "week" ? `/bilan/semaine/${key}` : `/bilan/mois/${key}`;
  return claimed.map((userId) => ({
    userId,
    type: kind === "week" ? "week_recap" : "month_recap",
    payload: (t, locale) => {
      if (kind === "week") {
        return { title: t("weekRecap.title"), body: t("weekRecap.body"), tag: `week-recap-${key}`, data: { url } };
      }
      const month = new Date(`${key}-01T00:00:00Z`).toLocaleDateString(INTL_LOCALE[locale], { month: "long", timeZone: "UTC" });
      return { title: t("monthRecap.title", { month }), body: t("monthRecap.body"), tag: `month-recap-${key}`, data: { url } };
    },
  }));
}
