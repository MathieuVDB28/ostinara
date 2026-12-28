import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendPushNotificationToMultipleUsers, type PushT } from "@/lib/notifications";
import { sendGoalPushes } from "@/lib/notifications/goals";
import { bandGraceEnd } from "@/lib/band-access";
import { preparationHref } from "@/lib/offline/prepared";
import { rehearsalRecipients } from "@/lib/notifications/rehearsals";
import { safeTimeZone, toWallTime, wallDaysBetween } from "@/lib/time-zone";
import { INTL_LOCALE, type Locale } from "@/i18n/config";

export const dynamic = "force-dynamic";

// Supabase admin client to bypass RLS
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// Verify cron secret to prevent unauthorized calls
function verifyCronSecret(request: NextRequest): boolean {
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return true; // Allow in dev if no secret set
  return authHeader === `Bearer ${cronSecret}`;
}

/** Un groupe en lecture seule n'a rien a preparer. */
function canPrepare(band: { plan_lapsed_at: string | null } | null): boolean {
  if (!band) return false;
  const end = bandGraceEnd(band);
  return !end || end.getTime() > Date.now();
}

async function sendReminders(
  rehearsals: Array<{
    id: string;
    band_id: string;
    title: string;
    date: string;
    time_zone: string | null;
    location: string | null;
    setlist: unknown;
    band: unknown;
    participants: unknown;
  }>,
  type: "rehearsal_reminder",
  titleKey: "rehearsalTomorrow"
): Promise<{ sent: number; errors: number }> {
  let sent = 0;
  let errors = 0;

  for (const rehearsal of rehearsals) {
    const participants = (
      rehearsal.participants as { user_id: string; status: string }[]
    ).filter((p) => p.status !== "declined");

    const recipients = await rehearsalRecipients(rehearsal.band_id, participants.map((p) => p.user_id));
    if (recipients.length === 0) continue;

    const bandName = (rehearsal.band as unknown as { name: string })?.name || null;
    const dateObj = new Date(rehearsal.date);
    // Une setlist du groupe : la notification ouvre de quoi tout avoir sans reseau.
    const setlist = rehearsal.setlist as { id: string; band_id: string | null } | null;
    const prepare = Boolean(setlist?.band_id) && canPrepare(rehearsal.band as { plan_lapsed_at: string | null } | null);

    try {
      await sendPushNotificationToMultipleUsers(
        recipients.map((userId) => ({
          userId,
          payload: (t: PushT, locale: Locale) => ({
            title: t(titleKey),
            body: t("rehearsalReminderBody", {
              title: rehearsal.title,
              band: bandName ?? t("yourBand"),
              time: dateObj.toLocaleTimeString(INTL_LOCALE[locale], {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: safeTimeZone(rehearsal.time_zone),
              }),
              location: rehearsal.location || "none",
              prepare: prepare ? "yes" : "no",
            }),
            data: {
              url: prepare ? preparationHref(setlist!.id, rehearsal.id) : `/setlists/rehearsals/${rehearsal.id}`,
            },
          }),
          notificationType: type,
        }))
      );
      sent += recipients.length;
    } catch (err) {
      console.error(`Error sending ${type}:`, err);
      errors++;
    }
  }

  return { sent, errors };
}

/**
 * Sondages de dates : une seule relance, 48 h apres, a ceux qui n'ont repondu
 * a aucun creneau. Un sondage dont tous les creneaux sont passes ne relance pas.
 */
