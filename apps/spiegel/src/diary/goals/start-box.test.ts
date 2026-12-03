import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { formatIsoDate } from "@vereinsheim/lib/format"

import { createPrismaClient } from "@/lib/db"
import { createTestSite, type TestSite } from "../../../test/fixtures"

import { createGoal } from "./goals"
import { askedGoal, goalList, startGoalBox } from "./queries"

const db = createPrismaClient()
const ZONE = "Europe/Berlin"
const NOW = Date.now()
let site: TestSite

beforeAll(async () => {
  site = await createTestSite(db, "start-goals")
})
beforeEach(async () => {
  await db.diaryGoal.deleteMany({ where: { userId: site.ownerId } })
})
afterAll(async () => {
  await db.diaryGoal.deleteMany({ where: { userId: site.ownerId } })
  await site.remove()
  await db.$disconnect()
})

/** ein Tag relativ zu heute */
const day = (offset: number) => formatIsoDate(new Date(NOW + offset * 86_400_000), ZONE)

async function goal(title: string, from: number, to: number | null) {
  const created = await createGoal(db, site.ownerId, {
    title,
    kind: "process",
    familyId: null,
    from: day(from),
    to: to === null ? null : day(to),
    measure: null,
  })
  if (!("id" in created)) throw new Error(JSON.stringify(created))
  return created.id
}

const box = () => startGoalBox(db, site.ownerId, ZONE, NOW)

describe("Kasten „Deine Ziele“ auf Start", () => {
  it("ohne Ziele kein Kasten, ein kommendes allein auch nicht", async () => {
    expect(await box()).toBeNull()
    await goal("kommt", 5, 60)
    expect(await box()).toBeNull()
  })

  it("höchstens drei laufende in der Folge der Liste: mit Ende zuerst, offene danach", async () => {
    const open = await goal("offen", -20, null)
    const late = await goal("spät", -20, 90)
    const soon = await goal("bald", -20, 10)
    const middle = await goal("mitte", -20, 40)
    const found = await box()
    expect(found?.running.map((g) => g.id)).toEqual([soon, middle, late])
    expect(found?.more).toBe(1)
    expect(found?.ask).toBeNull()
    expect(found?.running.map((g) => g.id)).not.toContain(open)
  })

  it("Frage und laufendes Ziel zusammen, ohne weitere", async () => {
    const ended = await goal("vorbei", -60, -5)
    const running = await goal("läuft", -20, 20)
    const found = await box()
    expect(found?.ask?.id).toBe(ended)
    expect(found?.running.map((g) => g.id)).toEqual([running])
    expect(found?.more).toBe(0)
    // ein Prozessziel zählt seine Einträge (hier keine)
    expect(found?.running[0].entries).toBe(0)
  })

  it("fragt nach dem zuletzt geendeten Ziel ohne Antwort, höchstens 30 Tage her", async () => {
    await goal("zu alt", -120, -31)
    expect(await box()).toBeNull()
    const edge = await goal("genau 30 Tage", -120, -30)
    expect((await box())?.ask).toEqual({ id: edge, title: "genau 30 Tage", to: day(-30) })
    await db.diaryGoal.update({ where: { id: edge }, data: { outcome: "no" } })
    const older = await goal("älter", -90, -20)
    const latest = await goal("jüngst", -60, -10)
    const found = await box()
    expect(found?.ask?.id).toBe(latest)
    expect(found?.running).toEqual([])
    // beantwortet: dann das nächste
    await db.diaryGoal.update({ where: { id: latest }, data: { outcome: "yes" } })
    expect((await box())?.ask?.id).toBe(older)
    await db.diaryGoal.update({ where: { id: older }, data: { outcome: "partly" } })
    expect(await box()).toBeNull()
  })

  it("die Liste fragt nach demselben Ziel und zeigt es nicht noch einmal unter „Vorbei“", async () => {
    const latest = await goal("vorbei", -60, -10)
    const older = await goal("älter", -90, -20)
    const running = await goal("läuft", -20, 20)
    const list = () => goalList(db, site.ownerId, ZONE, NOW)
    let found = await list()
    expect(found.ask?.id).toBe(latest)
    expect((await box())?.ask?.id).toBe(latest)
    expect(found.past.map((g) => g.id)).toEqual([older])
    expect(found.running.map((g) => g.id)).toEqual([running])
    await db.diaryGoal.update({ where: { id: latest }, data: { outcome: "yes" } })
    found = await list()
    expect(found.ask?.id).toBe(older)
    expect(found.past.map((g) => g.id)).toEqual([latest])
  })

  it("ein Ziel ohne Antwort, länger als 30 Tage vorbei, fragt nicht und steht unter „Vorbei“", async () => {
    const old = await goal("lange her", -120, -40)
    const found = await goalList(db, site.ownerId, ZONE, NOW)
    expect(found.ask).toBeNull()
    expect(found.past.map((g) => g.id)).toEqual([old])
    expect(await box()).toBeNull()
  })
})

describe("askedGoal", () => {
  it("bei gleichem Ende das mit der kleineren Kennung, gleich in welcher Folge die Zeilen kommen", () => {
    const today = day(0)
    const date = (offset: number) => new Date(`${day(offset)}T00:00:00Z`)
    const row = (id: string) => ({ id, title: id, from: date(-60), to: date(-5), outcome: null })
    expect(askedGoal([row("b"), row("a")], today)?.id).toBe("a")
    expect(askedGoal([row("a"), row("b")], today)?.id).toBe("a")
  })
})
