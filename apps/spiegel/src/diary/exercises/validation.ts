// Eingaben einer Übung aus dem Browser, geprüft mit zod. Die Schwelle gilt je Schuss („Bleib drüber“), je Serie
// („Serien-Ziel“), für das Ergebnis der Scheibe („Soll-Schnitt“) oder als Grenze der Streuung in mm („Enge Gruppe“).
// Schüsse je Serie gelten für Serien-Ziel und Enge Gruppe, Schüsse der Scheibe nur für den Soll-Schnitt.

import { z } from "zod"

import type { GoalScoring } from "../goals/measure"
import { parseThreshold } from "../goals/validation"
import { EXERCISE_ERRORS } from "./texts"

export const NAME_MAX = 200
export const NOTE_MAX = 2000
export const SERIES_SHOTS_MAX = 20
export const DEFAULT_SERIES_SHOTS = 10
/** die Streuung rechnet erst ab drei Schuss (Katalog P5) */
export const GROUP_SERIES_MIN = 3
export const CARD_SHOTS_MAX = 200
/** Schüsse der Scheibe, wenn eine gespeicherte Übung keine trägt */
export const DEFAULT_CARD_SHOTS = 40
/** Grenzen der Streuung in mm */
export const SPREAD_MIN = 0.1
export const SPREAD_MAX = 50

export type ExerciseKind = "above" | "series" | "target" | "group"

export const exerciseInput = z.object({
  name: z.string().max(NAME_MAX + 200),
  kind: z.enum(["above", "series", "target", "group"]),
  familyId: z.number().int().positive().nullable(),
  threshold: z.string().max(20),
  scoring: z.enum(["rings", "decimal"]),
  seriesShots: z.number().int().nullable(),
  cardShots: z.number().int().nullable().default(null),
  note: z.string().max(NOTE_MAX + 200),
})

export type ExerciseInput = z.input<typeof exerciseInput>

/** eine Übung, wie sie gespeichert wird */
export interface ExerciseData {
  name: string
  kind: ExerciseKind
  familyId: number
  /** in der Wertung (je Schuss, je Serie, Ergebnis der Scheibe) oder in mm (Enge Gruppe) */
  threshold: number
  scoring: GoalScoring
  /** nur bei Serien-Ziel und Enger Gruppe, sonst null */
  seriesShots: number | null
  /** nur beim Soll-Schnitt, sonst null */
  cardShots: number | null
  note: string | null
}

export type ExerciseFieldErrors = Partial<
  Record<"name" | "familyId" | "threshold" | "seriesShots" | "cardShots" | "note", string[]>
>

/** höchster Wert eines Schusses in der Wertung */
export const shotMax = (scoring: GoalScoring) => (scoring === "rings" ? 10 : 10.9)

/** eine Streuung in mm mit höchstens einer Stelle, Komma oder Punkt; ungültig oder außerhalb der Grenzen → null */
export function parseMillimeters(raw: string): number | null {
  const text = raw.trim()
  if (!/^\d{1,3}(?:[.,]\d)?$/.test(text)) return null
  const value = Number(text.replace(",", "."))
  return value >= SPREAD_MIN && value <= SPREAD_MAX ? value : null
}

/**
 * Prüft eine Übung: Name, eine Disziplin aus `families`, die Schwelle erreichbar (je Schuss bis 10 bzw. 10,9, je Serie
 * und je Scheibe bis zu ihren Schüssen mal so viel, die Streuung zwischen 0,1 und 50 mm). Was eine Art nicht braucht
 * (Schüsse je Serie, Schüsse der Scheibe), fällt weg.
 */
