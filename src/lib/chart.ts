/**
 * Les feuilles de paroles et d'accords, en texte simple :
 *   [Refrain]                      une partie, seule sur sa ligne
 *   [Am]Et moi je [F]joue          un accord entre crochets, devant sa syllabe
 * Accords en lettres (Am) ou en notes (Lam). Calcul pur, sans dependance.
 */

export const CHART_MAX = 20_000;

/** Le do grave a 0. Les deux ecritures de chaque note, dieses puis bemols. */
const LETTERS = {
  sharp: ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"],
  flat: ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"],
};
const SOLFEGE = {
  sharp: ["Do", "Do#", "Ré", "Ré#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"],
  flat: ["Do", "Réb", "Ré", "Mib", "Mi", "Fa", "Solb", "Sol", "Lab", "La", "Sib", "Si"],
};
const NATURAL: Record<string, number> = {
  C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11,
  Do: 0, Ré: 2, Re: 2, Mi: 4, Fa: 5, Sol: 7, La: 9, Si: 11,
};

const ROOT = "(Do|Ré|Re|Mi|Fa|Sol|La|Si|[A-G])([#b♯♭]?)";
const QUALITY = "((?:maj|min|dim|aug|sus|add|alt|omit|no|m|M|Δ|°|º|ø|\\+|-|[#b♯♭]|\\d|\\(|\\)|,|\\/(?=\\d))*)";
const CHORD = new RegExp(`^${ROOT}${QUALITY}(?:\\/${ROOT})?$`);
const NO_CHORD = /^N\.?C\.?$/i;

export function isChord(value: string): boolean {
  return value.length <= 20 && (CHORD.test(value) || NO_CHORD.test(value));
}

function noteIndex(name: string, accidental: string): number {
  const shift = accidental === "#" || accidental === "♯" ? 1 : accidental ? -1 : 0;
  return (NATURAL[name] + shift + 12) % 12;
}

function shiftNote(name: string, accidental: string, steps: number, flats: boolean): string {
  const table = name.length > 1 ? SOLFEGE : LETTERS;
  return table[flats ? "flat" : "sharp"][(noteIndex(name, accidental) + (steps % 12) + 12) % 12];
}

export function transposeChord(chord: string, steps: number, flats: boolean): string {
  const match = CHORD.exec(chord);
  if (!match || steps % 12 === 0) return chord;
  const [, root, accidental, quality, bass, bassAccidental] = match;
  return (
    shiftNote(root, accidental, steps, flats) +
    quality +
    (bass ? `/${shiftNote(bass, bassAccidental, steps, flats)}` : "")
  );
}

/** Fa, sib, mib, lab, reb majeurs et leurs relatifs mineurs s'ecrivent en bemols. */
const FLAT_MAJOR = new Set([5, 10, 3, 8, 1]);

/** Une fois transposee, la grille s'ecrit-elle en bemols ? D'apres son premier accord. */
export function prefersFlats(content: string, steps: number): boolean {
  for (const [, value] of content.matchAll(/\[([^\]\n]+)\]/g)) {
    const match = CHORD.exec(value.trim());
    if (!match) continue;
    const minor = /^(?:m(?!aj)|min|-)/.test(match[3]);
    const tonic = (noteIndex(match[1], match[2]) + (steps % 12) + 12) % 12;
    return FLAT_MAJOR.has(minor ? (tonic + 3) % 12 : tonic);
  }
  return false;
}

/** Reecrit tous les accords du texte ; les noms de parties ne bougent pas. */
export function transposeChart(content: string, steps: number): string {
  if (steps % 12 === 0) return content;
  const flats = prefersFlats(content, steps);
  return content.replace(/\[([^\]\n]+)\]/g, (whole, value: string) =>
    isChord(value.trim()) ? `[${transposeChord(value.trim(), steps, flats)}]` : whole
  );
}

export interface ChartSegment {
  chord: string | null;
  text: string;
}

export type ChartLine =
  | { type: "section"; name: string }
  | { type: "blank" }
  /** Une grille sans paroles : les accords et les barres, sur une seule ligne. */
  | { type: "grid"; tokens: { value: string; chord: boolean }[] }
  /** Des mots, chacun d'un seul tenant : un accord au milieu d'un mot ne le coupe pas. */
  | { type: "line"; words: ChartSegment[][]; hasChords: boolean };

