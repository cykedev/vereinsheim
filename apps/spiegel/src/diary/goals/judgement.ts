// Die Urteile auf der Seite eines Ziels: „Kommst du näher?“ (W8) und „Beim Üben“ gegen sonst (W7). Die Einheit ist
// immer die Scheibe, auch bei Serien und Schüssen, denn Serien einer Scheibe hängen zusammen. „Klar“ nur mit
// Mann-Whitney unter `ALPHA` und dem Mittel in derselben Richtung (wie I2); unter der Mindestzahl kein Urteil.

import { mannWhitney, median } from "@vereinsheim/shot-core/stats"

import type { GoalCard } from "@/lib/results-read"

import { ALPHA, MIN_CARDS } from "./detail"
import type { GoalPoint, GoalRule, GoalStand } from "./measure"
import { pointsByCard } from "./reading"

export { MIN_CARDS }
export const MIN_EVENINGS = 5
export const LAST_EVENINGS = 3

const lowerIsBetter = (rule: GoalRule) => rule.measure === "spread"

/**
 * der Wert einer Scheibe für die Urteile: das Ergebnis (Scheibe, Schnitt), das Mittel ihrer Serien (Serie), der Median
 * ihrer σ (Streuung), ihr Anteil (Jeder Schuss)
 */
export function cardValue(rule: GoalRule, points: readonly GoalPoint[]): number {
  if (rule.measure === "series") return points.reduce((sum, p) => sum + p.value, 0) / points.length
  if (rule.measure === "spread") return median(points.map((p) => p.value)) as number
  return points[0].value
}

/** eine Seite eines Vergleichs: Scheiben, gezählte Einheiten mit Treffern, das Mittel der Werte der Scheiben */
export interface Side {
  cards: number
  counted: number
  hits: number
  mean: number | null
}

function side(rule: GoalRule, groups: readonly GoalPoint[][]): Side {
  const points = groups.flat()
  const shot = rule.measure === "shot"
  const values = groups.map((g) => cardValue(rule, g))
  return {
    cards: groups.length,
    counted: shot ? points.reduce((s, p) => s + (p.n ?? 0), 0) : points.length,
    hits: shot
      ? points.reduce((s, p) => s + (p.count ?? 0), 0)
      : points.filter((p) => p.hit).length,
    mean: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
  }
}

/** besser, schlechter oder gleich: klar nur mit Test und Mittel in derselben Richtung */
function verdict(
  rule: GoalRule,
  a: readonly number[],
  b: readonly number[]
): "better" | "worse" | "same" {
  const test = mannWhitney(a, b)
  if (!test || test.p >= ALPHA) return "same"
  const mean = (list: readonly number[]) => list.reduce((x, y) => x + y, 0) / list.length
  const diff = mean(a) - mean(b)
  // `u` zählt die Paare, in denen `a` über `b` liegt: unter der Hälfte liegt `a` im Rang tiefer
  const half = (a.length * b.length) / 2
  if (diff === 0 || test.u === half || diff < 0 !== test.u < half) return "same"
  return diff < 0 === lowerIsBetter(rule) ? "better" : "worse"
}

/**
 * ob neben einem Urteil das Mittel der Scheiben steht oder der Anteil an der Messlatte: beim Schnitt und wenn keine
 * Seite einen Treffer hat immer das Mittel, bei „Kommst du näher?“ auch für Scheibe
 */
export function showsMean(rule: GoalRule, a: Side, b: Side, box: "closer" | "practice"): boolean {
  return (
    rule.measure === "average" ||
    (box === "closer" && rule.measure === "card") ||
    (a.hits === 0 && b.hits === 0)
  )
}

/**
 * das Urteil, wenn die Zahl daneben es trägt: Steht der Anteil daneben, muss er in dieselbe Richtung zeigen wie das
 * Urteil über die Werte der Scheiben, sonst stünde „besser“ neben einem kleineren Anteil
 */
function shownVerdict(
  rule: GoalRule,
  result: "better" | "worse" | "same",
  a: Side,
  b: Side,
  box: "closer" | "practice"
): "better" | "worse" | "same" {
  if (result === "same" || showsMean(rule, a, b, box)) return result
  const share = (s: Side) => (s.counted ? s.hits / s.counted : 0)
  const diff = share(a) - share(b)
  return (result === "better" ? diff > 0 : diff < 0) ? result : "same"
}

export type Closer =
  | { state: "tooFew"; evenings: number }
  | { state: "closer" | "further" | "same"; last: Side; before: Side }

/** „Kommst du näher?“: die Scheiben der letzten drei Abende gegen alle davor, ab fünf Abenden */
export function closer(rule: GoalRule, stand: GoalStand): Closer {
  const groups = pointsByCard(stand)
  const days = [...new Set(groups.map((g) => g[0].day))]
  if (days.length < MIN_EVENINGS) return { state: "tooFew", evenings: days.length }
  const lastDays = new Set(days.slice(-LAST_EVENINGS))
  const last = groups.filter((g) => lastDays.has(g[0].day))
  const before = groups.filter((g) => !lastDays.has(g[0].day))
  const lastSide = side(rule, last)
  const beforeSide = side(rule, before)
  const result = shownVerdict(
    rule,
    verdict(
      rule,
      last.map((g) => cardValue(rule, g)),
      before.map((g) => cardValue(rule, g))
    ),
    lastSide,
    beforeSide,
    "closer"
  )
  return {
    state: result === "better" ? "closer" : result === "worse" ? "further" : "same",
    last: lastSide,
    before: beforeSide,
  }
}

export interface PracticeComparison {
  state: "none" | "tooFew" | "better" | "worse" | "same"
  practiced: Side
  other: Side
  /** geübte Scheiben im Zeitraum, die nicht zählen, nach Grund */
  notCounting: { excluded: number; warmup: number; other: number }
}

/**
 * „Beim Üben“: die gezählten Scheiben, die mit diesem Ziel geübt sind, gegen die übrigen gezählten, ab je fünf
 * Scheiben. `practicedCards` sind die geübten Scheiben der Familie (aus `practicedCardIds`), auch die, die nicht zählen
 */
export function practiceComparison(
  rule: GoalRule,
  stand: GoalStand,
  practicedCards: readonly GoalCard[]
): PracticeComparison {
  const ids = new Set(practicedCards.map((card) => card.id))
  const groups = pointsByCard(stand)
  const practiced = groups.filter((g) => ids.has(g[0].cardId))
  const other = groups.filter((g) => !ids.has(g[0].cardId))
  const counted = new Set(groups.map((g) => g[0].cardId))
  const notCounting = { excluded: 0, warmup: 0, other: 0 }
  for (const card of practicedCards) {
    if (counted.has(card.id)) continue
    if (card.day < rule.from || (rule.to !== null && card.day > rule.to)) continue
    if (card.excluded) notCounting.excluded++
    else if (card.warmup) notCounting.warmup++
    else notCounting.other++
  }
  const practicedSide = side(rule, practiced)
  const otherSide = side(rule, other)
  const state: PracticeComparison["state"] = !practiced.length
    ? "none"
    : practiced.length < MIN_CARDS || other.length < MIN_CARDS
      ? "tooFew"
      : shownVerdict(
          rule,
          verdict(
            rule,
            practiced.map((g) => cardValue(rule, g)),
            other.map((g) => cardValue(rule, g))
          ),
          practicedSide,
          otherSide,
          "practice"
        )
  return { state, practiced: practicedSide, other: otherSide, notCounting }
}
