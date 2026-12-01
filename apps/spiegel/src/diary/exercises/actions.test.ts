import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { db } from "@/lib/db"

import { createTestSite, type TestSite } from "../../../test/fixtures"
import { createWithout } from "../entries"
import { setDiaryEnabled } from "../settings"
import { ERRORS } from "../texts"
import { EXERCISE_ERRORS } from "./texts"

const mocks = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role: string } },
}))
vi.mock("@/lib/auth-helpers", () => ({ getAuthSession: async () => mocks.session }))
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))

const { createExerciseAction, updateExerciseAction, deleteExerciseAction } =
  await import("./actions")
const { saveEntryExercise } = await import("../actions")

let site: TestSite
let other: TestSite
const input = () => ({
  name: "Neuner halten",
  kind: "above",
  familyId: site.familyId,
  threshold: "9",
  scoring: "rings",
  seriesShots: null,
  note: "",
})

beforeAll(async () => {
  site = await createTestSite(db, "exercise-actions")
  other = await createTestSite(db, "exercise-actions-other")
  await db.discipline.update({
    where: { id: site.disciplineId },
    data: { confirmedAt: new Date() },
  })
})
afterAll(async () => {
  await site.remove()
  await other.remove()
})

describe("Actions der Übungen", () => {
  it("gehen nicht ohne Sitzung und nicht bei ausgeschaltetem Tagebuch", async () => {
    mocks.session = null
    expect(await createExerciseAction(input())).toEqual({ error: ERRORS.session })
    mocks.session = { user: { id: site.ownerId, role: "USER" } }
    expect(await createExerciseAction(input())).toEqual({ error: ERRORS.off })
    expect(await db.diaryExercise.count({ where: { userId: site.ownerId } })).toBe(0)
  })

  it("legen an, geben Feldfehler je Feld, ändern nur eigene, wählen im Eintrag", async () => {
    await setDiaryEnabled(db, site.ownerId, true)
    await setDiaryEnabled(db, other.ownerId, true)
    mocks.session = { user: { id: site.ownerId, role: "USER" } }
    expect(await createExerciseAction({ ...input(), name: "" })).toEqual({
      error: { name: [EXERCISE_ERRORS.name] },
    })
    const created = await createExerciseAction(input())
    expect("success" in created).toBe(true)
    const id = (created as { data: { id: string } }).data.id
    const entry = await createWithout(db, site.ownerId, {
      day: "2026-11-24",
      kind: "shooting",
      familyId: site.familyId,
      timeZone: "Europe/Berlin",
    })
    if (!("id" in entry)) throw new Error(entry.error)
    expect(await saveEntryExercise(entry.id, id)).toEqual({ success: true })
    expect(await saveEntryExercise(entry.id, "kein/id")).toEqual({ error: ERRORS.missing })

    mocks.session = { user: { id: other.ownerId, role: "USER" } }
    expect(await updateExerciseAction(id, input())).toEqual({ error: EXERCISE_ERRORS.missing })
    expect(await deleteExerciseAction(id)).toEqual({ error: EXERCISE_ERRORS.missing })
    expect(await saveEntryExercise(entry.id, null)).toEqual({ error: ERRORS.missing })
    const row = await db.diaryEntry.findUniqueOrThrow({ where: { id: entry.id } })
    expect(row.exerciseId).toBe(id)
  })
})
