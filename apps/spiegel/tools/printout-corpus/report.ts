// Reine Teile von `printout-corpus`: Einträge je Datei zählen und zwei Läufe vergleichen. Ausgaben nennen nur Zahlen und
// die ersten acht Zeichen einer Prüfsumme, nie Namen, IDs oder Daten (ADR-029).

export interface CorpusEntry {
  pages: number | null
  layout: string | null
  /** `ok` und `rejected` aus der Lesung, `failed` wenn der Leser scheiterte */
  kind: "ok" | "rejected" | "failed"
  /** Grund der Ablehnung oder Code des Fehlers */
  problem: string | null
  shots: number | null
  /** Teile, die eine stimmige Lesung weggelassen hat */
  dropped: string[]
  /** Ergebnis je Prüfung, soweit der Leser sie meldet */
  checks: Record<string, string>
}

/** je Datei unter ihrem sha256 */
export type Corpus = Record<string, CorpusEntry>

export function labelOf(entry: CorpusEntry): string {
  if (entry.kind === "ok")
    return entry.dropped.length > 0 ? `ok-dropped:${entry.dropped.join("+")}` : "ok"
  return `${entry.kind}:${entry.problem ?? "?"}`
}

const countLines = (counts: Map<string, number>) =>
  [...counts].sort(([a], [b]) => a.localeCompare(b)).map(([key, n]) => `${key}: ${n}`)

function add(counts: Map<string, number>, key: string) {
  counts.set(key, (counts.get(key) ?? 0) + 1)
}

/** Zählung je Layout und Ergebnis, dazu die Summe */
export function summarizeCorpus(corpus: Corpus): string[] {
  const counts = new Map<string, number>()
  for (const entry of Object.values(corpus)) add(counts, `${entry.layout ?? "?"} ${labelOf(entry)}`)
  return [...countLines(counts), `gesamt: ${Object.keys(corpus).length}`]
}

/** Übergänge zwischen zwei Läufen über dieselben Dateien; geänderte nur mit acht Zeichen ihrer Prüfsumme */
export function compareCorpora(
  before: Corpus,
  after: Corpus
): { transitions: string[]; changed: string[] } {
  const transitions = new Map<string, number>()
  const changed: string[] = []
  let same = 0
  let added = 0
  let missing = 0
  for (const sha of Object.keys(before).sort()) {
    const old = before[sha]
    const now = after[sha]
    if (now === undefined) {
      missing++
      continue
    }
    const from = labelOf(old)
    const to = labelOf(now)
    if (from === to && old.shots === now.shots) {
      same++
      continue
    }
    if (from === to) {
      add(transitions, `${from} → ${to} (andere Schusszahl)`)
      changed.push(`${sha.slice(0, 8)} ${from} → ${to} (${old.shots} → ${now.shots} Schuss)`)
    } else {
      add(transitions, `${from} → ${to}`)
      changed.push(`${sha.slice(0, 8)} ${from} → ${to}`)
    }
  }
  for (const sha of Object.keys(after)) if (before[sha] === undefined) added++
  const lines = countLines(transitions)
  if (same > 0) lines.push(`unverändert: ${same}`)
  if (added > 0) lines.push(`neu: ${added}`)
  if (missing > 0) lines.push(`fehlt: ${missing}`)
  return { transitions: lines, changed }
}
