import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { db } from "@/lib/db"
import { generateSeason } from "../../test/generate"
import { createTestSite, type TestSite } from "../../test/fixtures"
import { writeRevision } from "./db/cards"

const mocks = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role: string; mustChangePassword?: boolean } },
}))
vi.mock("@/lib/auth-helpers", () => ({ getAuthSession: async () => mocks.session }))

const { setCardCounts } = await import("./card-count-actions")

let site: TestSite
let own: string
let trash: string

beforeAll(async () => {
  site = await createTestSite(db, "count-action")
  const cards = generateSeason({
    seed: 17,
    cards: 2,
    firstMs: Date.UTC(2026, 4, 9, 17),
    everyDays: 2,
    sourceId: site.sourceId,
    disciplineId: site.disciplineId,
    ownerId: site.ownerId,
    scheibenIdBase: 6600,
  })
  own = (await writeRevision(db, cards[0])).cardId
  trash = (await writeRevision(db, cards[1])).cardId
  await db.card.update({ where: { id: trash }, data: { deletedAt: new Date() } })
})
afterAll(async () => {
  await site.remove()
  await db.$disconnect()
})

const excludedAt = async (cardId: string) =>
  (await db.card.findUniqueOrThrow({ where: { id: cardId } })).excludedAt

describe("setCardCounts", () => {
  it("nimmt die eigene Scheibe aus den Zahlen und wieder hinein", async () => {
    mocks.session = { user: { id: site.ownerId, role: "USER" } }
    expect(await setCardCounts(own, false)).toEqual({ success: true })
    expect(await excludedAt(own)).toBeInstanceOf(Date)
    expect(await setCardCounts(own, true)).toEqual({ success: true })
    expect(await excludedAt(own)).toBeNull()
  })

  it("fremde, gelöschte und unbekannte Scheiben nicht", async () => {
    const missing = { error: "Diese Scheibe gibt es nicht mehr." }
    mocks.session = { user: { id: site.ownerId, role: "USER" } }
    expect(await setCardCounts(trash, false)).toEqual(missing)
    expect(await excludedAt(trash)).toBeNull()
    expect(await setCardCounts("gibt-es-nicht", false)).toEqual(missing)
    expect(await setCardCounts(42 as unknown as string, false)).toEqual(missing)
    mocks.session = { user: { id: "jemand-anderes", role: "ADMIN" } }
    expect(await setCardCounts(own, false)).toEqual(missing)
    expect(await excludedAt(own)).toBeNull()
  })

  it("ein Wert, der kein Ja oder Nein ist, ändert nichts", async () => {
    mocks.session = { user: { id: site.ownerId, role: "USER" } }
    expect(await setCardCounts(own, "nein" as unknown as boolean)).toEqual({
      error: "Das ließ sich nicht speichern. Bitte lade die Seite neu.",
    })
    expect(await excludedAt(own)).toBeNull()
  })

  it("ohne Sitzung oder mit Passwort vom Admin ein Fehler", async () => {
    const error = { error: "Das geht gerade nicht. Lade die Seite neu." }
    mocks.session = null
    expect(await setCardCounts(own, false)).toEqual(error)
    mocks.session = { user: { id: site.ownerId, role: "USER", mustChangePassword: true } }
    expect(await setCardCounts(own, false)).toEqual(error)
    expect(await excludedAt(own)).toBeNull()
  })
})
