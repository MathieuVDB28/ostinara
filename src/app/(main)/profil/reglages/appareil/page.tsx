import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { DeviceStorage } from "@/components/offline/device-storage";
import { Icon } from "@/components/ui/icon";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export async function generateMetadata() {
  const t = await getTranslations("offline.device");
  return { title: t("title") };
}

export default async function DevicePage() {
  const [user, t] = await Promise.all([getAuthenticatedUser(), getTranslations("offline")]);
  if (!user) return null;
  return (
    <div className="max-w-2xl">
      <Link href="/profil/reglages" className="-ml-1 mb-2 inline-flex min-h-[36px] items-center gap-1 rounded-lg px-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground">
        <Icon name="chevron_left" className="h-4 w-4" />
        {t("view.back")}
      </Link>
      <DeviceStorage userId={user.id} />
    </div>
  );
}