export function parseExercise(
  raw: unknown,
  families: ReadonlySet<number>
): { data: ExerciseData } | { fieldErrors: ExerciseFieldErrors } | { invalid: true } {
  const parsed = exerciseInput.safeParse(raw)
  if (!parsed.success) return { invalid: true }
  const input = parsed.data
  if (input.familyId !== null && !families.has(input.familyId)) return { invalid: true }
  const errors: ExerciseFieldErrors = {}
  if (input.familyId === null) errors.familyId = [EXERCISE_ERRORS.family]
  const name = input.name.replace(/\s+/g, " ").trim()
  if (!name) errors.name = [EXERCISE_ERRORS.name]
  else if (name.length > NAME_MAX) errors.name = [EXERCISE_ERRORS.nameLong]
  const note = input.note.trim()
  if (note.length > NOTE_MAX) errors.note = [EXERCISE_ERRORS.noteLong]

  const usesSeries = input.kind === "series" || input.kind === "group"
  const seriesShots = usesSeries ? (input.seriesShots ?? DEFAULT_SERIES_SHOTS) : null
  const seriesMin = input.kind === "group" ? GROUP_SERIES_MIN : 1
  if (seriesShots !== null && (seriesShots < seriesMin || seriesShots > SERIES_SHOTS_MAX))
    errors.seriesShots = [
      input.kind === "group" ? EXERCISE_ERRORS.groupSeriesShots : EXERCISE_ERRORS.seriesShots,
    ]
  const cardShots = input.kind === "target" ? input.cardShots : null
  if (
    input.kind === "target" &&
    (cardShots === null || cardShots < 1 || cardShots > CARD_SHOTS_MAX)
  )
    errors.cardShots = [EXERCISE_ERRORS.cardShots]

  const rings = input.scoring === "rings"
  let threshold: number | null
  if (input.kind === "group") {
    threshold = parseMillimeters(input.threshold)
    if (threshold === null) errors.threshold = [EXERCISE_ERRORS.spread]
  } else {
    threshold = parseThreshold(input.threshold, input.scoring)
    if (input.kind === "series") {
      if (threshold === null)
        errors.threshold = [rings ? EXERCISE_ERRORS.ringsSeries : EXERCISE_ERRORS.tenthsSeries]
      else if (
        !errors.seriesShots &&
        threshold > (seriesShots ?? 0) * shotMax(input.scoring) + 1e-9
      )
        errors.threshold = [EXERCISE_ERRORS.tooHigh(seriesShots ?? 0)]
    } else if (input.kind === "target") {
      if (threshold === null)
        errors.threshold = [rings ? EXERCISE_ERRORS.ringsTarget : EXERCISE_ERRORS.tenthsTarget]
      else if (!errors.cardShots && threshold > (cardShots ?? 0) * shotMax(input.scoring) + 1e-9)
        errors.threshold = [EXERCISE_ERRORS.tooHighCard(cardShots ?? 0)]
    } else if (threshold === null || threshold > shotMax(input.scoring) + 1e-9) {
      errors.threshold = [rings ? EXERCISE_ERRORS.ringsAbove : EXERCISE_ERRORS.tenthsAbove]
    }
  }
  if (Object.keys(errors).length || threshold === null || input.familyId === null)
    return { fieldErrors: errors }
  return {
    data: {
      name,
      kind: input.kind,
      familyId: input.familyId,
      threshold,
      scoring: input.scoring,
      seriesShots,
      cardShots,
      note: note || null,
    },
  }
}

/** eine gespeicherte Übung als Daten (die Schwelle kommt als Decimal aus der Datenbank) */
export function storedExercise(row: {
  name: string
  kind: ExerciseKind
  familyId: number
  threshold: { toString(): string } | number
  scoring: GoalScoring
  seriesShots: number | null
  cardShots: number | null
  note: string | null
}): ExerciseData {
  const usesSeries = row.kind === "series" || row.kind === "group"
  return {
    name: row.name,
    kind: row.kind,
    familyId: row.familyId,
    threshold: Number(row.threshold.toString()),
    scoring: row.scoring,
    seriesShots: usesSeries ? (row.seriesShots ?? DEFAULT_SERIES_SHOTS) : null,
    cardShots: row.kind === "target" ? (row.cardShots ?? DEFAULT_CARD_SHOTS) : null,
    note: row.note,
  }
}
