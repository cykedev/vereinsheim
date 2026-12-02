import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { db } from "@/lib/db"
import { generateSeason } from "../../../test/generate"
import { createTestSite, type TestSite } from "../../../test/fixtures"
import { shotFingerprint, writeRevision } from "../db/cards"

import { SHOTS_TEXTS } from "./texts"

const mocks = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role: string; mustChangePassword?: boolean } },
}))
vi.mock("@/lib/auth-helpers", () => ({ getAuthSession: async () => mocks.session }))

const { setExcludedShots } = await import("./actions")

let site: TestSite
let own: string
let trash: string
let fingerprints: string[]

beforeAll(async () => {
  site = await createTestSite(db, "shots-action")
  const cards = generateSeason({
    seed: 23,
    cards: 2,
    firstMs: Date.UTC(2026, 4, 9, 17),
    everyDays: 2,
    sourceId: site.sourceId,
    disciplineId: site.disciplineId,
    ownerId: site.ownerId,
    scheibenIdBase: 6700,
    trainingMatch: 40,
  })
  own = (await writeRevision(db, cards[0])).cardId
  trash = (await writeRevision(db, cards[1])).cardId
  await db.card.update({ where: { id: trash }, data: { deletedAt: new Date() } })
  fingerprints = cards[0].shots.filter((shot) => shot.stellung !== 0).map(shotFingerprint)
})
afterAll(async () => {
  await site.remove()
  await db.$disconnect()
})

const excludedOf = async (cardId: string) =>
  (await db.card.findUniqueOrThrow({ where: { id: cardId } })).excludedShots

describe("setExcludedShots", () => {
  it("nimmt Schüsse der eigenen Scheibe heraus und wieder auf", async () => {
    mocks.session = { user: { id: site.ownerId, role: "USER" } }
    const out = fingerprints.slice(-2)
    expect(await setExcludedShots(own, out)).toEqual({ success: true, data: { out: 2, back: 0 } })
    expect(await excludedOf(own)).toEqual([...out].sort())
    expect(await setExcludedShots(own, out)).toEqual({ success: true, data: { out: 0, back: 0 } })
    expect(await setExcludedShots(own, [])).toEqual({ success: true, data: { out: 0, back: 2 } })
    expect(await excludedOf(own)).toEqual([])
  })

  it("fremde, gelöschte und unbekannte Scheiben nicht", async () => {
    const missing = { error: SHOTS_TEXTS.missing }
    mocks.session = { user: { id: site.ownerId, role: "USER" } }
    expect(await setExcludedShots(trash, fingerprints.slice(0, 1))).toEqual(missing)
    expect(await setExcludedShots("gibt-es-nicht", fingerprints.slice(0, 1))).toEqual(missing)
    mocks.session = { user: { id: "jemand-anderes", role: "ADMIN" } }
    expect(await setExcludedShots(own, fingerprints.slice(0, 1))).toEqual(missing)
    expect(await excludedOf(own)).toEqual([])
  })

  it("eine Liste, die keine ist, ein fremder Schuss oder alle Schüsse ändern nichts", async () => {
    mocks.session = { user: { id: site.ownerId, role: "USER" } }
    const changed = { error: SHOTS_TEXTS.changed }
    expect(await setExcludedShots(own, "alle" as unknown as string[])).toEqual(changed)
    expect(await setExcludedShots(own, [42 as unknown as string])).toEqual(changed)
    expect(await setExcludedShots(own, ["1:2:3"])).toEqual(changed)
    expect(await setExcludedShots(own, fingerprints)).toEqual({ error: SHOTS_TEXTS.noneLeft })
    expect(await excludedOf(own)).toEqual([])
  })

  it("ohne Sitzung oder mit Passwort vom Admin ein Fehler", async () => {
    const reload = { error: SHOTS_TEXTS.reload }
    mocks.session = null
    expect(await setExcludedShots(own, fingerprints.slice(0, 1))).toEqual(reload)
    mocks.session = { user: { id: site.ownerId, role: "USER", mustChangePassword: true } }
    expect(await setExcludedShots(own, fingerprints.slice(0, 1))).toEqual(reload)
    expect(await excludedOf(own)).toEqual([])
  })
})