function parseLine(raw: string): ChartLine {
  const line = raw.trimEnd();
  if (!line.trim()) return { type: "blank" };

  const alone = /^\s*\[([^\]]+)\]\s*$/.exec(line);
  if (alone && !isChord(alone[1].trim())) return { type: "section", name: alone[1].trim() };
  const comment = /^\s*\{(?:c|comment|ci|soc|sov|sob|start_of_\w+)\s*:\s*([^}]+)\}\s*$/i.exec(line);
  if (comment) return { type: "section", name: comment[1].trim() };
  const titled = /^\s*([\p{L}\d][\p{L}\d .'’-]{1,30}):\s*$/u.exec(line);
  if (titled) return { type: "section", name: titled[1].trim() };

  const bare = line.replace(/\[([^\]]+)\]/g, (whole, value: string) => (isChord(value.trim()) ? " " : whole));
  if (bare !== line && /^(?:\s|\||%|-|\/|\(?[x×]\d+\)?)*$/i.test(bare)) {
    const tokens = [...line.matchAll(/\[([^\]]+)\]|[^\s[]+/g)].map((match) => ({
      value: match[1]?.trim() ?? match[0],
      chord: match[1] !== undefined,
    }));
    return { type: "grid", tokens };
  }

  const words: ChartSegment[][] = [];
  let word: ChartSegment[] = [];
  const push = (chord: string | null, text: string) => {
    // Un mot garde l'espace qui le suit, puis le suivant commence.
    const parts = text.match(/\S+\s*|\s+/g) ?? [];
    if (parts.length === 0) {
      if (chord) word.push({ chord, text: "" });
      return;
    }
    parts.forEach((part, index) => {
      word.push({ chord: index === 0 ? chord : null, text: part });
      if (/\s$/.test(part)) {
        words.push(word);
        word = [];
      }
    });
  };

  let hasChords = false;
  let chord: string | null = null;
  let rest = 0;
  for (const match of line.matchAll(/\[([^\]]+)\]/g)) {
    const value = match[1].trim();
    if (!isChord(value)) continue;
    if (match.index > rest || chord) push(chord, line.slice(rest, match.index));
    chord = value;
    hasChords = true;
    rest = match.index + match[0].length;
  }
  push(chord, line.slice(rest));
  if (word.length > 0) words.push(word);
  return { type: "line", words, hasChords };
}

export function parseChart(content: string, steps = 0): ChartLine[] {
  const text = transposeChart(content.replace(/\r\n?/g, "\n"), steps);
  return (
    text
      .split("\n")
      // Les autres directives ChordPro ({title: …}, {eoc}) ne s'affichent pas.
      .filter((line) => !/^\s*\{(?!(?:c|comment|ci|soc|sov|sob|start_of_\w+)\s*:)[^}]*\}\s*$/i.test(line))
      .map(parseLine)
  );
}

/** Une ligne qui ne porte que des accords, comme on les trouve au-dessus des paroles. */
function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/);
  if (!tokens[0]) return false;
  let chords = 0;
  for (const token of tokens) {
    if (isChord(token)) chords++;
    else if (!/^(?:\||\|\||%|-|\/|\(?[x×]\d+\)?)$/i.test(token)) return false;
  }
  return chords > 0;
}

function bracketChords(line: string): string {
  return line.trim().replace(/\S+/g, (token) => (isChord(token) ? `[${token}]` : token));
}

/**
 * Un texte colle avec les accords sur la ligne du dessus : chaque accord passe
 * entre crochets, a sa colonne. Un texte deja entre crochets ressort tel quel.
 */
export function convertChordsAbove(input: string): string {
  const lines = input.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!isChordLine(line)) {
      out.push(line);
      continue;
    }
    const lyrics = lines[i + 1];
    const under =
      lyrics !== undefined && lyrics.trim() !== "" && !isChordLine(lyrics) && !/[[\]{}]/.test(lyrics) && !/:\s*$/.test(lyrics);
    if (!under) {
      out.push(bracketChords(line));
      continue;
    }
    let merged = lyrics;
    const chords = [...line.matchAll(/\S+/g)].filter((match) => isChord(match[0]));
    merged = merged.padEnd(chords[chords.length - 1].index, " ");
    for (const match of chords.reverse()) {
      // Tombe sur l'espace juste avant un mot : c'est ce mot qu'il porte.
      const at = /^\s\S/.test(merged.slice(match.index, match.index + 2)) ? match.index + 1 : match.index;
      merged = `${merged.slice(0, at)}[${match[0]}]${merged.slice(at)}`;
    }
    out.push(merged);
    i++;
  }
  return out.join("\n");
}

/** Les accords de la feuille, dans l'ordre ou ils arrivent, sans doublon. */
export function chartChords(content: string): string[] {
  const found = [...content.matchAll(/\[([^\]\n]+)\]/g)].map((match) => match[1].trim()).filter(isChord);
  return [...new Set(found)];
}
