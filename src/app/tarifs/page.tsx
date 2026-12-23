import { getTranslations } from "next-intl/server";
import { siteUrl } from "@/lib/blog/categories";
import { PublicShell } from "@/components/layout/public-shell";
import { PricingView } from "@/components/subscription/pricing-view";

export async function generateMetadata() {
  const t = await getTranslations("meta.pricing");
  const title = t("title");
  const description = t("description");
  const url = `${siteUrl()}/pricing`;
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url } };
}

/**
 * Les tarifs sans compte, servis a l'adresse /pricing par le middleware :
 * la meme adresse montre la page de l'app a qui est connecte.
 */
export default function PublicPricingPage() {
  return (
    <PublicShell>
      <div className="px-6 py-12 sm:py-16">
        <PricingView source="direct" />
      </div>
    </PublicShell>
  );
}
