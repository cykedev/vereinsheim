// Schüsse herausnehmen (SF-12) gegen die Dev-Datenbank: `writeShotExclusion` schreibt eine neue Revision ohne die
// Schüsse, und kein späterer Stand bringt sie zurück. Einlesen der Brücke und Neulesen aus den Rohdaten schreiben beide
// über `writeRevision` (`writeAdapted`), deshalb prüft der Test den Weg dort.

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { createPrismaClient } from "@/lib/db"
import { generateSeason, type GeneratedCard } from "../../../test/generate"
import { createTestSite, type TestSite } from "../../../test/fixtures"

import { cardShotChoices } from "../excluded-shots/queries"
import { shotFingerprint, writeRevision, writeShotExclusion, type ShotInput } from "./cards"
import { lockCard } from "./purge"

const db = createPrismaClient()
let site: TestSite

beforeAll(async () => {
  site = await createTestSite(db, "excluded-shots")
})
afterAll(async () => {
  await site.remove()
  await db.$disconnect()
})

const season = (scheibenIdBase: number) =>
  generateSeason({
    seed: 20261202,
    cards: 12,
    firstMs: Date.UTC(2026, 0, 5, 17, 30),
    everyDays: 3,
    sourceId: site.sourceId,
    disciplineId: site.disciplineId,
    ownerId: site.ownerId,
    scheibenIdBase,
    trainingMatch: 40,
  })

function cardWhere(scheibenIdBase: number, wanted: (card: GeneratedCard) => boolean) {
  const card = season(scheibenIdBase).find(wanted)
  if (!card) throw new Error("keine passende Scheibe im Seed")
  return card
}
const probeOnly = (card: GeneratedCard) => card.shots.every((shot) => shot.stellung === 0)
const competition = (card: GeneratedCard) => card.card.kind === "competition"

/** zwei fremde Probeschüsse 15 Minuten nach dem letzten eigenen */
function withForeign(card: GeneratedCard): GeneratedCard {
  const last = card.shots[card.shots.length - 1]
  const at = (last.firedAtMs as number) + 15 * 60_000
  const foreign = (n: number, dx: number): ShotInput => ({
    ...last,
    seq: last.seq + n,
    treffer: last.treffer + n,
    xUm: -9000 + dx,
    yUm: -15000,
    firedAtMs: at + n * 38_000,
  })
  return {
    ...card,
    card: { ...card.card, endedAtMs: at + 2 * 38_000 },
    shots: [...card.shots, foreign(1, 0), foreign(2, 900)],
  }
}

const readCard = (cardId: string) =>
  db.card.findUniqueOrThrow({
    where: { id: cardId },
    select: {
      excludedShots: true,
      standScoring: true,
      endedAt: true,
      startedAt: true,
      flags: true,
      complete: true,
      currentRevision: {
        select: { number: true, reason: true, _count: { select: { shots: true } } },
      },
      projection: { select: { printedShots: true } },
    },
  })
const revisionShots = (cardId: string, number: number) =>
  db.shot.count({ where: { revision: { cardId, number } } })

