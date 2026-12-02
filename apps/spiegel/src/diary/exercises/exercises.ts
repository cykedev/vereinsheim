// Was der Schütze an einer Übung ändert: anlegen, ändern, Papierkorb. Jede Funktion prüft das eigene Konto und die
// Übung selbst; Prüfen und Schreiben stehen in einer Transaktion (conventions §9). Rückgabe: null bei Erfolg, sonst der
// Grund in Worten (Feldfehler beim Anlegen und Ändern als Liste je Feld).

import type { Prisma } from "@/generated/prisma/client"
import type { Db } from "@/lib/db"
import { resultFamilies } from "@/lib/results-read"

import { ERRORS } from "../texts"
import { DIARY_TRASH_DAYS } from "../trash"
import { EXERCISE_ERRORS } from "./texts"
import { parseExercise, type ExerciseData, type ExerciseFieldErrors } from "./validation"

type Tx = Prisma.TransactionClient

const DAY_MS = 86_400_000

export const EXERCISE_TRASH_ERRORS = {
  notInTrash: "Diese Übung liegt nicht mehr im Papierkorb.",
  expired: "Die 30 Tage sind um. Die Übung lässt sich nicht mehr wiederherstellen.",
} as const

export type ExerciseWrite = { error: string } | { fieldErrors: ExerciseFieldErrors }

/** die eigene Übung, nicht im Papierkorb, gesperrt für diese Transaktion */
async function lockExercise(tx: Tx, userId: string, exerciseId: string): Promise<boolean> {
  const [row] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "DiaryExercise" WHERE id = ${exerciseId} AND "userId" = ${userId} AND "deletedAt" IS NULL FOR UPDATE`
  return Boolean(row)
}

async function run(db: Db, change: (tx: Tx) => Promise<string | null>): Promise<string | null> {
  try {
    return await db.$transaction(change, { isolationLevel: "Serializable" })
  } catch {
    return ERRORS.failed
  }
}

const columns = (data: ExerciseData) => ({
  name: data.name,
  kind: data.kind,
  familyId: data.familyId,
  threshold: data.threshold,
  scoring: data.scoring,
  seriesShots: data.seriesShots,
  cardShots: data.cardShots,
  note: data.note,
})

/** prüft gegen die Disziplinen zur Wahl; die gespeicherte einer Übung gilt weiter, auch wenn sie nicht mehr angeboten wird */
async function checked(db: Db, userId: string, raw: unknown, stored: number | null = null) {
  const families = new Set((await resultFamilies(db, userId)).map((family) => family.id))
  if (stored !== null) families.add(stored)
  return parseExercise(raw, families)
}

/** eine neue Übung; die Kennung oder der Grund */
export async function createExercise(
  db: Db,
  userId: string,
  raw: unknown
): Promise<{ id: string } | ExerciseWrite> {
  const parsed = await checked(db, userId, raw)
  if ("invalid" in parsed) return { error: ERRORS.failed }
  if ("fieldErrors" in parsed) return parsed
  try {
    const exercise = await db.diaryExercise.create({
      data: { userId, ...columns(parsed.data) },
      select: { id: true },
    })
    return { id: exercise.id }
  } catch {
    return { error: ERRORS.failed }
  }
}

/**
 * Name, Art, Messlatte, Disziplin und Notiz als Ganzes. Wechselt die Disziplin, verlieren Einträge einer anderen
 * Disziplin die Übung in derselben Transaktion (eine Übung misst nur in ihrer Disziplin).
 */
export async function updateExercise(
  db: Db,
  userId: string,
  exerciseId: string,
  raw: unknown
): Promise<null | ExerciseWrite> {
  const row = await db.diaryExercise.findFirst({
    where: { id: exerciseId, userId, deletedAt: null },
    select: { familyId: true },
  })
  if (!row) return { error: EXERCISE_ERRORS.missing }
  const parsed = await checked(db, userId, raw, row.familyId)
  if ("invalid" in parsed) return { error: ERRORS.failed }
  if ("fieldErrors" in parsed) return parsed
  const error = await run(db, async (tx) => {
    if (!(await lockExercise(tx, userId, exerciseId))) return EXERCISE_ERRORS.missing
    await tx.diaryExercise.update({ where: { id: exerciseId }, data: columns(parsed.data) })
    await tx.diaryEntry.updateMany({
      where: {
        userId,
        exerciseId,
        OR: [{ familyId: null }, { NOT: { familyId: parsed.data.familyId } }],
      },
      data: { exerciseId: null },
    })
    return null
  })
  return error ? { error } : null
}

/** in den Papierkorb; Einträge behalten den Verweis, zeigen die Übung aber nicht */
export async function deleteExercise(
  db: Db,
  userId: string,
  exerciseId: string
): Promise<string | null> {
  const { count } = await db.diaryExercise.updateMany({
    where: { id: exerciseId, userId, deletedAt: null },
    data: { deletedAt: new Date() },
  })
  return count === 1 ? null : EXERCISE_ERRORS.missing
}

/** aus dem Papierkorb zurück, solange die 30 Tage nicht um sind */
export async function restoreExercise(
  db: Db,
  userId: string,
  exerciseId: string,
  nowMs = Date.now()
): Promise<string | null> {
  const row = await db.diaryExercise.findFirst({
    where: { id: exerciseId, userId, deletedAt: { not: null } },
    select: { deletedAt: true },
  })
  if (!row) return EXERCISE_TRASH_ERRORS.notInTrash
  if (row.deletedAt!.getTime() + DIARY_TRASH_DAYS * DAY_MS <= nowMs)
    return EXERCISE_TRASH_ERRORS.expired
  const { count } = await db.diaryExercise.updateMany({
    where: { id: exerciseId, userId, deletedAt: row.deletedAt },
    data: { deletedAt: null },
  })
  return count === 1 ? null : EXERCISE_TRASH_ERRORS.notInTrash
}

/** sofort endgültig löschen, nur aus dem Papierkorb; Einträge verlieren den Verweis (Fremdschlüssel) */
export async function purgeExerciseNow(
  db: Db,
  userId: string,
  exerciseId: string
): Promise<string | null> {
  const { count } = await db.diaryExercise.deleteMany({
    where: { id: exerciseId, userId, deletedAt: { not: null } },
  })
  return count === 1 ? null : EXERCISE_TRASH_ERRORS.notInTrash
}
