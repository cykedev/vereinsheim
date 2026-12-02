import { renderToStaticMarkup } from "react-dom/server"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { formatIsoDate } from "@vereinsheim/lib/format"

import { createGoal } from "@/diary/goals/goals"
import { setDiaryEnabled } from "@/diary/settings"
import { createPrismaClient } from "@/lib/db"
import { createTestSite, type TestSite } from "../../test/fixtures"

import { startParts } from "./start"

const db = createPrismaClient()
const ZONE = "Europe/Berlin"
let site: TestSite

beforeAll(async () => {
  site = await createTestSite(db, "start-parts")
})
afterAll(async () => {
  await db.diaryGoal.deleteMany({ where: { userId: site.ownerId } })
  await site.remove()
  await db.$disconnect()
})

const day = (offset: number) => formatIsoDate(new Date(Date.now() + offset * 86_400_000), ZONE)

describe("Nahtstelle auf Start", () => {
  it("ohne Tagebuch kein Kasten, auch mit laufendem Ziel; mit Tagebuch der Kasten mit dem Ziel", async () => {
    const goal = await createGoal(db, site.ownerId, {
      title: "Ruhiger Abzug",
      kind: "process",
      familyId: null,
      from: day(-10),
      to: day(40),
      measure: null,
    })
    if (!("id" in goal)) throw new Error(JSON.stringify(goal))
    expect((await startParts(db, site.ownerId, ZONE)).goals).toBeNull()
    await setDiaryEnabled(db, site.ownerId, true)
    const { goals } = await startParts(db, site.ownerId, ZONE)
    const html = renderToStaticMarkup(<>{goals}</>)
    expect(html).toContain("Deine Ziele")
    expect(html).toContain(`href="/diary/goals/${goal.id}"`)
    expect(html).toContain("Ruhiger Abzug")
    expect(html).toContain("Prozessziel · 0 Einträge im Zeitraum")
  })

  it("mit Tagebuch, aber ohne Ziel kein Kasten", async () => {
    await db.diaryGoal.deleteMany({ where: { userId: site.ownerId } })
    expect((await startParts(db, site.ownerId, ZONE)).goals).toBeNull()
  })
})
