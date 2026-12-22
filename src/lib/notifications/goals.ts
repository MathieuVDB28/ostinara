import type { SupabaseClient } from "@supabase/supabase-js";
import { getTranslations } from "next-intl/server";
import { INTL_LOCALE } from "@/i18n/config";
import { goalName } from "@/lib/goal-format";
import { dayNumber, parisDay, shiftDay } from "@/lib/streak";
import { measureGoal } from "@/lib/goals";
import { loadGoalJournal, localizeItems } from "@/lib/goals-server";
import { sendPushNotification } from "@/lib/notifications/send-push";
import type { Goal, Instrument } from "@/types";

/*
 * Les push des objectifs, appeles une fois par jour (cron
 * rehearsal-reminders, le matin) :
 * - 7 jours avant la fin, si ce n'est pas atteint et si la periode dure au
 *   moins un mois. Le tempo d'un morceau garde son propre rappel
 *   (tempo_goal_reminder), qui dit aussi le meilleur tempo ;
 * - le lendemain de la fin, le resultat.
 *
 * Un seul push par personne et par famille, meme si plusieurs objectifs
 * finissent le meme jour (31 decembre : le mois, le trimestre et l'annee).
 * « Rappels de pratique » coupe les deux. La marque est posee avant l'envoi.
 */

const REMIND_DAYS = 7;
/** Un mois, fevrier compris. */
const MIN_PERIOD_DAYS = 28;
/** Un cron manque se rattrape, un resultat vieux d'une semaine n'interesse plus. */
const RESULT_WINDOW_DAYS = 3;

interface Measured {
  goal: Goal;
  percent: number;
  reached: boolean;
}

export async function sendGoalPushes(db: SupabaseClient, now: Date = new Date()): Promise<{ sent: number; errors: number }> {
  const today = parisDay(now);
  const [toRemind, toConclude] = await Promise.all([
    db.from("goals").select("*").eq("end_date", shiftDay(today, REMIND_DAYS)).is("reached_at", null).is("reminded_at", null).neq("kind", "tempo").lte("start_date", today),
    db.from("goals").select("*").lt("end_date", today).gte("end_date", shiftDay(today, -RESULT_WINDOW_DAYS)).is("result_notified_at", null),
  ]);
  let errors = 0;
  for (const { error } of [toRemind, toConclude]) {
    if (!error) continue;
    console.error("[goals] read:", error);
    errors++;
  }
  const long = ((toRemind.data ?? []) as Goal[]).filter((g) => dayNumber(g.end_date) - dayNumber(g.start_date) + 1 >= MIN_PERIOD_DAYS);

  const reminders = await deliver(db, long, "reminded_at", now, remind);
  const results = await deliver(db, (toConclude.data ?? []) as Goal[], "result_notified_at", now, conclude);
  return { sent: reminders.sent + results.sent, errors: errors + reminders.errors + results.errors };
}

/** Reserve les objectifs, les mesure personne par personne, puis envoie. */
async function deliver(
  db: SupabaseClient,
  goals: Goal[],
  mark: "reminded_at" | "result_notified_at",
  now: Date,
  send: (userId: string, goals: Measured[]) => Promise<number>
): Promise<{ sent: number; errors: number }> {
  if (goals.length === 0) return { sent: 0, errors: 0 };
  const { data: claimed, error } = await db
    .from("goals")
    .update({ [mark]: now.toISOString() })
    .in("id", goals.map((g) => g.id))
    .is(mark, null)
    .select("id");
  if (error) {
    console.error(`[goals] ${mark}:`, error);
    return { sent: 0, errors: 1 };
  }
  const mine = new Set((claimed ?? []).map((row) => row.id as string));
  const byUser = new Map<string, Goal[]>();
  for (const goal of goals) {
    if (mine.has(goal.id)) byUser.set(goal.user_id, [...(byUser.get(goal.user_id) ?? []), goal]);
  }

  let sent = 0;
  let errors = 0;
  for (const [userId, rows] of byUser) {
    try {
      const [{ data: prefs }, { count }] = await Promise.all([
        db.from("profile_private").select("practice_reminders").eq("user_id", userId).maybeSingle(),
        db.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", userId),
      ]);
      if (prefs?.practice_reminders === false || !count) continue;
      const measured = await measure(db, userId, rows, now);
      const useful = mark === "reminded_at" ? measured.filter((m) => !m.reached) : measured;
      if (useful.length > 0) sent += await send(userId, useful);
    } catch (err) {
      console.error("[goals] push:", err);
      errors++;
    }
  }
  return { sent, errors };
}

