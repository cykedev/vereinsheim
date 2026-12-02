// Was der Kasten „Übung“ im Eintrag und die Seite einer Übung je Art zeigen: die große Zahl, die Zeile darunter, eine
// Zeile je Scheibe und der Grund neben „–“. Rein, ohne React; die Wörter kommen aus `texts.ts`.

import { percentText, ringsText } from "@vereinsheim/shot-ui/format"

import type { GoalScoring } from "../goals/measure"
import type { ExerciseCardResult, ExerciseEvening } from "./measure"
import { EXERCISE_TEXTS, millimeterText, thresholdText } from "./texts"
import type { ExerciseKind } from "./validation"

/** die große Zahl eines Abends und ihr Text; null ohne Gezähltes */
export function bigLine(
  kind: ExerciseKind,
  evening: Pick<ExerciseEvening, "count" | "n" | "rate">
): { value: string; caption: string } | null {
  if (evening.rate === null) return null
  if (kind === "target")
    return { value: `${evening.count} von ${evening.n}`, caption: EXERCISE_TEXTS.cardsReached }
  return {
    value: percentText(evening.rate),
    caption: EXERCISE_TEXTS.share(kind, evening.count, evening.n),
  }
}

/** die Zeile unter der großen Zahl: beim Soll-Schnitt der Abstand im Schnitt, sonst „sicher zwischen“ */
export function subLine(
  kind: ExerciseKind,
  evening: Pick<ExerciseEvening, "low" | "high" | "gap">,
  scoring: GoalScoring
): string | null {
  if (kind === "target") {
    if (evening.gap === null) return null
    const digits = scoring === "rings" ? 0 : 1
    const shown = ringsText(Math.abs(evening.gap), digits)
    if (Math.abs(evening.gap) < (digits ? 0.05 : 0.5)) return EXERCISE_TEXTS.gapExact
    return EXERCISE_TEXTS.gap(shown, evening.gap < 0)
  }
  if (evening.low === null || evening.high === null) return null
  return EXERCISE_TEXTS.between(percentText(evening.low), percentText(evening.high))
}

/** die Zeile einer Scheibe mit Gezähltem */
export function cardLine(
  kind: ExerciseKind,
  card: ExerciseCardResult,
  scoring: GoalScoring
): string {
  if (kind === "target")
    return EXERCISE_TEXTS.targetLine(
      card.total === null ? "–" : thresholdText(card.total, scoring),
      card.count > 0,
      card.outOfReach
    )
  if (kind === "group")
    return EXERCISE_TEXTS.groupLine(
      card.count,
      card.n,
      card.spread === null ? null : millimeterText(card.spread)
    )
  return EXERCISE_TEXTS.cardLine(card.count, card.n, kind === "above" ? card.run : null)
}

/** der Grund neben „–“ in der Zeile einer Scheibe */
export function reasonText(card: ExerciseCardResult, seriesShots: number): string {
  switch (card.reason) {
    case "noSeries":
      return EXERCISE_TEXTS.noSeries(seriesShots)
    case "otherShots":
      return EXERCISE_TEXTS.otherShots
    case "noPosition":
      return EXERCISE_TEXTS.noPosition
    case "noTotal":
      return EXERCISE_TEXTS.noTotal
    default:
      return EXERCISE_TEXTS.noShots
  }
}
