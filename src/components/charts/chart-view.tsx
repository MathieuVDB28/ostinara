import { parseChart } from "@/lib/chart";

interface ChartViewProps {
  content: string;
  /** En demi-tons. */
  transpose?: number;
  className?: string;
}

/**
 * Une feuille a lire : accords au-dessus des syllabes, parties en titres. Tout
 * est en `em` : la taille se regle par la police du conteneur.
 */
export function ChartView({ content, transpose = 0, className = "" }: ChartViewProps) {
  return (
    <div className={`leading-snug ${className}`}>
      {parseChart(content, transpose).map((line, index) => {
        if (line.type === "blank") return <div key={index} className="h-[0.9em]" />;
        if (line.type === "section") {
          return (
            <p
              key={index}
              className="mb-[0.2em] mt-[0.6em] font-display text-[0.85em] font-bold uppercase tracking-[0.04em] text-muted-foreground first:mt-0"
            >
              {line.name}
            </p>
          );
        }
        if (line.type === "grid") {
          return (
            <p key={index} className="flex flex-wrap gap-x-[0.6em] py-[0.15em]">
              {line.tokens.map((token, i) => (
                <span key={i} className={token.chord ? "font-bold text-primary" : "text-muted-foreground"}>
                  {token.value}
                </span>
              ))}
            </p>
          );
        }
        return (
          <p key={index} className="flex flex-wrap items-end">
            {line.words.map((word, w) => (
              <span key={w} className="inline-flex max-w-full items-end">
                {word.map((segment, s) => (
                  <span key={s} className="inline-flex min-w-0 flex-col">
                    {line.hasChords && (
                      <span className="h-[1.3em] whitespace-pre pr-[0.35em] text-[0.85em] font-bold text-primary">
                        {segment.chord ?? ""}
                      </span>
                    )}
                    <span className="min-h-[1.3em] whitespace-pre-wrap break-words">{segment.text}</span>
                  </span>
                ))}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