async function measure(db: SupabaseClient, userId: string, goals: Goal[], now: Date): Promise<Measured[]> {
  const { data } = await db.from("profile_instruments").select("instrument").eq("user_id", userId).eq("is_primary", true).maybeSingle();
  const journal = await loadGoalJournal(goals, { supabase: db, userId, primaryInstrument: (data?.instrument as Instrument | undefined) ?? "guitar", today: parisDay(now) });
  if (!journal) return [];
  const measured = goals.map((goal) => {
    const result = measureGoal(goal, journal);
    const reachedAt = goal.reached_at ?? result.reachedAt;
    return { goal, reachedAt, percent: Math.min(99, result.percent), reached: Boolean(reachedAt) };
  });
  // Atteint sans que la page ait ete rouverte depuis : on le garde.
  for (const { goal, reachedAt } of measured) {
    if (goal.reached_at || !reachedAt) continue;
    const { error } = await db.from("goals").update({ reached_at: reachedAt }).eq("id", goal.id);
    if (error) console.error("[goals] reached:", error);
  }
  return measured;
}

/** Le nom d'un objectif dans la langue du destinataire. */
async function nameIn(locale: keyof typeof INTL_LOCALE, goal: Goal): Promise<string> {
  const copy = { ...goal };
  await localizeItems([copy], { locale });
  return goalName(copy, parisDay(), INTL_LOCALE[locale], await getTranslations({ locale, namespace: "goals" }));
}

const linkTo = (goals: Measured[]) => ({ url: goals.length === 1 ? `/jouer/objectifs/${goals[0].goal.id}` : "/jouer/objectifs" });

async function remind(userId: string, goals: Measured[]): Promise<number> {
  const [first] = goals;
  const result = await sendPushNotification(
    userId,
    async (t, locale) => ({
      title: t("goalReminder.title"),
      body:
        goals.length > 1
          ? t("goalReminder.bodyMany", { count: goals.length })
          : first.goal.kind === "free"
            ? t("goalReminder.bodyFree", { name: await nameIn(locale, first.goal) })
            : t("goalReminder.body", { name: await nameIn(locale, first.goal), percent: first.percent }),
      tag: "goal-reminder",
      data: linkTo(goals),
    }),
    "goal_reminder"
  );
  return result.success > 0 ? 1 : 0;
}

async function conclude(userId: string, goals: Measured[]): Promise<number> {
  const [first] = goals;
  const reached = goals.filter((g) => g.reached).length;
  const result = await sendPushNotification(
    userId,
    async (t, locale) => {
      const base = { tag: "goal-result", data: linkTo(goals) };
      if (goals.length > 1) {
        return { ...base, title: t("goalResult.titleMany", { count: goals.length }), body: t("goalResult.bodyMany", { reached, count: goals.length }) };
      }
      const name = await nameIn(locale, first.goal);
      if (first.reached) return { ...base, title: t("goalResult.titleReached"), body: name };
      if (first.goal.kind === "free") return { ...base, title: t("goalResult.titleFree"), body: t("goalResult.bodyFree", { name }) };
      return { ...base, title: t("goalResult.titleEnded"), body: t("goalResult.bodyEnded", { name, percent: first.percent }) };
    },
    "goal_result"
  );
  return result.success > 0 ? 1 : 0;
}
