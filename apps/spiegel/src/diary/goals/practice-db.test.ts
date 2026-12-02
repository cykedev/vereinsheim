import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { createPrismaClient } from "@/lib/db"
import { writeEnteredCard } from "@/lib/db/entered"
import { createTestSite, type TestSite } from "../../../test/fixtures"

import { createForCard, createWithout, releaseCard, setBasics, setCardPractice } from "../entries"
import { entryView } from "../queries"
import { setDiaryEnabled } from "../settings"
import { ENTRY_ERRORS } from "../entries"
import { createGoal } from "./goals"
import { goalView } from "./queries"
import { PRACTICE_ERRORS } from "./texts"

const mocks = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role: string } },
}))
vi.mock("@/lib/auth-helpers", () => ({ getAuthSession: async () => mocks.session }))
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))

const { createGoalAction } = await import("./actions")

const db = createPrismaClient()
const ZONE = "Europe/Berlin"
// „heute“ der Tests: 28. Oktober 2026
const NOW = Date.UTC(2026, 9, 28, 12)
let site: TestSite
let otherId: string
let entryId: string
const cardIds: string[] = []
let goalId: string

const measured = {
  kind: "result" as const,
  from: "2026-10-01",
  to: null,
  measure: {
    measure: "card" as const,
    threshold: "355",
    scoring: "rings" as const,
    shots: 40,
    cards: "all" as const,
  },
}

async function newGoal(title: string, userId = site.ownerId) {
  const result = await createGoal(db, userId, { ...measured, title, familyId: site.familyId })
  if (!("id" in result)) throw new Error(JSON.stringify(result))
  return result.id
}

const byCard = async () => {
  const view = await entryView(db, site.ownerId, entryId, ZONE)
  return cardIds.map((id) => view!.practice.byCard[id])
}

beforeAll(async () => {
  site = await createTestSite(db, "diary-practice")
  const disciplineId = (
    await db.discipline.create({
      data: {
        siteId: site.siteId,
        meytonId: null,
        name: "LP 40 Üben",
        familyId: site.familyId,
        targetId: "lp-10m",
        plannedShots: 40,
        seriesShots: 10,
        officialScoring: "rings",
        confirmedAt: new Date(),
      },
    })
  ).id
  otherId = (
    await db.user.create({
      data: { email: `diary-practice-other-${site.siteId}@example.com`, passwordHash: "-" },
    })
  ).id
  // drei Scheiben an einem Abend im Oktober 2026
  for (const [i, total] of [350, 356, 360].entries()) {
    const first = Math.floor(total / 4)
    const result = await writeEnteredCard(db, {
      ownerId: site.ownerId,
      origin: "manual",
      disciplineId,
      startedAtMs: Date.UTC(2026, 9, 20, 17, i * 30),
      kind: "training",
      details: {
        series: [first, first, first, total - 3 * first].map((rings, s) => ({
          series: s + 1,
          shots: 10,
          rings,
        })),
      },
      reason: "eingetragen",
    })
    if (result.kind !== "saved") throw new Error(result.kind)
    cardIds.push(result.cardId)
  }
  const entry = await createForCard(db, site.ownerId, cardIds[0], ZONE)
  if (!("id" in entry)) throw new Error(entry.error)
  entryId = entry.id
  goalId = await newGoal("360 halten")
})
afterAll(async () => {
  await db.diaryEntry.deleteMany({ where: { userId: site.ownerId } })
  await db.diaryGoal.deleteMany({ where: { userId: { in: [site.ownerId, otherId] } } })
  await site.remove()
  await db.user.delete({ where: { id: otherId } })
  await db.$disconnect()
})

