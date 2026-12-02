// Vorschläge für die Messlatte eines Ziels: üblich, bestes Viertel, bestes Zehntel über die Scheiben der Familie der
// letzten 180 Tage. Rein, über `resultGoalCards` (Projektion, keine Schüsse, ADR-031). Es zählen dieselben Scheiben
// wie in der Messung: ohne Einschießen und ohne „zählt nicht“, aber jede Art.

import { quantile } from "@vereinsheim/shot-core/stats"

import type { GoalCard } from "@/lib/results-read"

import { roundedSigma, type GoalMeasure, type GoalScoring } from "./measure"
import { unitOf, type GoalUnit } from "./unit"
import { SPREAD_MAX, SPREAD_MIN } from "./validation"

export const SUGGEST_DAYS = 180
export const SUGGEST_MIN = 10

export interface Suggestions {
  /** wie viele Werte: Scheiben, Serien oder Schüsse */
  n: number
  unit: GoalUnit
  usual: number
  quarter: number
  tenth: number
}

/** auf eine Stelle, über zwölf gültige Stellen (conventions §9: nicht `toFixed` an der Hälfte) */
const oneDecimal = (value: number) => Math.round(Number((value * 10).toPrecision(12))) / 10
const whole = (value: number) => Math.round(Number(value.toPrecision(12)))

/** die Werte, aus denen die Vorschläge kommen; bei `shot` die Werte der Schüsse in der Wertung */
function valuesOf(
  rule: { measure: GoalMeasure; scoring: GoalScoring; shots: number | null },
  cards: readonly GoalCard[]
): number[] {
  const counted = cards.filter((card) => !card.warmup && !card.excluded)
  const out: number[] = []
  for (const card of counted) {
    if (rule.measure === "shot") {
      for (const [tenths, count] of card.shotValues?.[rule.scoring] ?? [])
        for (let i = 0; i < count; i++) out.push(tenths / 10)
      continue
    }
    if (rule.measure === "series" || rule.measure === "spread") {
      for (const series of card.series ?? []) {
        if (series.shots !== rule.shots) continue
        const value =
          rule.measure === "spread"
            ? series.sigmaMm === null || series.sigmaMm === undefined
              ? null
              : roundedSigma(series.sigmaMm)
            : series[rule.scoring]
        if (value !== null) out.push(value)
      }
      continue
    }
    const value = card[rule.scoring]
    if (card.shots === rule.shots && value !== null) out.push(value)
  }
  return out
}

/**
 * Median, Quantil 0,75 und 0,9 der Werte (bei der Streuung, wo kleiner besser ist, 0,5, 0,25 und 0,1), gerundet wie die
 * Messlatte: ganze Ringe ganz, Zehntel und mm auf eine Stelle, eine Streuung in den Grenzen der Messlatte. Unter
 * zehn Werten null.
 */
export function thresholdSuggestions(
  rule: { measure: GoalMeasure; scoring: GoalScoring; shots: number | null },
  cards: readonly GoalCard[]
): Suggestions | null {
  const values = valuesOf(rule, cards)
  if (values.length < SUGGEST_MIN) return null
  const lower = rule.measure === "spread"
  const round = rule.measure === "spread" || rule.scoring === "decimal" ? oneDecimal : whole
  // eine Streuung nur in den Grenzen, die das Speichern annimmt
  const clamp = (value: number) =>
    lower ? Math.min(SPREAD_MAX, Math.max(SPREAD_MIN, value)) : value
  const at = (p: number) => clamp(round(quantile(values, lower ? 1 - p : p) as number))
  return {
    n: values.length,
    unit: unitOf(rule.measure),
    usual: at(0.5),
    quarter: at(0.75),
    tenth: at(0.9),
  }
}
