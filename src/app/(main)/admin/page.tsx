import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import {
  getMyStaffRole,
  getPendingStaffApplications,
  getStaffMembers,
} from "@/lib/actions/staff";
import { AdminView } from "@/components/admin/admin-view";
import { UsageTable, type UsageRow } from "@/components/admin/usage-table";
import { USAGE_DAYS } from "@/components/admin/usage-days";
import { fetchAllRows } from "@/lib/supabase/fetch-all";
import { parisDay, shiftDay } from "@/lib/streak";
import type { UsageEvent, UsageFeature } from "@/lib/usage-features";

export async function generateMetadata() {
  const t = await getTranslations("meta.admin");
  return { title: t("title") };
}

/** Les totaux des derniers jours, par fonction (RLS : admins seulement). */
async function getUsageTotals(): Promise<UsageRow[]> {
  const supabase = await createClient();
  const rows = await fetchAllRows<{ event: UsageEvent; feature: UsageFeature; total: number }>((from, to) =>
    supabase
      .from("usage_counters")
      .select("event, feature, total")
      .gt("day", shiftDay(parisDay(), -USAGE_DAYS))
      .order("day")
      .order("event")
      .order("feature")
      .range(from, to)
  );
  const byFeature = new Map<UsageFeature, UsageRow>();
  for (const row of rows) {
    const entry = byFeature.get(row.feature) ?? { feature: row.feature, totals: {} };
    entry.totals[row.event] = (entry.totals[row.event] ?? 0) + row.total;
    byFeature.set(row.feature, entry);
  }
  const weight = (row: UsageRow) =>
    (row.totals.subscribed ?? 0) * 1e6 + (row.totals.checkout ?? 0) * 1e4 + (row.totals.limit ?? 0) + (row.totals.upsell_click ?? 0);
  return [...byFeature.values()].sort((a, b) => weight(b) - weight(a));
}

export default async function AdminPage() {
  const [user, role] = await Promise.all([getAuthenticatedUser(), getMyStaffRole()]);
  // Un 404 plutot qu'un refus : la page n'existe pas pour les autres.
  if (!user || role !== "admin") notFound();

  const t = await getTranslations("staff.admin");
  const [applications, members, usage] = await Promise.all([
    getPendingStaffApplications(),
    getStaffMembers(),
    getUsageTotals(),
  ]);

  return (
    <>
      <h1 className="mb-5 text-2xl font-bold">{t("title")}</h1>
      <AdminView applications={applications} members={members} myId={user.id} />
      <UsageTable rows={usage} />
    </>
  );
}