describe("geübt je Scheibe", () => {
  it("ohne Wahl nichts geübt; das Ziel steht zur Wahl", async () => {
    expect(await byCard()).toEqual([null, null, null])
    const view = await entryView(db, site.ownerId, entryId, ZONE)
    expect(view?.practice.options).toEqual([
      { id: goalId, title: "360 halten", rule: "Scheibe ab 355" },
    ])
  })

  it("eine Wahl gilt für die Scheibe und die folgenden; „nichts geübt“ bricht ab", async () => {
    expect(await setCardPractice(db, site.ownerId, entryId, cardIds[0], goalId, ZONE)).toBeNull()
    expect(await byCard()).toEqual([goalId, goalId, goalId])
    expect(await setCardPractice(db, site.ownerId, entryId, cardIds[1], null, ZONE)).toBeNull()
    expect(await byCard()).toEqual([goalId, null, null])
  })

  it("die Seite des Ziels misst die geübten Scheiben", async () => {
    const view = await goalView(db, site.ownerId, goalId, ZONE, NOW)
    // 350 ist unter 355; mit einer geübten und zwei übrigen Scheiben gibt es noch kein Urteil
    expect(view?.practice).toMatchObject({
      state: "tooFew",
      practiced: { cards: 1, counted: 1, hits: 0 },
      other: { cards: 2, counted: 2, hits: 2 },
    })
    expect(view?.stand).toMatchObject({ counted: 3, hits: 2 })
    expect(view?.recentCards.map((r) => [r.cardId, r.practiced])).toEqual([
      [cardIds[2], false],
      [cardIds[1], false],
      [cardIds[0], true],
    ])
    // eine geübte Scheibe, die nicht zählt, zählt beim Üben nicht und steht unter „zählt nicht“
    await db.card.update({ where: { id: cardIds[0] }, data: { excludedAt: new Date() } })
    const excluded = await goalView(db, site.ownerId, goalId, ZONE, NOW)
    await db.card.update({ where: { id: cardIds[0] }, data: { excludedAt: null } })
    expect(excluded?.practice).toMatchObject({
      state: "none",
      practiced: { cards: 0 },
      notCounting: { excluded: 1, warmup: 0, other: 0 },
    })
  })

  it("fremdes Ziel, Ziel einer anderen Disziplin oder außerhalb des Zeitraums und fremde Scheibe gehen nicht", async () => {
    const foreign = await db.diaryGoal.create({
      data: { userId: otherId, title: "fremd", kind: "result", from: new Date("2026-10-01") },
    })
    const elsewhere = await db.diaryGoal.create({
      data: {
        userId: site.ownerId,
        title: "andere Disziplin",
        kind: "result",
        familyId: site.familyId + 100_000,
        from: new Date("2026-10-01"),
        measure: "card",
        threshold: 355,
        scoring: "rings",
        shots: 40,
      },
    })
    const later = await newGoal("ab November")
    await db.diaryGoal.update({ where: { id: later }, data: { from: new Date("2026-11-01") } })
    for (const id of [foreign.id, elsewhere.id, later])
      expect(await setCardPractice(db, site.ownerId, entryId, cardIds[2], id, ZONE)).toBe(
        PRACTICE_ERRORS.goal
      )
    expect(await setCardPractice(db, site.ownerId, entryId, "c-gibt-es-nicht", goalId, ZONE)).toBe(
      ENTRY_ERRORS.notHere
    )
    expect(await setCardPractice(db, otherId, entryId, cardIds[2], goalId, ZONE)).not.toBeNull()
    expect(await byCard()).toEqual([goalId, null, null])
    await db.diaryGoal.deleteMany({ where: { id: { in: [foreign.id, elsewhere.id, later] } } })
  })

  it("ein Ziel im Papierkorb gilt nicht mehr; endgültig gelöscht bleibt die Wahl als „nichts geübt“", async () => {
    const extra = await newGoal("kurz")
    await setCardPractice(db, site.ownerId, entryId, cardIds[1], extra, ZONE)
    expect(await byCard()).toEqual([goalId, extra, extra])
    await db.diaryGoal.update({ where: { id: extra }, data: { deletedAt: new Date() } })
    expect(await byCard()).toEqual([goalId, null, null])
    await db.diaryGoal.delete({ where: { id: extra } })
    // die Folge bricht weiter ab: Die Scheiben erben nicht das Ziel der ersten
    expect(await byCard()).toEqual([goalId, null, null])
    expect(
      await db.diaryCardPractice.findUnique({
        where: { cardId: cardIds[1] },
        select: { goalId: true },
      })
    ).toEqual({ goalId: null })
  })

  it("eine gelöste Scheibe verliert ihre Wahl", async () => {
    await setCardPractice(db, site.ownerId, entryId, cardIds[2], goalId, ZONE)
    expect(await releaseCard(db, site.ownerId, entryId, cardIds[2], ZONE)).toBeNull()
    expect(await db.diaryCardPractice.findUnique({ where: { cardId: cardIds[2] } })).toBeNull()
  })

  it("eine andere Disziplin am Eintrag ohne Scheiben nimmt die Vorgabe des Abends", async () => {
    const without = await createWithout(db, site.ownerId, {
      day: "2026-10-21",
      kind: "dry",
      familyId: site.familyId,
      timeZone: ZONE,
    })
    if (!("id" in without)) throw new Error(without.error)
    await db.diaryEntry.update({ where: { id: without.id }, data: { practiceGoalId: goalId } })
    expect(
      await setBasics(db, site.ownerId, without.id, {
        day: "2026-10-21",
        kind: "dry",
        familyId: null,
        timeZone: ZONE,
      })
    ).toBeNull()
    expect(
      (await db.diaryEntry.findUniqueOrThrow({ where: { id: without.id } })).practiceGoalId
    ).toBeNull()
  })

  it("„Neues Ziel“ aus dem Blatt einer Scheibe ordnet das neue Ziel dieser Scheibe zu", async () => {
    await setDiaryEnabled(db, site.ownerId, true)
    mocks.session = { user: { id: site.ownerId, role: "USER" } }
    const created = await createGoalAction(
      { ...measured, title: "aus dem Blatt", familyId: site.familyId },
      { entryId, cardId: cardIds[1] }
    )
    expect("success" in created).toBe(true)
    const { id, practiced } = (created as { data: { id: string; practiced: boolean } }).data
    expect(practiced).toBe(true)
    expect((await byCard()).slice(0, 2)).toEqual([goalId, id])
  })

  it("passt das neue Ziel nicht zum Abend, bleibt es angelegt, und die Antwort sagt es", async () => {
    const created = await createGoalAction(
      { ...measured, from: "2026-11-01", title: "erst ab November", familyId: site.familyId },
      { entryId, cardId: cardIds[0] }
    )
    const { id, practiced } = (created as { data: { id: string; practiced: boolean } }).data
    expect(practiced).toBe(false)
    expect(await db.diaryGoal.findUnique({ where: { id }, select: { id: true } })).toEqual({ id })
    expect((await byCard())[0]).toBe(goalId)
  })
})