async function sendPollReminders(now: Date): Promise<{ sent: number; errors: number }> {
  const cutoff = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString();
  const { data: polls, error } = await supabaseAdmin
    .from("rehearsal_polls")
    .select("id, band_id, title, created_by, band:bands(name), options:rehearsal_poll_options!rehearsal_poll_options_poll_id_fkey(starts_at, votes:rehearsal_poll_votes(user_id))")
    .eq("status", "open")
    .is("reminded_at", null)
    .lte("created_at", cutoff);

  if (error) {
    console.error("Error fetching polls to remind:", error);
    return { sent: 0, errors: 1 };
  }

  let sent = 0;
  let errors = 0;
  for (const poll of polls ?? []) {
    const options = poll.options as unknown as { starts_at: string; votes: { user_id: string }[] }[];
    const stillOpen = options.some((option) => new Date(option.starts_at) > now);

    if (stillOpen) {
      const { data: members } = await supabaseAdmin
        .from("band_members")
        .select("user_id")
        .eq("band_id", poll.band_id);
      const answered = new Set(options.flatMap((option) => option.votes.map((vote) => vote.user_id)));
      const waiting = (members ?? [])
        .map((member) => member.user_id as string)
        .filter((id) => id !== poll.created_by && !answered.has(id));
      const bandName = (poll.band as unknown as { name: string } | null)?.name ?? null;

      if (waiting.length > 0) {
        try {
          await sendPushNotificationToMultipleUsers(
            waiting.map((userId) => ({
              userId,
              payload: (t: PushT) => ({
                title: t("rehearsalPollReminder.title", { band: bandName ?? t("yourBand") }),
                body: t("rehearsalPollReminder.body", { title: poll.title }),
                data: { url: `/commu/groupes/${poll.band_id}#poll-${poll.id}` },
              }),
              notificationType: "rehearsal_poll_reminder",
            }))
          );
          sent += waiting.length;
        } catch (err) {
          console.error("Error sending poll reminders:", err);
          errors++;
          continue;
        }
      }
    }

    await supabaseAdmin.from("rehearsal_polls").update({ reminded_at: now.toISOString() }).eq("id", poll.id);
  }

  return { sent, errors };
}

/**
 * La veille d'un concert (jour de Paris) : tous les membres du groupe sont
 * prevenus. Le cron tourne une fois par jour.
 */
async function sendConcertReminders(now: Date): Promise<{ sent: number; errors: number }> {
  const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(
    new Date(now.getTime() + 24 * 60 * 60 * 1000)
  );
  const { data: concerts, error } = await supabaseAdmin
    .from("setlists")
    .select("id, name, band_id, concert_time, venue, city, band:bands(name, plan_lapsed_at, members:band_members(user_id))")
    .not("band_id", "is", null)
    .eq("concert_date", tomorrow);
  if (error) {
    console.error("Error fetching concerts to remind:", error);
    return { sent: 0, errors: 1 };
  }

  let sent = 0;
  let errors = 0;
  for (const concert of concerts ?? []) {
    const band = concert.band as unknown as { name: string; plan_lapsed_at: string | null; members: { user_id: string }[] } | null;
    const prepare = canPrepare(band);
    const ids = (band?.members ?? []).map((member) => member.user_id);
    if (ids.length === 0) continue;
    const place = [concert.venue, concert.city].filter(Boolean).join(", ");
    const time = concert.concert_time ? String(concert.concert_time).slice(0, 5) : null;
    try {
      const result = await sendPushNotificationToMultipleUsers(
        ids.map((userId) => ({
          userId,
          payload: (t: PushT) => ({
            title: t("bandConcertReminder.title", { band: band?.name ?? "" }),
            body: t("bandConcertReminder.body", {
              setlist: concert.name,
              time: time ?? "",
              place,
              hasTime: time ? "yes" : "no",
              hasPlace: place ? "yes" : "no",
              prepare: prepare ? "yes" : "no",
            }),
            tag: `band-concert-reminder-${concert.id}`,
            data: { url: prepare ? preparationHref(concert.id) : `/setlists/${concert.id}` },
          }),
          notificationType: "band_concert_reminder",
        }))
      );
      sent += result.totalSuccess;
    } catch (err) {
      console.error("Error sending concert reminders:", err);
      errors += 1;
    }
  }
  return { sent, errors };
}

/**
 * Objectif de tempo date (Pro) : 7 jours avant l'echeance, si le tempo
 * n'est pas atteint sur cet instrument, un rappel. Une seule fois par
 * objectif (goal_reminded_at, remis a zero quand l'objectif change). Qui a
 * coupe les rappels de pratique ne le recoit pas.
 */
