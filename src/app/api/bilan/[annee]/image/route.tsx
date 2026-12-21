import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";
import { getYearRecap } from "@/lib/actions/year-recap";
import { instrumentLabel } from "@/lib/instruments";
import { recapHighlights } from "@/lib/year-recap";
import { formatHighlight, formatRecapHours } from "@/lib/year-recap-format";

/*
 * L'image du bilan de l'annee, au format story (1080 × 1920), pour Insta,
 * TikTok ou WhatsApp. Celle de la personne connectee seulement : elle se
 * genere a la demande et ne se met pas en cache.
 */

const INK = "#1c1a17";
const PAPER = "#f6f4f1";
const AMBER = "#8a5214";
const AMBER_LIGHT = "#e0a34a";
const SAND = "#d9cfbf";

/** Une police Google, limitee aux glyphes de l'image (comme l'image OG de l'accueil). */
async function loadFont(family: string, weight: number, text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weight}&text=${encodeURIComponent(text)}`
    ).then((response) => response.text());
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    if (!url) return null;
    return await fetch(url).then((response) => response.arrayBuffer());
  } catch {
    return null;
  }
}

export async function GET(_request: Request, { params }: { params: Promise<{ annee: string }> }) {
  const { annee } = await params;
  if (!/^\d{4}$/.test(annee)) return new Response("Not found", { status: 404 });

  const result = await getYearRecap(Number(annee));
  if (!result) return new Response("Not found", { status: 404 });

  const { recap, username } = result;
  const t = await getTranslations("yearRecap");
  const te = await getTranslations("enums");

  const stats = recapHighlights(recap).map((h) => formatHighlight(h.kind, h.value, t));
  const topInstrument = recap.practice.instruments[0];
  const rows = [
    recap.songOfYear && { label: t("end.song"), value: recap.songOfYear.title },
    recap.listening.favorite && { label: t("end.album"), value: recap.listening.favorite.album },
    topInstrument && {
      label: t("end.instrument"),
      value: `${instrumentLabel({ instrument: topInstrument.instrument, custom_label: null }, te)} · ${formatRecapHours(topInstrument.minutes, t)}`,
    },
  ].filter((row): row is { label: string; value: string } => !!row);

  const eyebrow = t("image.eyebrow");
  const handle = username ? `@${username}` : "";
  const allText = [eyebrow, handle, String(recap.year), ...stats.flatMap((s) => [s.value, s.label]), ...rows.flatMap((r) => [r.label, r.value]), "Ostinaraostinara.app"].join("");
  // Le surtitre est en capitales : le sous-ensemble de la police doit les avoir.
  const glyphs = allText + allText.toUpperCase();

  const [display, serif, sans, sansBold] = await Promise.all([
    loadFont("Barlow Condensed", 700, glyphs),
    loadFont("Bitter", 500, "Ostinara"),
    loadFont("Plus Jakarta Sans", 400, glyphs),
    loadFont("Plus Jakarta Sans", 700, glyphs),
  ]);
  const fonts = [
    display && { name: "Display", data: display, weight: 700 as const, style: "normal" as const },
    serif && { name: "Serif", data: serif, weight: 500 as const, style: "normal" as const },
    sans && { name: "Sans", data: sans, weight: 400 as const, style: "normal" as const },
    sansBold && { name: "Sans", data: sansBold, weight: 700 as const, style: "normal" as const },
  ].filter((font): font is NonNullable<typeof font> => !!font);

  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          gap: 54,
          padding: "96px 78px 78px",
          background: INK,
          color: PAPER,
          fontFamily: "Sans",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 38 }}>
          <span style={{ fontWeight: 700, letterSpacing: 4, textTransform: "uppercase", color: AMBER_LIGHT }}>{eyebrow}</span>
          <span style={{ color: SAND }}>{handle}</span>
        </div>
        <div style={{ display: "flex", fontFamily: "Display", fontSize: 360, lineHeight: 0.9, color: AMBER_LIGHT }}>{recap.year}</div>
        <div style={{ display: "flex", flexWrap: "wrap", rowGap: 48 }}>
          {stats.map((stat) => (
            <div key={stat.label} style={{ display: "flex", flexDirection: "column", width: "50%" }}>
              <span style={{ fontFamily: "Display", fontSize: 144, lineHeight: 0.9 }}>{stat.value}</span>
              <span style={{ fontSize: 36, color: SAND, marginTop: 12 }}>{stat.label}</span>
            </div>
          ))}
        </div>
        {rows.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 18, background: AMBER, borderRadius: 48, padding: "42px 48px", fontSize: 40 }}>
            {rows.map((row) => (
              <div key={row.label} style={{ display: "flex", justifyContent: "space-between", gap: 24 }}>
                <span>{row.label}</span>
                <span style={{ fontWeight: 700, maxWidth: 520, textAlign: "right" }}>{row.value}</span>
              </div>
            ))}
          </div>
        )}
        <div style={{ marginTop: "auto", display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <span style={{ fontFamily: "Serif", fontSize: 66 }}>Ostinara</span>
          <span style={{ fontSize: 36, color: SAND }}>ostinara.app</span>
        </div>
      </div>
    ),
    { width: 1080, height: 1920, fonts }
  );
  image.headers.set("Cache-Control", "private, no-store");
  return image;
}
