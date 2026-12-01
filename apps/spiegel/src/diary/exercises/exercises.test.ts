import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { createPrismaClient } from "@/lib/db"
import { createTestSite, type TestSite } from "../../../test/fixtures"
import { createWithout, setBasics, setExercise } from "../entries"
import { diaryTrashThings, purgeExpiredDiaryTrash } from "../trash"
import {
  EXERCISE_TRASH_ERRORS,
  createExercise,
  deleteExercise,
  purgeExerciseNow,
  restoreExercise,
  updateExercise,
} from "./exercises"
import { EXERCISE_ERRORS } from "./texts"
import type { ExerciseInput } from "./validation"

const db = createPrismaClient()
const ZONE = "Europe/Berlin"
const DAY_MS = 86_400_000
let site: TestSite
let other: TestSite

// Disziplinen bestätigt, damit beide Familien zur Wahl stehen (`resultFamilies`)
beforeAll(async () => {
  site = await createTestSite(db, "diary-exercises")
  other = await createTestSite(db, "diary-exercises-other")
  await db.discipline.updateMany({
    where: { id: { in: [site.disciplineId, other.disciplineId] } },
    data: { confirmedAt: new Date() },
  })
})
afterAll(async () => {
  await site.remove()
  await other.remove()
  await db.$disconnect()
})

const exercise = (extra: Partial<ExerciseInput> = {}): ExerciseInput => ({
  name: "Neuner halten",
  kind: "above",
  familyId: site.familyId,
  threshold: "9",
  scoring: "rings",
  seriesShots: null,
  note: "",
  ...extra,
})

async function created(extra: Partial<ExerciseInput> = {}, userId = site.ownerId) {
  const result = await createExercise(db, userId, exercise(extra))
  if (!("id" in result)) throw new Error(JSON.stringify(result))
  return result.id
}

async function entry(familyId = site.familyId, userId = site.ownerId) {
  const result = await createWithout(db, userId, {
    day: "2026-11-24",
    kind: "shooting",
    familyId,
    timeZone: ZONE,
  })
  if (!("id" in result)) throw new Error(result.error)
  return result.id
}

const exerciseOf = async (entryId: string) =>
  (await db.diaryEntry.findUniqueOrThrow({ where: { id: entryId }, select: { exerciseId: true } }))
    .exerciseId

describe("Übungen schreiben", () => {
  it("anlegen und ändern; Feldfehler kommen als Liste", async () => {
    const id = await created()
    expect(
      await updateExercise(db, site.ownerId, id, exercise({ kind: "series", threshold: "92" }))
    ).toBeNull()
    const row = await db.diaryExercise.findUniqueOrThrow({ where: { id } })
    expect(row).toMatchObject({ kind: "series", seriesShots: 10, scoring: "rings" })
    expect(Number(row.threshold)).toBe(92)
    expect(await createExercise(db, site.ownerId, exercise({ threshold: "12" }))).toEqual({
      fieldErrors: { threshold: [EXERCISE_ERRORS.ringsAbove] },
    })
  })

  it("ändert nur eigene Übungen", async () => {
    const id = await created()
    expect(await updateExercise(db, other.ownerId, id, exercise())).toEqual({
      error: EXERCISE_ERRORS.missing,
    })
    expect(await deleteExercise(db, other.ownerId, id)).toBe(EXERCISE_ERRORS.missing)
  })

  it("Papierkorb: löschen, zurückholen, nach 30 Tagen nicht mehr, endgültig löschen", async () => {
    const id = await created()
    expect(await deleteExercise(db, site.ownerId, id)).toBeNull()
    expect((await diaryTrashThings(db, site.ownerId)).exercises).toEqual([
      expect.objectContaining({ id, name: "Neuner halten" }),
    ])
    expect(await deleteExercise(db, site.ownerId, id)).toBe(EXERCISE_ERRORS.missing)
    expect(await restoreExercise(db, site.ownerId, id, Date.now() + 31 * DAY_MS)).toBe(
      EXERCISE_TRASH_ERRORS.expired
    )
    expect(await restoreExercise(db, site.ownerId, id)).toBeNull()
    expect(await purgeExerciseNow(db, site.ownerId, id)).toBe(EXERCISE_TRASH_ERRORS.notInTrash)
    await deleteExercise(db, site.ownerId, id)
    expect(await purgeExerciseNow(db, site.ownerId, id)).toBeNull()
    expect(await db.diaryExercise.count({ where: { id } })).toBe(0)
  })

  it("der Löschjob nimmt abgelaufene Übungen mit", async () => {
    const id = await created()
    await db.diaryExercise.update({
      where: { id },
      data: { deletedAt: new Date(Date.now() - 31 * DAY_MS) },
    })
    await purgeExpiredDiaryTrash(db, { nowMs: Date.now() })
    expect(await db.diaryExercise.count({ where: { id } })).toBe(0)
  })
})

describe("die Übung eines Eintrags", () => {
  it("wählen und lösen; nur eigene, nicht gelöschte, aus der Disziplin des Eintrags", async () => {
    const id = await created()
    const foreign = await created({ familyId: site.familyId }, other.ownerId)
    const otherFamily = await created({ familyId: other.familyId })
    const entryId = await entry()
    expect(await setExercise(db, site.ownerId, entryId, foreign)).toBe(EXERCISE_ERRORS.missing)
    expect(await setExercise(db, site.ownerId, entryId, otherFamily)).toBe(
      EXERCISE_ERRORS.wrongFamily
    )
    expect(await setExercise(db, site.ownerId, entryId, id)).toBeNull()
    expect(await exerciseOf(entryId)).toBe(id)
    expect(await setExercise(db, site.ownerId, entryId, null)).toBeNull()
    expect(await exerciseOf(entryId)).toBeNull()
    await deleteExercise(db, site.ownerId, id)
    expect(await setExercise(db, site.ownerId, entryId, id)).toBe(EXERCISE_ERRORS.missing)
  })

  it("eine andere Disziplin am Eintrag oder an der Übung löst die Übung", async () => {
    const id = await created()
    const first = await entry()
    await setExercise(db, site.ownerId, first, id)
    expect(
      await setBasics(db, site.ownerId, first, {
        day: "2026-11-24",
        kind: "shooting",
        familyId: other.familyId,
        timeZone: ZONE,
      })
    ).toBeNull()
    expect(await exerciseOf(first)).toBeNull()

    const second = await entry()
    await setExercise(db, site.ownerId, second, id)
    await updateExercise(db, site.ownerId, id, exercise({ familyId: other.familyId }))
    expect(await exerciseOf(second)).toBeNull()
  })

  it("endgültig gelöscht, verliert der Eintrag den Verweis", async () => {
    const id = await created()
    const entryId = await entry()
    await setExercise(db, site.ownerId, entryId, id)
    await deleteExercise(db, site.ownerId, id)
    expect(await exerciseOf(entryId)).toBe(id)
    await purgeExerciseNow(db, site.ownerId, id)
    expect(await exerciseOf(entryId)).toBeNull()
  })
})
