// Die Messung einer Übung: je Scheibe des Eintrags, wie viele Schüsse, Serien oder Scheiben die Messlatte erreichen,
// über den Abend zusammen mit Wilson, und das Urteil gegen frühere Abende nur mit Test (W7). Dazu beim Soll-Schnitt der
// Schuss, ab dem das Ergebnis nicht mehr zu erreichen war (W5), bei der Engen Gruppe die Streuung je Serie (P5). Rein,
// ohne Datenbank; Schüsse und Summen kommen aus `results-read`. Spiegel misst und sagt nur, was der Test trägt
// ([[spiegel-diary]]).

import { longestRun, shareAtLeast } from "@vereinsheim/shot-core/analysis"
import {
  computeMetric,
  inShotOrder,
  metricByKey,
  type MetricDefinition,
  type MetricShot,
} from "@vereinsheim/shot-core/metrics"
import type { ProjectedSeries } from "@vereinsheim/shot-core/projection"
import { compareShares, wilson } from "@vereinsheim/shot-core/stats"

import { rounded, type GoalScoring } from "../goals/measure"
import type { ExerciseKind } from "./validation"

export interface ExerciseRule {
  kind: ExerciseKind
  /** in der Wertung: je Schuss (`above`), je Serie (`series`), Ergebnis der Scheibe (`target`); in mm (`group`) */
  threshold: number
  scoring: GoalScoring
  /** `series` und `group`: Schüsse einer Serie, die zählt */
  seriesShots: number | null
  /** `target`: Schüsse der Scheibe, die zählt */
  cardShots: number | null
}

/** eine Scheibe des Eintrags, wie die Messung sie braucht */
export interface ExerciseCardInput {
  id: string
  startedAtMs: number
  /** Einschießen: zählt nicht */
  warmup: boolean
  /** zählt nicht (vom Schützen gesetzt) */
  excluded: boolean
  /** Schüsse wie am Ausdruck; für `above`, `target` (Schuss außer Reichweite) und `group` */
  shots: readonly MetricShot[]
  /** Serien der Projektion; nur für `series` nötig, null vor Version 7 */
  series: readonly ProjectedSeries[] | null
  /** Wertungsschüsse wie am Ausdruck (`printedShots`); für `target` */
  printedShots: number
  /** Gesamtergebnis in ganzen Ringen und in Zehnteln (Zehntel × 10); für `target` */
  totals: { rings: number | null; decimalTenths: number | null }
}

export type ExerciseReason = "noShots" | "noSeries" | "otherShots" | "noPosition" | "noTotal"

