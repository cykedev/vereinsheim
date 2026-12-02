"use server"

import { revalidatePath } from "next/cache"

import { getDisplayTimeZone } from "@vereinsheim/lib/dateTime"

import { isRowId, shooterId } from "@/lib/action-guards"
import { db } from "@/lib/db"
import type { ActionResult } from "@/lib/types"

import { setCardPractice } from "../entries"
import { diarySettings } from "../settings"
import { ERRORS } from "../texts"
import { dayInput } from "../validation"
import {
  createGoal,
  deleteGoal,
  purgeGoalNow,
  restoreGoal,
  setGoalNote,
  setGoalOutcome,
  updateGoal,
} from "./goals"
import type { GoalCards, GoalMeasure, GoalScoring } from "./measure"
import { goalPreview, goalSuggestions } from "./queries"
import { previewLine } from "./stand-text"
import type { Suggestions } from "./suggest"
import { parseShotThreshold, parseSpreadThreshold, parseThreshold, SHOTS_MAX } from "./validation"

const MEASURES: readonly GoalMeasure[] = ["card", "series", "average", "shot", "spread"]

// Ziele aus dem Browser: Sitzung, Tagebuch eingeschaltet, Kennungen der Form nach; die Regeln stehen in `goals.ts`.
// Danach alles neu, auch Start (die Zeile zum Ziel).

async function guard(): Promise<{ userId: string; timeZone: string } | { error: string }> {
  const userId = await shooterId()
  if (!userId) return { error: ERRORS.session }
  if (!(await diarySettings(db, userId)).enabled) return { error: ERRORS.off }
  return { userId, timeZone: getDisplayTimeZone() }
}

const isId = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 64 && /^[a-z0-9]+$/i.test(value)

function done(error: string | null): ActionResult {
  if (error) return { error }
  revalidatePath("/", "layout")
  return { success: true }
}

/**
 * ein neues Ziel; aus dem Blatt einer Scheibe (`practice`) gilt es danach für diese Scheibe. Passt es nicht zu diesem
 * Abend (andere Disziplin, Zeitraum ohne den Abend, ohne Messung), bleibt das Ziel angelegt, nichts ist zugeordnet, und
 * `practiced` ist false, damit das Formular es sagt.
 */
export async function createGoalAction(
  input: unknown,
  practice: { entryId: string; cardId: string } | null = null
): Promise<ActionResult<{ id: string; practiced: boolean }>> {
  const g = await guard()
  if ("error" in g) return g
  const result = await createGoal(db, g.userId, input)
  if ("fieldErrors" in result) return { error: result.fieldErrors }
  if ("error" in result) return result
  const practiced =
    practice !== null &&
    isId(practice.entryId) &&
    isId(practice.cardId) &&
    (await setCardPractice(
      db,
      g.userId,
      practice.entryId,
      practice.cardId,
      result.id,
      g.timeZone
    )) === null
  revalidatePath("/", "layout")
  return { success: true, data: { id: result.id, practiced } }
}

export async function updateGoalAction(goalId: string, input: unknown): Promise<ActionResult> {
  const g = await guard()
  if ("error" in g) return g
  if (!isId(goalId)) return { error: ERRORS.failed }
  const result = await updateGoal(db, g.userId, goalId, input)
  if (result && "fieldErrors" in result) return { error: result.fieldErrors }
  return done(result?.error ?? null)
}

export async function saveGoalNote(goalId: string, text: string): Promise<ActionResult> {
  const g = await guard()
  if ("error" in g) return g
  if (!isId(goalId)) return { error: ERRORS.failed }
  return done(await setGoalNote(db, g.userId, goalId, text))
}

export async function saveGoalOutcome(goalId: string, outcome: unknown): Promise<ActionResult> {
  const g = await guard()
  if ("error" in g) return g
  if (!isId(goalId)) return { error: ERRORS.failed }
  return done(await setGoalOutcome(db, g.userId, goalId, outcome))
}

export async function deleteGoalAction(goalId: string): Promise<ActionResult> {
  const g = await guard()
  if ("error" in g) return g
  if (!isId(goalId)) return { error: ERRORS.failed }
  return done(await deleteGoal(db, g.userId, goalId))
}

export async function restoreGoalAction(goalId: string): Promise<ActionResult> {
  const g = await guard()
  if ("error" in g) return g
  if (!isId(goalId)) return { error: ERRORS.failed }
  return done(await restoreGoal(db, g.userId, goalId))
}

export async function purgeGoalNowAction(goalId: string): Promise<ActionResult> {
  const g = await guard()
  if ("error" in g) return g
  if (!isId(goalId)) return { error: ERRORS.failed }
  return done(await purgeGoalNow(db, g.userId, goalId))
}

/**
 * Satz und Vorschläge unter dem Formular, ohne zu speichern: die Vorschläge, sobald Disziplin, Messart, Wertung und
 * Schusszahl stimmen; der Satz erst mit gültiger Messlatte und gültigem Zeitraum (sonst `text` null)
 */
export async function previewGoalAction(input: {
  familyId: number
  from: string
  /** null: offen */
  to: string | null
  measure: GoalMeasure
  threshold: string
  scoring: GoalScoring
  /** null bei `shot` */
  shots: number | null
  cards: GoalCards
}): Promise<ActionResult<{ text: string | null; suggestions: Suggestions | null }>> {
  const g = await guard()
  if ("error" in g) return g
  const none = { success: true as const, data: { text: null, suggestions: null } }
  const base =
    isRowId(input?.familyId) &&
    MEASURES.includes(input.measure) &&
    ["rings", "decimal"].includes(input.scoring) &&
    ["all", "training", "competition"].includes(input.cards) &&
    (input.measure === "shot" ||
      (Number.isInteger(input.shots) && input.shots! >= 1 && input.shots! <= SHOTS_MAX))
  if (!base) return none
  const shots = input.measure === "shot" ? null : input.shots
  const threshold =
    typeof input.threshold !== "string"
      ? null
      : input.measure === "shot"
        ? parseShotThreshold(input.threshold, input.scoring)
        : input.measure === "spread"
          ? parseSpreadThreshold(input.threshold)
          : parseThreshold(input.threshold, input.scoring)
  const period =
    dayInput.safeParse(input.from).success &&
    (input.to === null || (dayInput.safeParse(input.to).success && input.from <= input.to))
  try {
    const suggestions = await goalSuggestions(
      db,
      g.userId,
      input.familyId,
      { measure: input.measure, scoring: input.scoring, shots },
      g.timeZone
    )
    if (threshold === null || !period) return { success: true, data: { text: null, suggestions } }
    const rule = {
      measure: input.measure,
      threshold,
      scoring: input.scoring,
      shots,
      cards: input.cards,
      from: input.from,
      to: input.to,
    }
    const stand = await goalPreview(db, g.userId, input.familyId, rule, g.timeZone)
    return { success: true, data: { text: previewLine(rule, stand), suggestions } }
  } catch {
    return none
  }
}
