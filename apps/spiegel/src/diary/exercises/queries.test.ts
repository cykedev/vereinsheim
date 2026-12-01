import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { createPrismaClient } from "@/lib/db"
import { writeEnteredCard } from "@/lib/db/entered"
import { createTestSite, type TestSite } from "../../../test/fixtures"
import { createWithout, releaseCard, setExercise } from "../entries"
import { createExercise } from "./exercises"
import { entryExercise, exerciseForEdit, exerciseList, exerciseView } from "./queries"

const db = createPrismaClient()
const ZONE = "Europe/Berlin"
let site: TestSite
let disciplineId: number
let exerciseId: string
let first: string
let second: string
let trashed: string
let released: string

/** eine eingetragene Scheibe mit zehn Schüssen in ganzen Ringen am Abend `day` (18 Uhr in Berlin) */
async function card(day: string, rings: number[], minute = 0) {
  const result = await writeEnteredCard(db, {
    ownerId: site.ownerId,
    origin: "manual",
    disciplineId,
    startedAtMs: Date.parse(`${day}T17:${String(minute).padStart(2, "0")}:00Z`),
    kind: "training",
    details: { shots: rings.map((ring) => ({ series: 1, ring, decimalTenths: null })) },
    reason: "eingetragen",
  })
  if (result.kind !== "saved") throw new Error(result.kind)
  return result.cardId
}

async function entry(day: string) {
  const result = await createWithout(db, site.ownerId, {
    day,
    kind: "shooting",
    familyId: site.familyId,
    timeZone: ZONE,
  })
  if (!("id" in result)) throw new Error(result.error)
  await setExercise(db, site.ownerId, result.id, exerciseId)
  return result.id
}

const NINES = Array.from({ length: 10 }, () => 9)

beforeAll(async () => {
  site = await createTestSite(db, "diary-exercise-queries")
  disciplineId = (
    await db.discipline.create({
      data: {
        siteId: site.siteId,
        meytonId: null,
        name: "LP 10 Übung",
        familyId: site.familyId,
        targetId: "lp-10m",
        plannedShots: 10,
        seriesShots: 10,
        officialScoring: "rings",
        confirmedAt: new Date(),
      },
    })
  ).id
  const created = await createExercise(db, site.ownerId, {
    name: "Neuner halten",
    kind: "above",
    familyId: site.familyId,
    threshold: "9",
    scoring: "rings",
    seriesShots: null,
    note: "",
  })
  if (!("id" in created)) throw new Error(JSON.stringify(created))
  exerciseId = created.id
  // 5 von 10, dann 10 von 10; am zweiten Abend eine gelöste Scheibe ohne Treffer über 9
  await card("2026-11-10", [...NINES.slice(0, 5), 8, 8, 8, 8, 8])
  await card("2026-11-17", NINES)
  released = await card(
    "2026-11-17",
    Array.from({ length: 10 }, () => 7),
    30
  )
  await card("2026-11-03", NINES)
  first = await entry("2026-11-10")
  second = await entry("2026-11-17")
  trashed = await entry("2026-11-03")
  await db.diaryEntry.update({ where: { id: trashed }, data: { deletedAt: new Date() } })
  expect(await releaseCard(db, site.ownerId, second, released, ZONE)).toBeNull()
})
afterAll(async () => {
  await site.remove()
  await db.$disconnect()
})

describe("Übungen lesen", () => {
  it("die Seite: Abende in zeitlicher Folge, ohne Papierkorb und ohne gelöste Scheibe", async () => {
    const view = await exerciseView(db, site.ownerId, exerciseId, ZONE)
    expect(view).not.toBeNull()
    expect(view!.all.map((e) => [e.entryId, e.day, e.count, e.n])).toEqual([
      [first, "2026-11-10", 5, 10],
      [second, "2026-11-17", 10, 10],
    ])
    expect(view).toMatchObject({
      rule: "jeder Schuss ≥ 9",
      evenings: 2,
      n: 20,
      last: { day: "2026-11-17", rate: 1 },
      bestRun: { length: 10, shots: 10, day: "2026-11-17" },
      verdict: { verdict: "few", evenings: 2 },
    })
    expect(await exerciseView(db, "fremd", exerciseId, ZONE)).toBeNull()
  })

  it("die Liste nennt Regel, Disziplin und den jüngsten Abend", async () => {
    const list = await exerciseList(db, site.ownerId, ZONE)
    expect(list).toEqual([
      expect.objectContaining({
        id: exerciseId,
        evenings: 2,
        last: { day: "2026-11-17", rate: 1 },
        family: expect.objectContaining({ id: site.familyId }),
      }),
    ])
  })

  it("im Eintrag: Wahl, Messung des Abends, ohne Vergleich bei einem Abend davor", async () => {
    const view = await entryExercise(
      db,
      site.ownerId,
      { id: second, familyId: site.familyId, exerciseId },
      ZONE
    )
    expect(view.options.map((o) => o.id)).toEqual([exerciseId])
    expect(view.chosen?.id).toBe(exerciseId)
    expect(view.evening).toMatchObject({ count: 10, n: 10 })
    expect(view.evening?.cards).toHaveLength(1)
    expect(view.verdict).toBe("few")
    const none = await entryExercise(
      db,
      site.ownerId,
      { id: second, familyId: site.familyId, exerciseId: null },
      ZONE
    )
    expect(none).toMatchObject({ chosen: null, evening: null, verdict: null })
  })

  it("zum Ändern nur die eigene", async () => {
    expect(await exerciseForEdit(db, site.ownerId, exerciseId)).toMatchObject({
      name: "Neuner halten",
      threshold: 9,
    })
    expect(await exerciseForEdit(db, "fremd", exerciseId)).toBeNull()
  })
})
