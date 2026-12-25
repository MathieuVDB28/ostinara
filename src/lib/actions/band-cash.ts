"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { tErr } from "@/i18n/server";
import { CASH_LABEL_MAX, CASH_MAX_CENTS, formatMoney, type CashEntry, type CashKind, type CashPerson } from "@/lib/band-cash";
import { INTL_LOCALE } from "@/i18n/config";
import { sendPushNotification } from "@/lib/notifications";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";

export interface BandCash {
  people: CashPerson[];
  /** De la plus recente a la plus ancienne. */
  entries: CashEntry[];
}

export interface CashEntryInput {
  id?: string;
  /** La version lue a l'ouverture du formulaire, pour une correction. */
  expectedUpdatedAt?: string;
  kind: CashKind;
  label: string;
  amountCents: number;
  occurredOn: string;
  personId: string;
  peopleIds: string[];
  concertId: string | null;
}

interface EntryRow {
  id: string;
  kind: CashKind;
  label: string | null;
  amount_cents: number;
  occurred_on: string;
  person_id: string;
  created_by: string | null;
  updated_at: string;
  setlist: { id: string; name: string } | null;
  shares: { person_id: string; amount_cents: number }[];
}

/** Les comptes du groupe, sous RLS. `null` : illisibles, on ne montre pas un solde faux. */
export async function getBandCash(bandId: string): Promise<BandCash | null> {
  const supabase = await createClient();
  try {
    const [{ data: people, error }, { data: members, error: membersError }, rows] = await Promise.all([
      supabase
        .from("band_cash_people")
        .select("id, user_id, profile:profiles(username, display_name)")
        .eq("band_id", bandId)
        .order("created_at")
        .order("id"),
      supabase.from("band_members").select("user_id").eq("band_id", bandId),
      fetchAllRows<EntryRow>((from, to) =>
        supabase
          .from("band_cash_entries")
          .select(
            "id, kind, label, amount_cents, occurred_on, person_id, created_by, updated_at, setlist:setlists(id, name), shares:band_cash_shares(person_id, amount_cents)"
          )
          .eq("band_id", bandId)
          .order("occurred_on", { ascending: false })
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to)
          .overrideTypes<EntryRow[], { merge: false }>()
      ),
    ]);
    if (error || membersError) throw error ?? membersError;

    const active = new Set((members ?? []).map((member) => member.user_id as string));
    return {
      people: (people ?? []).map((person) => {
        const profile = person.profile as unknown as { username: string; display_name: string | null } | null;
        return {
          id: person.id,
          userId: person.user_id,
          name: profile ? profile.display_name || profile.username : null,
          active: Boolean(person.user_id && active.has(person.user_id)),
        };
      }),
      entries: rows.map((row) => ({
        id: row.id,
        kind: row.kind,
        label: row.label,
        amountCents: row.amount_cents,
        occurredOn: row.occurred_on,
        personId: row.person_id,
        shares: row.shares.map((share) => ({ personId: share.person_id, amountCents: share.amount_cents })),
        concert: row.setlist,
        createdBy: row.created_by,
        updatedAt: row.updated_at,
      })),
    };
  } catch (error) {
    console.error("Error reading band cash:", error);
    return null;
  }
}

function revalidateCash(bandId: string) {
  revalidatePath(`/commu/groupes/${bandId}`);
  revalidatePath(`/commu/groupes/${bandId}/caisse`);
}

/** Ajouter ou corriger une ligne. Les droits et les parts sont tenus par la base. */
export async function saveCashEntry(
  bandId: string,
  input: CashEntryInput
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const user = await getAuthenticatedUser();
  if (!user) return { success: false, error: await tErr("notAuthenticated") };

  const label = input.label.trim().slice(0, CASH_LABEL_MAX);
  if (!Number.isInteger(input.amountCents) || input.amountCents < 1 || input.amountCents > CASH_MAX_CENTS) {
    return { success: false, error: await tErr("cashAmount") };
  }
  if (input.kind !== "settlement" && !label) return { success: false, error: await tErr("cashLabel") };

  const { data: id, error } = await supabase.rpc("save_band_cash_entry", {
    p_band_id: bandId,
    p_entry: input.id ?? null,
    p_expected: input.expectedUpdatedAt ?? null,
    p_kind: input.kind,
    p_label: label,
    p_amount: input.amountCents,
    p_date: input.occurredOn,
    p_person: input.personId,
    p_people: input.peopleIds,
    p_setlist: input.concertId,
  });
  if (error) {
    console.error("Error saving cash entry:", error);
    return { success: false, error: await tErr(error.code === "42501" ? "forbidden" : "saveFailed") };
  }
  if (!id) return { success: false, error: await tErr("cashConflict") };

  // Quelqu'un note qu'il m'a rembourse : c'est le seul push de la caisse.
  if (input.kind === "settlement" && !input.id) {
    const { data: people } = await supabase
      .from("band_cash_people")
      .select("id, user_id, profile:profiles(username, display_name)")
      .in("id", [input.personId, input.peopleIds[0]]);
    const { data: band } = await supabase.from("bands").select("name").eq("id", bandId).maybeSingle();
    const receiver = (people ?? []).find((person) => person.id === input.peopleIds[0])?.user_id as string | null | undefined;
    const payer = (people ?? []).find((person) => person.id === input.personId)?.profile as unknown as
      | { username: string; display_name: string | null }
      | null
      | undefined;
    // Seulement a un membre : la page du groupe ne s'ouvre plus pour qui est parti.
    const { data: still } = receiver
      ? await supabase.from("band_members").select("user_id").eq("band_id", bandId).eq("user_id", receiver).maybeSingle()
      : { data: null };
    if (receiver && still && receiver !== user.id) {
      after(() =>
        sendPushNotification(
          receiver,
          (t, locale) => ({
            title: t("cashSettled.title"),
            body: t("cashSettled.body", {
              name: payer?.display_name || payer?.username || t("someone"),
              amount: formatMoney(input.amountCents, INTL_LOCALE[locale]),
              band: band?.name ?? "",
            }),
            data: { url: `/commu/groupes/${bandId}/caisse` },
          }),
          "band_cash_settled"
        )
      );
    }
  }

  revalidateCash(bandId);
  return { success: true };
}

export async function deleteCashEntry(bandId: string, entryId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_band_cash_entry", { p_entry: entryId });
  if (error) {
    console.error("Error deleting cash entry:", error);
    return { success: false, error: await tErr(error.code === "42501" ? "forbidden" : "deleteFailed") };
  }
  revalidateCash(bandId);
  return { success: true };
}