describe("writeShotExclusion", () => {
  it("nimmt fremde Schüsse heraus: neue Revision, Ende und Projektion ohne sie, die vorige bleibt", async () => {
    const input = withForeign(cardWhere(2100, probeOnly))
    const own = input.shots.length - 2
    const { cardId } = await writeRevision(db, input)
    const out = input.shots.slice(-2).map(shotFingerprint)

    expect(await writeShotExclusion(db, { cardId, ownerId: site.ownerId, out })).toEqual({
      kind: "saved",
      out: 2,
      back: 0,
    })
    const card = await readCard(cardId)
    expect(card.excludedShots).toEqual([...out].sort())
    expect(card.currentRevision).toMatchObject({
      number: 2,
      reason: "excluded",
      _count: { shots: own },
    })
    expect(card.projection?.printedShots).toBe(own)
    expect(card.endedAt?.getTime()).toBe(input.shots[own - 1].firedAtMs)
    expect(await revisionShots(cardId, 1)).toBe(own + 2)
  })

  it("derselbe Stand der Brücke danach bringt sie nicht zurück, ein neuer eigener Schuss kommt dazu", async () => {
    const input = withForeign(cardWhere(2200, probeOnly))
    const own = input.shots.length - 2
    const { cardId } = await writeRevision(db, input)
    await writeShotExclusion(db, {
      cardId,
      ownerId: site.ownerId,
      out: input.shots.slice(-2).map(shotFingerprint),
    })

    const again = await writeRevision(db, input)
    expect(again).toMatchObject({ cardId, number: 2, change: "unchanged" })
    expect((await readCard(cardId)).currentRevision?._count.shots).toBe(own)
    expect((await readCard(cardId)).endedAt?.getTime()).toBe(input.shots[own - 1].firedAtMs)

    const last = input.shots[input.shots.length - 1]
    const extra: ShotInput = {
      ...last,
      seq: last.seq + 1,
      treffer: last.treffer + 1,
      xUm: 500,
      yUm: 700,
      firedAtMs: (last.firedAtMs as number) + 40_000,
    }
    const more = await writeRevision(db, { ...input, shots: [...input.shots, extra] })
    expect(more).toMatchObject({ number: 2, change: "updated", added: 1 })
    const card = await readCard(cardId)
    expect(card.currentRevision?._count.shots).toBe(own + 1)
    expect(card.projection?.printedShots).toBe(own + 1)
  })

  it("wieder aufnehmen gibt alle Schüsse zurück, auch das Ende", async () => {
    const input = withForeign(cardWhere(2300, probeOnly))
    const { cardId } = await writeRevision(db, input)
    const before = await readCard(cardId)
    const out = input.shots.slice(-2).map(shotFingerprint)
    await writeShotExclusion(db, { cardId, ownerId: site.ownerId, out })

    expect(await writeShotExclusion(db, { cardId, ownerId: site.ownerId, out: [] })).toEqual({
      kind: "saved",
      out: 0,
      back: 2,
    })
    const card = await readCard(cardId)
    expect(card.excludedShots).toEqual([])
    expect(card.currentRevision).toMatchObject({ number: 3, _count: { shots: input.shots.length } })
    expect(card.endedAt).toEqual(before.endedAt)
    expect(card.startedAt).toEqual(before.startedAt)
  })

  it("nur eine geänderte Menge schreibt, mindestens ein Schuss bleibt, unbekannte Schüsse nicht", async () => {
    const input = cardWhere(2400, probeOnly)
    const { cardId } = await writeRevision(db, input)
    const all = input.shots.map(shotFingerprint)
    const call = (out: string[], ownerId = site.ownerId) =>
      writeShotExclusion(db, { cardId, ownerId, out })

    expect(await call([])).toEqual({ kind: "unchanged" })
    expect(await call(all)).toEqual({ kind: "noneLeft" })
    expect(await call(["1:2:3"])).toEqual({ kind: "unknownShot" })
    const stranger = await db.user.create({
      data: { email: `stranger-${cardId}@example.com`, name: "Test", passwordHash: "-" },
    })
    try {
      expect(await call(all.slice(0, 1), stranger.id)).toEqual({ kind: "missing" })
    } finally {
      await db.user.delete({ where: { id: stranger.id } })
    }
    expect(await call(all.slice(0, 1))).toMatchObject({ kind: "saved", out: 1 })
    expect(await call(all.slice(0, 1))).toEqual({ kind: "unchanged" })
    expect((await readCard(cardId)).currentRevision?.number).toBe(2)
  })

  it("eine eingetragene Scheibe hat keine gemessenen Schüsse", async () => {
    const input = cardWhere(2500, probeOnly)
    const { cardId } = await writeRevision(db, input)
    await db.card.update({ where: { id: cardId }, data: { origin: "manual", sourceId: null } })
    expect(
      await writeShotExclusion(db, {
        cardId,
        ownerId: site.ownerId,
        out: [shotFingerprint(input.shots[0])],
      })
    ).toEqual({ kind: "notMeasured" })
  })

  it("ein Wertungsschuss heraus: Merkmale und Vollständigkeit gelten für die übrigen", async () => {
    const input = cardWhere(2600, competition)
    const match = input.shots.filter((shot) => shot.stellung !== 0)
    expect(match).toHaveLength(40)
    // die Disziplin der Testanlage nennt keine 40 Schuss in ihrer Kennung; der Admin stellt sie ein
    await db.discipline.update({ where: { id: site.disciplineId }, data: { plannedShots: 40 } })
    const { cardId } = await writeRevision(db, input)
    expect((await readCard(cardId)).flags).not.toContain("unvollstaendig")

    await writeShotExclusion(db, {
      cardId,
      ownerId: site.ownerId,
      out: [shotFingerprint(match[39])],
    })
    const card = await readCard(cardId)
    expect(card.flags).toContain("unvollstaendig")
    expect(card.complete).toBe(false)
    // die Revision ist keine Korrektur der Standaufsicht
    expect(card.flags).not.toContain("korrigiert")

    // derselbe Stand danach: die Merkmale bleiben die der übrigen Schüsse
    await writeRevision(db, input)
    const after = await readCard(cardId)
    expect(after.flags).toContain("unvollstaendig")
    expect(after.currentRevision?._count.shots).toBe(39)
  })

  it("die Wertung am Stand gilt für die übrigen Wertungsschüsse", async () => {
    const base = cardWhere(2700, competition)
    let match = 0
    // 22 Wertungsschüsse in Zehnteln, 18 in ganzen Ringen
    const input = {
      ...base,
      shots: base.shots.map((shot) =>
        shot.stellung === 0 ? shot : { ...shot, displayMode: match++ < 22 ? 1 : 2 }
      ),
    }
    const { cardId } = await writeRevision(db, input)
    expect((await readCard(cardId)).standScoring).toBe("decimal")
    const firstFive = input.shots.filter((shot) => shot.stellung !== 0).slice(0, 5)
    await writeShotExclusion(db, {
      cardId,
      ownerId: site.ownerId,
      out: firstFive.map(shotFingerprint),
    })
    expect((await readCard(cardId)).standScoring).toBe("rings")
  })

  it("neben Wertung zählen nur die Wertungsschüsse; eine herausgenommene Probe bleibt draußen", async () => {
    const base = cardWhere(2800, competition)
    // die ersten fünf als Probe vor der Wertung
    const input = {
      ...base,
      shots: base.shots.map((shot, i) => (i < 5 ? { ...shot, stellung: 0, series: null } : shot)),
    }
    const { cardId } = await writeRevision(db, input)
    const probe = input.shots.filter((shot) => shot.stellung === 0).map(shotFingerprint)
    const match = input.shots.filter((shot) => shot.stellung !== 0).map(shotFingerprint)
    expect(probe.length).toBeGreaterThan(0)
    const call = (out: string[]) => writeShotExclusion(db, { cardId, ownerId: site.ownerId, out })

    // die Seite zeigt keine Probe: alle Wertungsschüsse heraus lässt nichts übrig
    expect(await call(match)).toEqual({ kind: "noneLeft" })
    // eine Probe ist nicht wählbar
    expect(await call([probe[0]])).toEqual({ kind: "unknownShot" })

    // eine schon herausgenommene Probe bleibt draußen, wenn ein Wertungsschuss dazukommt
    await db.card.update({ where: { id: cardId }, data: { excludedShots: [probe[0]] } })
    expect(await call([match[0]])).toMatchObject({ kind: "saved", out: 1, back: 0 })
    const card = await readCard(cardId)
    expect(card.excludedShots).toEqual([probe[0], match[0]].sort())
    expect(card.currentRevision?._count.shots).toBe(input.shots.length - 2)
  })

  it("wartet auf die Sperre der Scheibe und liest danach", async () => {
    const input = withForeign(cardWhere(2900, probeOnly))
    const { cardId } = await writeRevision(db, input)
    const out = input.shots.slice(-2).map(shotFingerprint).sort()

    let call: Promise<unknown> | undefined
    await db.$transaction(async (tx) => {
      await lockCard(tx, cardId)
      call = writeShotExclusion(db, { cardId, ownerId: site.ownerId, out })
      await new Promise((resolve) => setTimeout(resolve, 300))
      // derselbe Wunsch kam unter der Sperre schon an
      await tx.card.update({ where: { id: cardId }, data: { excludedShots: out } })
    })
    expect(await call).toEqual({ kind: "unchanged" })
    expect((await readCard(cardId)).currentRevision?.number).toBe(1)
  })
})

describe("cardShotChoices", () => {
  it("nur für den Besitzer und nur an sichtbaren, gemessenen Scheiben", async () => {
    const seasonCards = season(3000).slice(0, 5)
    expect(seasonCards).toHaveLength(5)
    const ids = []
    for (const card of seasonCards) ids.push((await writeRevision(db, card)).cardId)
    const [own, trash, pending, manual, pdf] = ids
    await db.card.update({ where: { id: trash }, data: { deletedAt: new Date() } })
    await db.card.update({ where: { id: pending }, data: { ownerPending: true } })
    await db.card.update({ where: { id: manual }, data: { origin: "manual", sourceId: null } })
    await db.card.update({ where: { id: pdf }, data: { origin: "pdf", sourceId: null } })
    const choices = (cardId: string, ownerId = site.ownerId) =>
      cardShotChoices(db, { cardId, ownerId })

    expect((await choices(own))?.length).toBeGreaterThan(0)
    expect(await choices(own, "jemand-anderes")).toBeNull()
    for (const cardId of [trash, pending, manual, pdf]) expect(await choices(cardId)).toBeNull()
  })
})
