"use server"

import { revalidatePath } from "next/cache"

import { shooterId } from "@/lib/action-guards"
import { db } from "@/lib/db"
import type { ActionResult } from "@/lib/types"

import { diarySettings } from "../settings"
import { ERRORS } from "../texts"
import {
  createExercise,
  deleteExercise,
  purgeExerciseNow,
  restoreExercise,
  updateExercise,
} from "./exercises"

// Übungen aus dem Browser: Sitzung, Tagebuch eingeschaltet, Kennungen der Form nach; die Regeln stehen in
// `exercises.ts`. Danach die Seiten des Tagebuchs neu (Abschnitt in „Ziele“, Seite der Übung, Einträge).

async function guard(): Promise<{ userId: string } | { error: string }> {
  const userId = await shooterId()
  if (!userId) return { error: ERRORS.session }
  if (!(await diarySettings(db, userId)).enabled) return { error: ERRORS.off }
  return { userId }
}

const isId = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 64 && /^[a-z0-9]+$/i.test(value)

function done(error: string | null): ActionResult {
  if (error) return { error }
  revalidatePath("/diary", "layout")
  return { success: true }
}

export async function createExerciseAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const g = await guard()
  if ("error" in g) return g
  const result = await createExercise(db, g.userId, input)
  if ("fieldErrors" in result) return { error: result.fieldErrors }
  if ("error" in result) return result
  revalidatePath("/diary", "layout")
  return { success: true, data: { id: result.id } }
}

export async function updateExerciseAction(
  exerciseId: string,
  input: unknown
): Promise<ActionResult> {
  const g = await guard()
  if ("error" in g) return g
  if (!isId(exerciseId)) return { error: ERRORS.failed }
  const result = await updateExercise(db, g.userId, exerciseId, input)
  if (result && "fieldErrors" in result) return { error: result.fieldErrors }
  return done(result?.error ?? null)
}

export async function deleteExerciseAction(exerciseId: string): Promise<ActionResult> {
  const g = await guard()
  if ("error" in g) return g
  if (!isId(exerciseId)) return { error: ERRORS.failed }
  return done(await deleteExercise(db, g.userId, exerciseId))
}

export async function restoreExerciseAction(exerciseId: string): Promise<ActionResult> {
  const g = await guard()
  if ("error" in g) return g
  if (!isId(exerciseId)) return { error: ERRORS.failed }
  return done(await restoreExercise(db, g.userId, exerciseId))
}

export async function purgeExerciseNowAction(exerciseId: string): Promise<ActionResult> {
  const g = await guard()
  if ("error" in g) return g
  if (!isId(exerciseId)) return { error: ERRORS.failed }
  return done(await purgeExerciseNow(db, g.userId, exerciseId))
}
