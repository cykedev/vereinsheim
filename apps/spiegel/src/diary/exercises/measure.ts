// Die Messung einer Übung: je Scheibe des Eintrags, wie viele Schüsse oder Serien die Messlatte erreichen, über den
// Abend zusammen mit Wilson, und das Urteil gegen frühere Abende nur mit Test (W7). Rein, ohne Datenbank; die Schüsse
// kommen aus `resultCardShots`, die Serien aus der Projektion (`resultGoalCards`). Spiegel misst und sagt nur, was der
// Test trägt ([[spiegel-diary]]).

import { longestRun, shareAtLeast } from "@vereinsheim/shot-core/analysis"
import type { MetricShot } from "@vereinsheim/shot-core/metrics"
import type { ProjectedSeries } from "@vereinsheim/shot-core/projection"
import { compareShares, wilson } from "@vereinsheim/shot-core/stats"

import { rounded, type GoalScoring } from "../goals/measure"
import type { ExerciseKind } from "./validation"

export interface ExerciseRule {
  kind: ExerciseKind
  /** in der Wertung: je Schuss (`above`) oder je Serie (`series`) */
  threshold: number
  scoring: GoalScoring
  /** nur `series`: Schüsse einer Serie, die zählt */
  seriesShots: number | null
}

/** eine Scheibe des Eintrags, wie die Messung sie braucht */
export interface ExerciseCardInput {
  id: string
  startedAtMs: number
  /** Einschießen: zählt nicht */
  warmup: boolean
  /** zählt nicht (vom Schützen gesetzt) */
  excluded: boolean
  /** Schüsse wie am Ausdruck; nur für `above` nötig */
  shots: readonly MetricShot[]
  /** Serien der Projektion; nur für `series` nötig, null vor Version 7 */
  series: readonly ProjectedSeries[] | null
}

export type ExerciseReason = "noShots" | "noSeries"

export interface ExerciseCardResult {
  cardId: string
  startedAtMs: number
  /** Schüsse (`above`) oder Serien (`series`) über der Messlatte */
  count: number
  /** gezählte Schüsse oder Serien */
  n: number
  /** längste Folge über der Messlatte (I10), nur `above` und mit gezählten Schüssen */
  run: number | null
  /** warum nichts zählt; null, wenn etwas zählt */
  reason: ExerciseReason | null
}

export interface ExerciseEvening {
  entryId: string
  day: string
  count: number
  n: number
  /** Anteil mit Wilson; null ohne Gezähltes */
  rate: number | null
  low: number | null
  high: number | null
  /** die längste Folge des Abends mit der Schusszahl ihrer Scheibe, nur `above` */
  bestRun: { length: number; shots: number } | null
  /** die Scheiben in zeitlicher Folge, ohne Einschießen und ohne die, die nicht zählen */
  cards: ExerciseCardResult[]
  /** Scheiben des Eintrags, die nicht zählen (Einschießen, vom Schützen ausgenommen) */
  uncounted: number
}

/** mindestens so viele Schüsse bzw. Serien je Seite, damit ein Vergleich urteilt */
export const MIN_SHOTS = 20
export const MIN_SERIES = 6
/** so viele Abende davor zählt das Urteil eines Abends höchstens, mindestens zwei */
export const BEFORE_EVENINGS = 4
/** ab so vielen Abenden urteilt die Seite einer Übung: die letzten drei gegen alle davor */
export const VERDICT_EVENINGS = 5
const RECENT_EVENINGS = 3
const ALPHA = 0.05

const minOf = (rule: ExerciseRule) => (rule.kind === "above" ? MIN_SHOTS : MIN_SERIES)

function measureCard(rule: ExerciseRule, card: ExerciseCardInput): ExerciseCardResult {
  const base = { cardId: card.id, startedAtMs: card.startedAtMs }
  if (rule.kind === "above") {
    const tenths = Math.round(rule.threshold * 10)
    const share = shareAtLeast(card.shots, rule.scoring, tenths)
    if (!share) return { ...base, count: 0, n: 0, run: null, reason: "noShots" }
    const run = longestRun(card.shots, rule.scoring, tenths).length
    return { ...base, count: share.count, n: share.n, run, reason: null }
  }
  const shots = rule.seriesShots ?? 0
  const values = (card.series ?? [])
    .filter((series) => series.shots === shots)
    .map((series) => (rule.scoring === "rings" ? series.rings : series.decimal))
    .filter((value): value is number => value !== null)
  if (!values.length) return { ...base, count: 0, n: 0, run: null, reason: "noSeries" }
  const count = values.filter((value) => rounded(value, rule.scoring) >= rule.threshold).length
  return { ...base, count, n: values.length, run: null, reason: null }
}