export interface ExerciseCardResult {
  cardId: string
  startedAtMs: number
  /** Schüsse (`above`) oder Serien (`series`) über der Messlatte */
  count: number
  /** gezählte Schüsse oder Serien */
  n: number
  /** längste Folge über der Messlatte (I10), nur `above` und mit gezählten Schüssen */
  run: number | null
  /** Ergebnis der Scheibe in der Wertung, nur `target` */
  total: number | null
  /** ab diesem Wertungsschuss war das Ergebnis nicht mehr zu erreichen (W5), nur `target` und verfehlt */
  outOfReach: number | null
  /** Streuung der ganzen Scheibe in mm (P5), nur `group` */
  spread: number | null
  /** Streuung je gezählter Serie in mm, nur `group` */
  seriesSpreads: readonly number[]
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
  /** Mittel von Ergebnis minus Ziel über die gezählten Scheiben, nur `target` */
  gap: number | null
  /** Mittel der Schüsse „außer Reichweite“ über die verfehlten Scheiben, nur `target` */
  outOfReach: number | null
  /** Mittel der Streuung über alle gezählten Serien in mm, nur `group` */
  spread: number | null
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

/** höchster Wert eines Schusses in Zehnteln: 10,9 bzw. Ring 10 */
const maxTenths = (scoring: GoalScoring) => (scoring === "rings" ? 100 : 109)

/** Wert eines Schusses in Zehnteln in der Wertung; null ohne Wert */
const tenthsOf = (shot: MetricShot, scoring: GoalScoring) =>
  scoring === "rings" ? (shot.ring === null ? null : shot.ring * 10) : shot.decimalTenths

/**
 * Ab welchem Wertungsschuss (Nummer in Abgabefolge, wie `shotNumbers`) ein Ergebnis nicht mehr zu erreichen war (W5):
 * nach k Schuss die Summe plus die Restschüsse mal Höchstwert (10,9 bzw. Ring 10) unter dem Ziel. Null, wenn es bis zum
 * letzten Schuss erreichbar blieb, ohne Wertungsschuss oder wenn einem Schuss der Wert fehlt. Ziel in Zehnteln.
 */
export function outOfReachAt(
  shots: readonly MetricShot[],
  scoring: GoalScoring,
  targetTenths: number,
  plannedShots: number
): number | null {
  const match = inShotOrder(shots.filter((shot) => shot.kind === "match"))
  if (!match.length) return null
  let sum = 0
  for (const [i, shot] of match.entries()) {
    const value = tenthsOf(shot, scoring)
    if (value === null) return null
    sum += value
    const left = plannedShots - (i + 1)
    if (left < 0) return null
    if (sum + left * maxTenths(scoring) < targetTenths) return i + 1
  }
  return null
}

const SIGMA = metricByKey("group.sigma") as MetricDefinition
/**
 * Streuung auf eine Stelle wie gezeigt (`millimeterText`: erst zwölf gültige Stellen, dann kaufmännisch), damit 6,04 mm
 * nicht über 6,0 mm liegt und eine gezeigte 6,0 nie anders zählt als eine Grenze von 6,0
 */
const spreadShown = (mm: number) => Math.round(Number((mm * 10).toPrecision(12))) / 10

const empty = { run: null, total: null, outOfReach: null, spread: null, seriesSpreads: [] }

function measureCard(rule: ExerciseRule, card: ExerciseCardInput): ExerciseCardResult {
  const base = { cardId: card.id, startedAtMs: card.startedAtMs, ...empty }
  if (rule.kind === "target") {
    if (card.printedShots !== rule.cardShots)
      return { ...base, count: 0, n: 0, reason: "otherShots" }
    const raw =
      rule.scoring === "rings"
        ? card.totals.rings
        : card.totals.decimalTenths === null
          ? null
          : card.totals.decimalTenths / 10
    if (raw === null) return { ...base, count: 0, n: 0, reason: "noTotal" }
    const total = rounded(raw, rule.scoring)
    const reached = total >= rule.threshold
    return {
      ...base,
      count: reached ? 1 : 0,
      n: 1,
      total,
      outOfReach: reached
        ? null
        : outOfReachAt(
            card.shots,
            rule.scoring,
            Math.round(rule.threshold * 10),
            rule.cardShots ?? 0
          ),
      reason: null,
    }
  }
  if (rule.kind === "group") {
    const match = card.shots.filter((shot) => shot.kind === "match")
    const placed = match.filter((shot) => shot.xUm !== null && shot.yUm !== null)
    // unter drei Schüssen mit Lage rechnet keine Streuung (P5)
    if (placed.length < 3) return { ...base, count: 0, n: 0, reason: "noPosition" }
    const bySeries = new Map<number, MetricShot[]>()
    for (const shot of match)
      if (shot.series !== null)
        bySeries.set(shot.series, [...(bySeries.get(shot.series) ?? []), shot])
    const spreads = [...bySeries.entries()]
      .sort(([a], [b]) => a - b)
      .filter(([, shots]) => shots.length === rule.seriesShots)
      .map(([, shots]) => computeMetric(SIGMA, shots))
      .filter((value): value is number => value !== null)
    const spread = computeMetric(SIGMA, match)
    if (!spreads.length) return { ...base, count: 0, n: 0, spread, reason: "noSeries" }
    const count = spreads.filter((mm) => spreadShown(mm) <= rule.threshold).length
    return { ...base, count, n: spreads.length, spread, seriesSpreads: spreads, reason: null }
  }
  if (rule.kind === "above") {
    const tenths = Math.round(rule.threshold * 10)
    const share = shareAtLeast(card.shots, rule.scoring, tenths)
    if (!share) return { ...base, count: 0, n: 0, reason: "noShots" }
    const run = longestRun(card.shots, rule.scoring, tenths).length
    return { ...base, count: share.count, n: share.n, run, reason: null }
  }
  const shots = rule.seriesShots ?? 0
  const values = (card.series ?? [])
    .filter((series) => series.shots === shots)
    .map((series) => (rule.scoring === "rings" ? series.rings : series.decimal))
    .filter((value): value is number => value !== null)
  if (!values.length) return { ...base, count: 0, n: 0, reason: "noSeries" }
  const count = values.filter((value) => rounded(value, rule.scoring) >= rule.threshold).length
  return { ...base, count, n: values.length, reason: null }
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
  const mean = (values: readonly number[]) =>
    values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null
  const totals = results.flatMap((card) => (card.total === null ? [] : [card.total]))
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
    gap: rule.kind === "target" ? mean(totals.map((total) => total - rule.threshold)) : null,
    outOfReach: mean(
      results.flatMap((card) => (card.outOfReach === null ? [] : [card.outOfReach]))
    ),
    spread: mean(results.flatMap((card) => card.seriesSpreads)),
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
