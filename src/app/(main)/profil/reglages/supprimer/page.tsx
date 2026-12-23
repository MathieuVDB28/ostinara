import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getAccountDeletionInfo } from "@/lib/actions/account";
import { DeleteAccount } from "@/components/profile/delete-account";

export async function generateMetadata() {
  const t = await getTranslations("profile.deleteAccount");
  return { title: t("title") };
}

export default async function DeleteAccountPage() {
  const info = await getAccountDeletionInfo();
  if (!info) redirect("/login");
  return <DeleteAccount {...info} />;
}