async function sendTempoGoalReminders(now: Date): Promise<{ sent: number; errors: number }> {
  const inAWeek = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(
    new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
  );
  const { data: parts, error } = await supabaseAdmin
    .from("song_parts")
    .select("id, user_id, song_id, instrument, goal_bpm, song:songs(title)")
    .eq("goal_date", inAWeek)
    .is("goal_reminded_at", null);
  if (error) {
    console.error("Error fetching tempo goals to remind:", error);
    return { sent: 0, errors: 1 };
  }

  let sent = 0;
  let errors = 0;
  for (const part of parts ?? []) {
    try {
      const [{ data: prefs }, { data: best }] = await Promise.all([
        supabaseAdmin.from("profile_private").select("practice_reminders").eq("user_id", part.user_id).maybeSingle(),
        supabaseAdmin
          .from("practice_sessions")
          .select("bpm_achieved")
          .eq("user_id", part.user_id)
          .eq("song_id", part.song_id)
          .eq("instrument", part.instrument)
          .not("bpm_achieved", "is", null)
          .order("bpm_achieved", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      const bestBpm = (best?.bpm_achieved as number | undefined) ?? null;
      const goal = part.goal_bpm as number;
      if (prefs?.practice_reminders !== false && (bestBpm === null || bestBpm < goal)) {
        const title = (part.song as unknown as { title: string } | null)?.title ?? "";
        const result = await sendPushNotificationToMultipleUsers([
          {
            userId: part.user_id as string,
            payload: (t: PushT) => ({
              title: t("tempoGoalReminder.title", { song: title }),
              body: bestBpm
                ? t("tempoGoalReminder.body", { goal, best: bestBpm })
                : t("tempoGoalReminder.bodyNoSession", { goal }),
              tag: `tempo-goal-${part.id}`,
              data: { url: `/biblio?song=${part.song_id}` },
            }),
            notificationType: "tempo_goal_reminder",
          },
        ]);
        sent += result.totalSuccess;
      }
      await supabaseAdmin.from("song_parts").update({ goal_reminded_at: now.toISOString() }).eq("id", part.id);
    } catch (err) {
      console.error("Error sending tempo goal reminder:", err);
      errors += 1;
    }
  }
  return { sent, errors };
}

export async function GET(request: NextRequest) {
  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const results = { reminders: 0, polls: 0, concerts: 0, tempoGoals: 0, goals: 0, errors: 0 };

  // Demain se lit dans le fuseau de la repete. Le jour meme, le rappel part
  // une heure avant (/api/cron/planning).
  const { data: nextRehearsals, error: rehearsalsError } = await supabaseAdmin
    .from("rehearsals")
    .select(
      `
      id, band_id, title, date, time_zone, location,
      setlist:setlists(id, band_id),
      band:bands(name, plan_lapsed_at),
      participants:rehearsal_participants(user_id, status)
    `
    )
    .eq("status", "scheduled")
    .gte("date", now.toISOString())
    .lte("date", new Date(now.getTime() + 49 * 60 * 60 * 1000).toISOString());
  if (rehearsalsError) {
    console.error("Error fetching rehearsals to remind:", rehearsalsError);
    results.errors++;
  }

  const inDays = (days: number) =>
    (nextRehearsals ?? []).filter((rehearsal) => {
      const zone = safeTimeZone(rehearsal.time_zone);
      return wallDaysBetween(toWallTime(now, zone), toWallTime(new Date(rehearsal.date), zone)) === days;
    });

  const tomorrowResult = await sendReminders(inDays(1), "rehearsal_reminder", "rehearsalTomorrow");
  results.reminders = tomorrowResult.sent;
  results.errors += tomorrowResult.errors;

  const pollResults = await sendPollReminders(now);
  results.polls = pollResults.sent;
  results.errors += pollResults.errors;

  const concertResults = await sendConcertReminders(now);
  results.concerts = concertResults.sent;
  results.errors += concertResults.errors;

  const goalResults = await sendTempoGoalReminders(now);
  results.tempoGoals = goalResults.sent;
  results.errors += goalResults.errors;

  // Objectifs : une semaine avant la fin, puis le resultat.
  const goalPushes = await sendGoalPushes(supabaseAdmin, now);
  results.goals = goalPushes.sent;
  results.errors += goalPushes.errors;

  return NextResponse.json({
    success: true,
    ...results,
    timestamp: now.toISOString(),
  });
}
