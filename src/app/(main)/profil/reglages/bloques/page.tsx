import { getTranslations } from "next-intl/server";
import { BlockedUsers } from "@/components/profile/blocked-users";
import { getBlockedUsers } from "@/lib/actions/friends";

export async function generateMetadata() {
  const t = await getTranslations("friends.blockedList");
  return { title: t("title") };
}

export default async function BlockedUsersPage() {
  return <BlockedUsers users={await getBlockedUsers()} />;
}
