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

describe("Soll-Schnitt und Enge Gruppe lesen", () => {
  async function exercise(input: Record<string, unknown>) {
    const created = await createExercise(db, site.ownerId, {
      name: "Neu",
      familyId: site.familyId,
      scoring: "rings",
      seriesShots: null,
      cardShots: null,
      note: "",
      ...input,
    })
    if (!("id" in created)) throw new Error(JSON.stringify(created))
    return created.id
  }
  async function entryWith(day: string, id: string) {
    const result = await createWithout(db, site.ownerId, {
      day,
      kind: "shooting",
      familyId: site.familyId,
      timeZone: ZONE,
    })
    if (!("id" in result)) throw new Error(result.error)
    await setExercise(db, site.ownerId, result.id, id)
    return result.id
  }

  it("Soll-Schnitt: erreicht oder der Schuss außer Reichweite", async () => {
    const id = await exercise({ kind: "target", threshold: "90", cardShots: 10 })
    // 5 × 9 + 5 × 8 = 85: nach Schuss 8 sind 69 + 2 × 10 = 89 < 90
    await card("2026-10-20", [...NINES.slice(0, 5), 8, 8, 8, 8, 8])
    await card("2026-10-20", NINES, 30)
    const entryId = await entryWith("2026-10-20", id)
    const view = await entryExercise(
      db,
      site.ownerId,
      { id: entryId, familyId: site.familyId, exerciseId: id },
      ZONE
    )
    expect(view.chosen?.rule).toBe("Scheibe ≥ 90 (10 Schuss)")
    expect(view.evening?.cards.map((c) => [c.total, c.outOfReach])).toEqual([
      [85, 8],
      [90, null],
    ])
    expect(view.evening).toMatchObject({ count: 1, n: 2, gap: -2.5 })
  })

  it("Enge Gruppe: Serien mit der Länge der Übung unter der Grenze", async () => {
    const id = await exercise({ kind: "group", threshold: "3", seriesShots: 5 })
    const at = (a: number) =>
      [
        [0, 0],
        [a, 0],
        [-a, 0],
        [0, a],
        [0, -a],
      ] as const
    const result = await writeEnteredCard(db, {
      ownerId: site.ownerId,
      origin: "manual",
      disciplineId,
      startedAtMs: Date.parse("2026-10-21T17:00:00Z"),
      kind: "training",
      details: {
        shots: [
          ...at(1_000).map(([xUm, yUm]) => ({
            series: 1,
            ring: 10,
            decimalTenths: null,
            xUm,
            yUm,
          })),
          ...at(8_000).map(([xUm, yUm]) => ({ series: 2, ring: 9, decimalTenths: null, xUm, yUm })),
        ],
      },
      reason: "eingetragen",
    })
    if (result.kind !== "saved") throw new Error(result.kind)
    const entryId = await entryWith("2026-10-21", id)
    const view = await entryExercise(
      db,
      site.ownerId,
      { id: entryId, familyId: site.familyId, exerciseId: id },
      ZONE
    )
    expect(view.chosen?.rule).toBe("Streuung je Serie ≤ 3,0 mm (5 Schuss)")
    expect(view.evening?.cards[0]).toMatchObject({ count: 1, n: 2, reason: null })
    expect(view.evening?.cards[0].seriesSpreads).toHaveLength(2)
    expect(view.evening?.spread).not.toBeNull()
  })
})
