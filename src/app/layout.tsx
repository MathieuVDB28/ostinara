import type { Metadata, Viewport } from "next";
import "./fonts.css";
import "./globals.css";
import { ServiceWorkerRegistration } from "@/components/pwa";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";

/*
 * Quatre voix (src/app/fonts.css) : Plus Jakarta Sans pour le texte, Barlow
 * Condensed pour les titres et les chiffres (docs/refonte-ui.md), Bitter pour
 * ce que les gens ecrivent eux-memes, JetBrains Mono pour le chrono et le BPM,
 * dont les chiffres ne doivent pas sauter. Seules les deux premieres sont sur
 * le chemin critique de chaque page.
 */
const PRELOADED_FONTS = [
  "/fonts/barlow-condensed-600-latin.5fb5c05f.woff2",
  "/fonts/barlow-condensed-700-latin.437e5f23.woff2",
  "/fonts/barlow-condensed-800-latin.79f0f365.woff2",
  "/fonts/plus-jakarta-sans-latin.636a5ac9.woff2",
];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return {
    title: t("title"),
    description: t("description"),
    keywords: t("keywords").split(","),
    manifest: "/manifest.json",
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: "Ostinara",
    },
    formatDetection: {
      telephone: false,
    },
  };
}

export const viewport: Viewport = {
  // Ces deux valeurs sont --background clair et sombre, a la lettre :
  // #FBFAF8 laissait une couture claire au-dessus du contenu une fois
  // l'app installee sur iOS.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f4f1" },
    { media: "(prefers-color-scheme: dark)", color: "#141210" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();

  return (
    <html lang={locale} className="overflow-x-hidden" suppressHydrationWarning>
      <head>
        <link rel="apple-touch-icon" href="/icons/ios/180.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        {/*
          Plus de police d'icones : les icones sont des SVG Lucide, inclus
          dans le bundle (docs/refonte-ui.md). Les polices de texte sont
          servies par l'app : rien a demander a Google.
        */}
        {PRELOADED_FONTS.map((href) => (
          <link key={href} rel="preload" href={href} as="font" type="font/woff2" crossOrigin="anonymous" />
        ))}
      </head>
      <body
        className="font-sans antialiased bg-background text-foreground overflow-x-hidden"
      >
        {/* Sans props : la langue et les messages viennent de src/i18n/request.ts. */}
        <NextIntlClientProvider>
          <ThemeProvider>
            <ServiceWorkerRegistration />
            {children}
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
