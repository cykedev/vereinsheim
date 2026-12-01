// Eingaben einer Übung aus dem Browser, geprüft mit zod. Die Schwelle gilt je Schuss („Bleib drüber“) oder je Serie
// („Serien-Ziel“), die Schüsse je Serie nur beim Serien-Ziel.

import { z } from "zod"

import type { GoalScoring } from "../goals/measure"
import { parseThreshold } from "../goals/validation"
import { EXERCISE_ERRORS } from "./texts"

export const NAME_MAX = 200
export const NOTE_MAX = 2000
export const SERIES_SHOTS_MAX = 20
export const DEFAULT_SERIES_SHOTS = 10

export type ExerciseKind = "above" | "series"

export const exerciseInput = z.object({
  name: z.string().max(NAME_MAX + 200),
  kind: z.enum(["above", "series"]),
  familyId: z.number().int().positive().nullable(),
  threshold: z.string().max(20),
  scoring: z.enum(["rings", "decimal"]),
  seriesShots: z.number().int().nullable(),
  note: z.string().max(NOTE_MAX + 200),
})

export type ExerciseInput = z.input<typeof exerciseInput>

/** eine Übung, wie sie gespeichert wird */
export interface ExerciseData {
  name: string
  kind: ExerciseKind
  familyId: number
  threshold: number
  scoring: GoalScoring
  /** nur beim Serien-Ziel, sonst null */
  seriesShots: number | null
  note: string | null
}

export type ExerciseFieldErrors = Partial<
  Record<"name" | "familyId" | "threshold" | "seriesShots" | "note", string[]>
>

/** höchster Wert eines Schusses in der Wertung */
const shotMax = (scoring: GoalScoring) => (scoring === "rings" ? 10 : 10.9)

/**
 * Prüft eine Übung: Name, eine Disziplin aus `families`, die Schwelle erreichbar (je Schuss bis 10 bzw. 10,9, je Serie
 * bis zu den Schüssen je Serie mal so viel). Beim „Bleib drüber“ fallen mitgeschickte Schüsse je Serie weg.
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
  const series = input.kind === "series"
  const seriesShots = series ? (input.seriesShots ?? DEFAULT_SERIES_SHOTS) : null
  if (seriesShots !== null && (seriesShots < 1 || seriesShots > SERIES_SHOTS_MAX))
    errors.seriesShots = [EXERCISE_ERRORS.seriesShots]
  const threshold = parseThreshold(input.threshold, input.scoring)
  const rings = input.scoring === "rings"
  if (series) {
    if (threshold === null)
      errors.threshold = [rings ? EXERCISE_ERRORS.ringsSeries : EXERCISE_ERRORS.tenthsSeries]
    else if (!errors.seriesShots && threshold > (seriesShots ?? 0) * shotMax(input.scoring) + 1e-9)
      errors.threshold = [EXERCISE_ERRORS.tooHigh(seriesShots ?? 0)]
  } else if (threshold === null || threshold > shotMax(input.scoring) + 1e-9) {
    errors.threshold = [rings ? EXERCISE_ERRORS.ringsAbove : EXERCISE_ERRORS.tenthsAbove]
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
  note: string | null
}): ExerciseData {
  return {
    name: row.name,
    kind: row.kind,
    familyId: row.familyId,
    threshold: Number(row.threshold.toString()),
    scoring: row.scoring,
    seriesShots: row.kind === "series" ? (row.seriesShots ?? DEFAULT_SERIES_SHOTS) : null,
    note: row.note,
  }
}