/** Die Messung eines Abends (eines Eintrags) über seine Scheiben, ohne Einschießen und ohne die, die nicht zählen */
export function measureEvening(
  rule: ExerciseRule,
  cards: readonly ExerciseCardInput[],
  evening: { entryId: string; day: string }
): ExerciseEvening {
  const counted = cards.filter((card) => !card.warmup && !card.excluded)
  const results = counted
    .sort((a, b) => a.startedAtMs - b.startedAtMs)
    .map((card) => measureCard(rule, card))
  const count = results.reduce((sum, card) => sum + card.count, 0)
  const n = results.reduce((sum, card) => sum + card.n, 0)
  const interval = wilson(count, n)
  let bestRun: ExerciseEvening["bestRun"] = null
  for (const card of results)
    if (card.run !== null && card.n > 0 && (!bestRun || card.run > bestRun.length))
      bestRun = { length: card.run, shots: card.n }
  return {
    ...evening,
    count,
    n,
    rate: n > 0 ? count / n : null,
    low: interval?.low ?? null,
    high: interval?.high ?? null,
    bestRun,
    cards: results,
    uncounted: cards.length - counted.length,
  }
}

const pooled = (evenings: readonly ExerciseEvening[]) => ({
  count: evenings.reduce((sum, evening) => sum + evening.count, 0),
  n: evenings.reduce((sum, evening) => sum + evening.n, 0),
})

/** „klar“ nur mit p < 0,05 und beiden Seiten über der Mindestzahl; die Richtung folgt dem Unterschied */
function judge(
  rule: ExerciseRule,
  a: { count: number; n: number },
  b: { count: number; n: number }
): "up" | "down" | "same" {
  if (a.n < minOf(rule) || b.n < minOf(rule)) return "same"
  const result = compareShares(a, b)
  if (!result || result.p >= ALPHA || result.diff === 0) return "same"
  return result.diff > 0 ? "up" : "down"
}

/**
 * Ein Abend gegen bis zu vier Abende davor zusammen (`before` in zeitlicher Folge, der jüngste zuletzt; nur Abende mit
 * Gezähltem). Unter zwei Abenden davor `few`.
 */
export function eveningVerdict(
  rule: ExerciseRule,
  evening: ExerciseEvening,
  before: readonly ExerciseEvening[]
): "above" | "below" | "same" | "few" {
  const earlier = before.filter((e) => e.n > 0).slice(-BEFORE_EVENINGS)
  if (earlier.length < 2) return "few"
  const verdict = judge(rule, evening, pooled(earlier))
  return verdict === "up" ? "above" : verdict === "down" ? "below" : "same"
}

/**
 * „Gelingt sie öfter?“: die letzten drei Abende zusammen gegen alle davor zusammen (`evenings` in zeitlicher Folge),
 * ab fünf Abenden mit Gezähltem; darunter `few`. Die Anteile beider Seiten stehen auch ohne Urteil da.
 */
export function exerciseVerdict(
  rule: ExerciseRule,
  evenings: readonly ExerciseEvening[]
): {
  verdict: "better" | "worse" | "same" | "few"
  recent: number | null
  earlier: number | null
  evenings: number
} {
  const counted = evenings.filter((evening) => evening.n > 0)
  if (counted.length < VERDICT_EVENINGS)
    return { verdict: "few", recent: null, earlier: null, evenings: counted.length }
  const recent = pooled(counted.slice(-RECENT_EVENINGS))
  const earlier = pooled(counted.slice(0, -RECENT_EVENINGS))
  const verdict = judge(rule, recent, earlier)
  return {
    verdict: verdict === "up" ? "better" : verdict === "down" ? "worse" : "same",
    recent: recent.count / recent.n,
    earlier: earlier.count / earlier.n,
    evenings: counted.length,
  }
}
