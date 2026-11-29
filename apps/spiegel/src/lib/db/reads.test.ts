import { randomUUID } from "node:crypto"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  cardValues,
  FLAG_COUNTED_AS_MATCH,
  periodRecords,
  type PeriodCard,
} from "@vereinsheim/shot-core/analysis"
import { FLAG_SUSPICIOUS, metricByKey, type MetricDefinition } from "@vereinsheim/shot-core/metrics"
import { cardMarks, projectedRecords, projectedValues } from "@vereinsheim/shot-core/projection"

import { createPrismaClient } from "@/lib/db"
import { dismissRequest } from "../card-requests/queries"
import { generateSeason } from "../../../test/generate"
import { createTestSite, type TestSite } from "../../../test/fixtures"

import { chooseCardKind, chooseCardScoring, refreshProjections, writeRevision } from "./cards"
import { writeEnteredCard } from "./entered"
import {
  timeKnown,
  cardWithShots,
  disciplineOptions,
  familyCards,
  familyScorings,
  latestCardStart,
  marksOfCards,
  patternCardsOf,
  ownerCards,
  pendingCount,
  pendingFirstCards,
  sharedCard,
  trashCards,
  waitingForDiscipline,
} from "./reads"

const db = createPrismaClient()
let site: TestSite
let otherDisciplineId: number
let otherFamilyId: number
const FIRST_MS = Date.UTC(2026, 3, 1, 16, 30)
const DAY_MS = 86_400_000
const PENDING_MS = FIRST_MS + 200 * DAY_MS

beforeAll(async () => {
  site = await createTestSite(db, "reads")
  const family = await db.family.create({
    data: { slug: `lg-freihand-${site.siteId}`, name: `Luftgewehr ${site.siteId}` },
  })
  otherFamilyId = family.id
  otherDisciplineId = (
    await db.discipline.create({
      data: { siteId: site.siteId, meytonId: 10_100_040, name: "LG 40", familyId: family.id },
    })
  ).id
  const common = { sourceId: site.sourceId, ownerId: site.ownerId, everyDays: 4 }
  // 30 Scheiben LP über 40 Abende, darunter je eine unvollständige, ausgenommene, verdächtige und als Wertung
  // gezählte (sie prüfen die Filter der Rekorde durch die Datenbank), dazu am letzten Abend eine Scheibe LG
  const lp = generateSeason({
    ...common,
    seed: 7,
    cards: 30,
    firstMs: FIRST_MS,
    disciplineId: site.disciplineId,
    scheibenIdBase: 2000,
  })
  const special: Record<number, (input: (typeof lp)[number]) => (typeof lp)[number]> = {
    4: (input) => ({ ...input, card: { ...input.card, complete: false } }),
    7: (input) => ({ ...input, card: { ...input.card, flags: ["ausgenommen"] } }),
    10: (input) => ({
      ...input,
      shots: input.shots.map((shot, i) => (i === 2 ? { ...shot, flags: [FLAG_SUSPICIOUS] } : shot)),
    }),
    13: (input) => ({ ...input, card: { ...input.card, flags: [FLAG_COUNTED_AS_MATCH] } }),
  }
  for (const [i, input] of lp.entries()) await writeRevision(db, special[i]?.(input) ?? input)
  const [lg] = generateSeason({
    ...common,
    seed: 8,
    cards: 1,
    firstMs: FIRST_MS + 9 * 4 * DAY_MS + 3 * 60 * 60_000,
    disciplineId: otherDisciplineId,
    scheibenIdBase: 3000,
  })
  await writeRevision(db, lg)
  // eine gelöschte Scheibe (Papierkorb) fehlt in jeder Übersicht
  const [trash] = generateSeason({
    ...common,
    seed: 9,
    cards: 1,
    firstMs: FIRST_MS + DAY_MS,
    disciplineId: site.disciplineId,
    scheibenIdBase: 4000,
  })
  const { cardId } = await writeRevision(db, trash)
  await db.card.update({ where: { id: cardId }, data: { deletedAt: new Date() } })
  // drei wartende Scheiben nach allen anderen: zwei unter einer SportpassID, eine unter einer anderen; sie
  // fehlen in jeder Übersicht, auch als neuester Abend
  const pending = generateSeason({
    ...common,
    everyDays: 1,
    seed: 10,
    cards: 3,
    firstMs: PENDING_MS,
    disciplineId: site.disciplineId,
    scheibenIdBase: 5000,
  })
  for (const [i, input] of pending.entries())
    await writeRevision(db, {
      ...input,
      card: { ...input.card, ownerPending: true, sportpassId: i < 2 ? BigInt(111) : BigInt(222) },
    })
})
afterAll(async () => {
  await site.remove()
  await db.family.delete({ where: { id: otherFamilyId } })
  await db.$disconnect()
})

describe("familyCards", () => {
  it("die Scheiben der Familie nach Beginn, ohne Schüsse und ohne gelöschte", async () => {
    const cards = await familyCards(db, { ownerId: site.ownerId, familyId: site.familyId })
    expect(cards).toHaveLength(30)
    expect(cards.map((c) => c.startedAtMs)).toEqual(
      [...cards.map((c) => c.startedAtMs)].sort((a, b) => a - b)
    )
    expect(cards.filter((c) => !c.complete)).toHaveLength(1)
    expect(cards.filter((c) => c.projection.suspicious)).toHaveLength(1)
    expect(cards.map((c) => c.flags).filter((f) => f.length)).toEqual([
      ["ausgenommen"],
      [FLAG_COUNTED_AS_MATCH],
    ])
    // amtliche Wertung von der Disziplin (SF-74), nur mit Wertungsschüssen
    expect(new Set(cards.map((c) => c.official))).toEqual(new Set(["rings", undefined]))
    for (const card of cards) expect(card).not.toHaveProperty("shots")
    expect(cards.every((c) => c.familyId === site.familyId)).toBe(true)
  })

  it("im Zeitraum: Beginn eingeschlossen, Ende ausgeschlossen", async () => {
    const all = await familyCards(db, { ownerId: site.ownerId, familyId: site.familyId })
    const fromMs = all[3].startedAtMs
    const toMs = all[9].startedAtMs
    const range = await familyCards(db, {
      ownerId: site.ownerId,
      familyId: site.familyId,
      fromMs,
      toMs,
    })
    expect(range.map((c) => c.id)).toEqual(all.slice(3, 9).map((c) => c.id))
  })

  it("Werte und Rekorde aus der Datenbank gleich der Rechnung aus den Schüssen", async () => {
    const overview = await familyCards(db, { ownerId: site.ownerId, familyId: site.familyId })
    const cards: PeriodCard[] = []
    for (const { id } of overview)
      cards.push((await cardWithShots(db, { cardId: id, ownerId: site.ownerId }))!)
    expect(overview.filter((c) => c.projection.probeOnly).length).toBeGreaterThan(0)
    expect(overview.filter((c) => c.kind === "competition").length).toBeGreaterThan(0)

    for (const scoring of ["decimal", "rings"] as const) {
      for (const key of ["result.decimal", "result.decimalMean", "group.enclosingDiameter"]) {
        const metric = metricByKey(key) as MetricDefinition
        // ohne Einschießen (beim Lesen nicht markiert) zählt jede Scheibe nur aus Probe wie Wertung
        expect(projectedValues(overview, metric, scoring)).toEqual(
          cardValues(cards, metric, scoring, { includeProbeOnly: true })
        )
      }
      // die Scheibe mit `FLAG_COUNTED_AS_MATCH` zählt wie ohne: Das Merkmal wird nicht ausgewertet
      for (const kind of [undefined, "competition" as const, "training" as const])
        expect(projectedRecords(overview, scoring, { kind })).toEqual(
          periodRecords(cards, scoring, { kind, includeProbeOnly: true })
        )
    }
  })
})

describe("Start", () => {
  it("der letzte Abend über alle Familien", async () => {
    const latest = await latestCardStart(db, site.ownerId)
    expect(latest).toBe(FIRST_MS + 9 * 4 * DAY_MS + 3 * 60 * 60_000)
    const evening = await ownerCards(db, {
      ownerId: site.ownerId,
      fromMs: FIRST_MS + 9 * 4 * DAY_MS,
      toMs: latest! + 1,
    })
    expect(evening.map((c) => c.familyId)).toEqual([
      site.familyId,
      site.familyId,
      site.familyId,
      otherFamilyId,
    ])
  })
})

describe("Übersichten", () => {
  it("alle eigenen, nicht gelöschten Scheiben mit Projektion, Familie und Scheibenbild, nach Beginn", async () => {
    const cards = await ownerCards(db, { ownerId: site.ownerId })
    expect(cards).toHaveLength(31)
    expect(cards.map((c) => c.startedAtMs)).toEqual(
      [...cards.map((c) => c.startedAtMs)].sort((a, b) => a - b)
    )
    const families = await db.family.findMany({
      where: { id: { in: [site.familyId, otherFamilyId] } },
      select: { slug: true },
    })
    expect(new Set(cards.map((c) => c.family?.slug))).toEqual(new Set(families.map((f) => f.slug)))
    // Scheibenbild aus der Disziplin: LP mit, das LG des Tests ohne
    const lp = cards.find((c) => c.disciplineId === site.disciplineId && !c.projection.probeOnly)!
    expect(lp).toMatchObject({ targetId: "lp-10m", official: "rings" })
    expect(cards.find((c) => c.disciplineId === otherDisciplineId)?.targetId).toBeNull()
    // der Ringverlust aus der Projektion: mit Scheibenbild und Lage jedes Schusses, ohne Scheibenbild keiner
    expect(lp.projection.ringLoss).toMatchObject({ n: lp.projection.printedShots })
    expect(lp.projection.ringLoss?.position).toHaveLength(2)
    expect(cards.find((c) => c.disciplineId === otherDisciplineId)?.projection).not.toHaveProperty(
      "ringLoss"
    )
    expect(await ownerCards(db, { ownerId: "jemand-anderes" })).toEqual([])
  })

  it("die Lagen der kleinen Scheiben nur für die verlangten, eigenen und nicht gelöschten Scheiben", async () => {
    const [a, b] = await familyCards(db, { ownerId: site.ownerId, familyId: site.familyId })
    const trash = await db.card.findFirstOrThrow({
      where: { sourceId: site.sourceId, deletedAt: { not: null } },
    })
    const marks = await marksOfCards(db, { ownerId: site.ownerId, ids: [a.id, b.id, trash.id] })
    expect(Object.keys(marks).sort()).toEqual([a.id, b.id].sort())
    const shots = (await cardWithShots(db, { cardId: a.id, ownerId: site.ownerId }))!.shots
    expect(marks[a.id]).toEqual(cardMarks(shots))
    expect(marks[a.id].length).toBe(a.projection.printedShots)
    expect(await marksOfCards(db, { ownerId: "jemand-anderes", ids: [a.id] })).toEqual({})
    expect(await marksOfCards(db, { ownerId: site.ownerId, ids: [] })).toEqual({})
  })

  it("die Scheiben des Trefferbilds: Lagen und Beginn, nur eigene und nicht gelöschte", async () => {
    const [a, b] = await familyCards(db, { ownerId: site.ownerId, familyId: site.familyId })
    const trash = await db.card.findFirstOrThrow({
      where: { sourceId: site.sourceId, deletedAt: { not: null } },
    })
    const cards = await patternCardsOf(db, { ownerId: site.ownerId, ids: [a.id, b.id, trash.id] })
    expect(cards.map((c) => c.id).sort()).toEqual([a.id, b.id].sort())
    const marks = await marksOfCards(db, { ownerId: site.ownerId, ids: [a.id] })
    const first = cards.find((c) => c.id === a.id)!
    expect(first.atMs).toBe(a.startedAtMs)
    expect(first.points).toEqual(
      marks[a.id].map(([x, y, ring]) => ({ xUm: x * 10, yUm: y * 10, ring }))
    )
    expect(await patternCardsOf(db, { ownerId: "jemand-anderes", ids: [a.id] })).toEqual([])
    expect(await patternCardsOf(db, { ownerId: site.ownerId, ids: [] })).toEqual([])
  })
})

describe("Wartende Scheiben", () => {
  it("fehlen in Liste, Start und auf ihrer Seite", async () => {
    const pending = await db.card.findMany({
      where: { sourceId: site.sourceId, ownerPending: true },
      select: { id: true },
    })
    expect(pending).toHaveLength(3)
    const ids = new Set(pending.map((c) => c.id))
    const ownerId = site.ownerId
    expect((await ownerCards(db, { ownerId })).some((c) => ids.has(c.id))).toBe(false)
    expect(
      (await familyCards(db, { ownerId, familyId: site.familyId })).some((c) => ids.has(c.id))
    ).toBe(false)
    expect(await latestCardStart(db, ownerId)).toBeLessThan(PENDING_MS)
    expect(await cardWithShots(db, { cardId: pending[0].id, ownerId })).toBeNull()
  })

  it("je SportpassID die jüngste wartende, mit der Zahl der weiteren; gezählt je SportpassID", async () => {
    // mit der Historie warten womöglich Scheiben aus Jahren: an den letzten Abend erinnert man sich
    const newest111 = await db.card.findFirstOrThrow({
      where: { sourceId: site.sourceId, ownerPending: true, sportpassId: BigInt(111) },
      orderBy: { startedAt: "desc" },
      select: { startedAt: true },
    })
    expect(newest111.startedAt.getTime()).toBeGreaterThan(PENDING_MS)
    const first = await pendingFirstCards(db, site.ownerId)
    expect(first.map((p) => [p.sportpassId, p.more, p.card.startedAtMs])).toEqual([
      ["222", 0, PENDING_MS + 90 * 60_000],
      ["111", 1, newest111.startedAt.getTime()],
    ])
    expect(first[0].card.family?.slug).toBeDefined()
    expect(await pendingCount(db, site.ownerId)).toBe(2)
    expect(await pendingFirstCards(db, "jemand-anderes")).toEqual([])
    expect(await pendingCount(db, "jemand-anderes")).toBe(0)
  })

  it("die Lagen einer wartenden Scheibe nur für „Offen“", async () => {
    const [first] = await pendingFirstCards(db, site.ownerId)
    const ownerId = site.ownerId
    expect(await marksOfCards(db, { ownerId, ids: [first.card.id] })).toEqual({})
    expect(
      Object.keys(await marksOfCards(db, { ownerId, ids: [first.card.id], pending: true }))
    ).toEqual([first.card.id])
  })

  it("dieselbe SportpassID an einer anderen Anlage ist ein eigener Eintrag", async () => {
    const other = await createTestSite(db, "reads-b")
    try {
      const [input] = generateSeason({
        sourceId: other.sourceId,
        ownerId: site.ownerId,
        everyDays: 1,
        seed: 11,
        cards: 1,
        firstMs: PENDING_MS + 10 * DAY_MS,
        disciplineId: other.disciplineId,
        scheibenIdBase: 5100,
      })
      await writeRevision(db, {
        ...input,
        card: { ...input.card, ownerPending: true, sportpassId: BigInt(111) },
      })
      const first = await pendingFirstCards(db, site.ownerId)
      expect(first.map((p) => [p.sportpassId, p.more])).toEqual([
        ["111", 0],
        ["222", 0],
        ["111", 1],
      ])
      expect(await pendingCount(db, site.ownerId)).toBe(3)
    } finally {
      await db.card.deleteMany({ where: { source: { siteId: other.siteId } } })
      await other.remove()
    }
  })
})

describe("cardWithShots", () => {
  it("eine gelöschte, unbekannte oder fremde Scheibe gibt es nicht", async () => {
    const trash = await db.card.findFirstOrThrow({
      where: { sourceId: site.sourceId, deletedAt: { not: null } },
    })
    const ownerId = site.ownerId
    expect(await cardWithShots(db, { cardId: trash.id, ownerId })).toBeNull()
    expect(await cardWithShots(db, { cardId: "keine", ownerId })).toBeNull()
    const [own] = await familyCards(db, { ownerId, familyId: site.familyId })
    expect(await cardWithShots(db, { cardId: own.id, ownerId })).not.toBeNull()
    expect(await cardWithShots(db, { cardId: own.id, ownerId: "jemand-anderes" })).toBeNull()
  })

  it("ein Training nur aus Probe hat keine amtliche Wertung, auch wenn die Disziplin eine hat", async () => {
    const overview = await familyCards(db, { ownerId: site.ownerId, familyId: site.familyId })
    const probeOnly = overview.find((c) => c.projection.probeOnly)!
    const withMatch = overview.find((c) => !c.projection.probeOnly)!
    expect(probeOnly).not.toHaveProperty("official")
    expect(withMatch.official).toBe("rings")
    const page = await cardWithShots(db, { cardId: probeOnly.id, ownerId: site.ownerId })
    expect(page).not.toHaveProperty("official")
    // für den Kreis der Wertung, sobald der Schütze auf Wettkampf stellt
    expect(page?.competitionOfficial).toBe("rings")
    const all = await ownerCards(db, { ownerId: site.ownerId })
    expect(all.find((c) => c.id === probeOnly.id)).not.toHaveProperty("official")
  })

  it("der Probeblock eines Wettkampfs von der Brücke bleibt ohne Wahl Wettkampf, auch in einer Trainingsliste", async () => {
    const ownerId = site.ownerId
    const block = generateSeason({
      sourceId: site.sourceId,
      ownerId,
      everyDays: 1,
      seed: 31,
      cards: 12,
      firstMs: PENDING_MS + 40 * DAY_MS,
      disciplineId: site.disciplineId,
      scheibenIdBase: 5300,
    }).find((input) => input.shots.every((shot) => shot.stellung === 0))!
    // erfunden: der Stand vor der Wertung eines Wettkampfs, `Status` sagt Wettkampf
    const { cardId } = await writeRevision(db, {
      ...block,
      card: { ...block.card, kind: "competition" },
    })
    const list = await db.ranking.create({
      data: { siteId: site.siteId, name: "Training reads", kind: "training" },
    })
    await db.card.update({ where: { id: cardId }, data: { rankingId: list.id } })
    try {
      const card = (await familyCards(db, { ownerId, familyId: site.familyId })).find(
        (c) => c.id === cardId
      )!
      expect(card.projection.probeOnly).toBe(true)
      expect(card).toMatchObject({ kind: "competition", official: "rings" })
      expect(await cardWithShots(db, { cardId, ownerId })).toMatchObject({
        kind: "competition",
        official: "rings",
      })
    } finally {
      await db.card.delete({ where: { id: cardId } })
      await db.ranking.delete({ where: { id: list.id } })
    }
  })

  it("ein Wettkampf nur aus Probe hat die Wertung der Disziplin, wie jeder Wettkampf", async () => {
    const ownerId = site.ownerId
    const overview = await familyCards(db, { ownerId, familyId: site.familyId })
    const probeOnly = overview.find((c) => c.projection.probeOnly)!
    const before = await cardWithShots(db, { cardId: probeOnly.id, ownerId })
    const { standScoring } = await db.card.findUniqueOrThrow({ where: { id: probeOnly.id } })
    // am Stand in Zehnteln, die Disziplin in ganzen Ringen: So zeigt sich, welche Wertung gilt
    await db.card.update({ where: { id: probeOnly.id }, data: { standScoring: "decimal" } })
    try {
      expect(await cardWithShots(db, { cardId: probeOnly.id, ownerId })).toMatchObject({
        kind: "training",
        scoring: "decimal",
      })
      const training = await disciplineOptions(db, { cardId: probeOnly.id, ownerId })
      expect(training.find((o) => o.current)?.scoring).toBe("decimal")
      await db.card.update({ where: { id: probeOnly.id }, data: { kindChoice: "competition" } })
      const card = (await familyCards(db, { ownerId, familyId: site.familyId })).find(
        (c) => c.id === probeOnly.id
      )!
      expect(card).toMatchObject({ kind: "competition", official: "rings", scoring: "rings" })
      expect(card.projection.probeOnly).toBe(true)
      const all = await ownerCards(db, { ownerId })
      expect(all.find((c) => c.id === probeOnly.id)).toMatchObject({ official: "rings" })
      const page = await cardWithShots(db, { cardId: probeOnly.id, ownerId })
      expect(page).toMatchObject({ kind: "competition", official: "rings", scoring: "rings" })
      const options = await disciplineOptions(db, { cardId: probeOnly.id, ownerId })
      expect(options.find((o) => o.current)?.scoring).toBe("rings")
      // eine gewählte Wertung bleibt
      await db.card.update({ where: { id: probeOnly.id }, data: { scoringChoice: "decimal" } })
      expect(await cardWithShots(db, { cardId: probeOnly.id, ownerId })).toMatchObject({
        official: "rings",
        scoring: "decimal",
      })
    } finally {
      await db.card.update({
        where: { id: probeOnly.id },
        data: { kindChoice: null, scoringChoice: null, standScoring },
      })
    }
    expect(await cardWithShots(db, { cardId: probeOnly.id, ownerId })).toEqual(before)
  })

  it("Serien-Summen, ohne Werte, Probe neben einem Gesamtergebnis: keine Probe, die Wertung der Disziplin gilt", async () => {
    const ids: string[] = []
    try {
      for (const details of [
        { series: [1, 2, 3, 4].map((series) => ({ series, shots: 10, rings: 94 })) },
        {},
        // Probe je Schuss, die Wertung nur als Gesamtergebnis
        {
          shots: [9, 10, 8].map((ring) => ({
            series: null,
            ring,
            decimalTenths: null,
            probe: true,
          })),
          total: { shots: 40, rings: 371 },
        },
      ]) {
        const result = await writeEnteredCard(db, {
          ownerId: site.ownerId,
          origin: "manual",
          disciplineId: site.disciplineId,
          startedAtMs: FIRST_MS - DAY_MS,
          kind: "training",
          details,
          reason: "eingetragen",
        })
        if (result.kind !== "saved") throw new Error(result.kind)
        ids.push(result.cardId)
      }
      for (const cardId of ids)
        expect((await cardWithShots(db, { cardId, ownerId: site.ownerId }))?.official).toBe("rings")
    } finally {
      await db.card.deleteMany({ where: { id: { in: ids } } })
    }
  })

  it("ohne amtliche Wertung an der Disziplin keine an der Scheibe", async () => {
    const [lg] = await familyCards(db, { ownerId: site.ownerId, familyId: otherFamilyId })
    expect(lg).not.toHaveProperty("official")
    expect(await cardWithShots(db, { cardId: lg.id, ownerId: site.ownerId })).not.toHaveProperty(
      "official"
    )
  })
})

describe("Wertung der Scheibe", () => {
  it("die Wertung der Disziplin für Training und Wettkampf, nur Probe wie am Stand, die Wahl vor der Vorgabe; Übersicht und Seite gleich", async () => {
    const ownerId = site.ownerId
    const cards = await familyCards(db, { ownerId, familyId: site.familyId })
    // die Testscheiben zeigen am Stand Zehntel (Anzeigeart 1), die Disziplin wertet ganze Ringe
    expect(cards.some((c) => c.kind === "competition" && c.official)).toBe(true)
    expect(cards.some((c) => c.kind === "training" && c.official)).toBe(true)
    for (const card of cards) expect(card.scoring).toBe(card.official ? "rings" : "decimal")
    // nur Probe hat keine Wertung der Disziplin: wie am Stand
    expect(cards.some((c) => c.projection.probeOnly && c.scoring === "decimal")).toBe(true)
    // LG ohne Wertung der Disziplin: wie am Stand
    const [lg] = await familyCards(db, { ownerId, familyId: otherFamilyId })
    expect(lg.scoring).toBe("decimal")

    const competition = cards.find((c) => c.kind === "competition" && c.official)!
    const training = cards.find((c) => c.kind === "training" && !c.projection.probeOnly)!
    expect((await cardWithShots(db, { cardId: competition.id, ownerId }))?.scoring).toBe("rings")
    expect((await cardWithShots(db, { cardId: training.id, ownerId }))?.scoring).toBe("rings")
    await db.card.update({ where: { id: training.id }, data: { scoringChoice: "decimal" } })
    try {
      const all = await ownerCards(db, { ownerId })
      expect(all.find((c) => c.id === training.id)?.scoring).toBe("decimal")
      expect((await cardWithShots(db, { cardId: training.id, ownerId }))?.scoring).toBe("decimal")
    } finally {
      await db.card.update({ where: { id: training.id }, data: { scoringChoice: null } })
    }
  })
})

describe("familyScorings", () => {
  it("die gespeicherten Wertungen der Familien eines Schützen nach Kennung, nur seine", async () => {
    expect(await familyScorings(db, site.ownerId)).toEqual({})
    await db.familyScoring.create({
      data: { userId: site.ownerId, familyId: otherFamilyId, scoring: "rings" },
    })
    const { slug } = await db.family.findUniqueOrThrow({ where: { id: otherFamilyId } })
    expect(await familyScorings(db, site.ownerId)).toEqual({ [slug]: "rings" })
    expect(await familyScorings(db, "jemand-anderes")).toEqual({})
  })
})

describe("Art der Scheibe", () => {
  it("die gewählte Art vor der Art der Quelle, in Übersicht und Seite; die Wertung hängt nicht an der Art", async () => {
    const ownerId = site.ownerId
    const cards = await familyCards(db, { ownerId, familyId: site.familyId })
    const training = cards.find((c) => c.kind === "training" && !c.projection.probeOnly)!
    // die Wertung der Disziplin (ganze Ringe), obwohl die Testscheiben am Stand Zehntel zeigen
    expect(training.scoring).toBe("rings")
    await db.card.update({ where: { id: training.id }, data: { kindChoice: "competition" } })
    try {
      const overview = (await ownerCards(db, { ownerId })).find((c) => c.id === training.id)!
      const page = (await cardWithShots(db, { cardId: training.id, ownerId }))!
      // Wettkampf: weiter die Wertung der Disziplin
      expect([overview.kind, overview.scoring]).toEqual(["competition", "rings"])
      expect([page.kind, page.scoring]).toEqual(["competition", "rings"])
      // eine gewählte Wertung bleibt
      await db.card.update({ where: { id: training.id }, data: { scoringChoice: "decimal" } })
      expect((await cardWithShots(db, { cardId: training.id, ownerId }))?.scoring).toBe("decimal")
    } finally {
      await db.card.update({
        where: { id: training.id },
        data: { kindChoice: null, scoringChoice: null },
      })
    }
  })
})

describe("Scheiben, die nicht zählen", () => {
  it("Übersicht und Seite lesen es aus `excludedAt`, die geteilte Seite nennt es nie", async () => {
    const ownerId = site.ownerId
    const [card] = await familyCards(db, { ownerId, familyId: site.familyId })
    const overview = async () => (await ownerCards(db, { ownerId })).find((c) => c.id === card.id)!
    expect("excluded" in (await overview())).toBe(false)
    expect((await cardWithShots(db, { cardId: card.id, ownerId }))?.excluded).toBe(false)
    const shareId = randomUUID()
    await db.card.update({
      where: { id: card.id },
      data: { excludedAt: new Date(), shareId, sharedAt: new Date() },
    })
    try {
      expect((await overview()).excluded).toBe(true)
      expect((await cardWithShots(db, { cardId: card.id, ownerId }))?.excluded).toBe(true)
      expect((await sharedCard(db, shareId))?.excluded).toBe(false)
    } finally {
      await db.card.update({
        where: { id: card.id },
        data: { excludedAt: null, shareId: null, sharedAt: null },
      })
    }
  })
})

describe("Liste der Scheibe", () => {
  it("Übersicht und Seite nennen die Liste aus Meyton, ohne Liste null", async () => {
    const ownerId = site.ownerId
    const [first, second] = await familyCards(db, { ownerId, familyId: site.familyId })
    const list = await db.ranking.create({
      data: { siteId: site.siteId, name: "RWK_LP reads", kind: null },
    })
    await db.card.update({ where: { id: first.id }, data: { rankingId: list.id } })
    try {
      const expected = { id: list.id, name: "RWK_LP reads" }
      const family = await familyCards(db, { ownerId, familyId: site.familyId })
      expect(family.find((c) => c.id === first.id)?.list).toEqual(expected)
      expect(family.find((c) => c.id === second.id)?.list).toBeNull()
      expect((await ownerCards(db, { ownerId })).find((c) => c.id === first.id)?.list).toEqual(
        expected
      )
      expect((await cardWithShots(db, { cardId: first.id, ownerId }))?.list).toEqual(expected)
      expect((await cardWithShots(db, { cardId: second.id, ownerId }))?.list).toBeNull()
    } finally {
      await db.card.update({ where: { id: first.id }, data: { rankingId: null } })
      await db.ranking.delete({ where: { id: list.id } })
    }
  })
})

describe("chooseCardKind", () => {
  it("nur die eigene, nicht gelöschte Scheibe, auch eine nur aus Probe", async () => {
    const ownerId = site.ownerId
    const cards = await familyCards(db, { ownerId, familyId: site.familyId })
    const own = cards.find((c) => !c.projection.probeOnly)!
    const probeOnly = cards.find((c) => c.projection.probeOnly)!
    const trash = await db.card.findFirstOrThrow({
      where: { sourceId: site.sourceId, deletedAt: { not: null } },
    })
    const choiceOf = async (id: string) =>
      (await db.card.findUniqueOrThrow({ where: { id } })).kindChoice
    try {
      expect(await chooseCardKind(db, { cardId: own.id, ownerId, kind: "competition" })).toBe(
        "saved"
      )
      expect(await choiceOf(own.id)).toBe("competition")
      expect(
        await chooseCardKind(db, { cardId: own.id, ownerId: "jemand-anderes", kind: "training" })
      ).toBe("missing")
      expect(await chooseCardKind(db, { cardId: trash.id, ownerId, kind: "competition" })).toBe(
        "missing"
      )
      expect(await chooseCardKind(db, { cardId: "keine", ownerId, kind: "competition" })).toBe(
        "missing"
      )
      expect(await chooseCardKind(db, { cardId: probeOnly.id, ownerId, kind: "competition" })).toBe(
        "saved"
      )
      expect(await choiceOf(probeOnly.id)).toBe("competition")
      // die Art steht in den Übersichten, „nur Probe“ bleibt ein eigenes Merkmal
      const shown = (await familyCards(db, { ownerId, familyId: site.familyId })).find(
        (c) => c.id === probeOnly.id
      )!
      expect(shown.kind).toBe("competition")
      expect(shown.projection.probeOnly).toBe(true)
      expect(
        await chooseCardKind(db, {
          cardId: probeOnly.id,
          ownerId: "jemand-anderes",
          kind: "training",
        })
      ).toBe("missing")
      expect(await choiceOf(probeOnly.id)).toBe("competition")
      expect(await choiceOf(own.id)).toBe("competition")
    } finally {
      await db.card.updateMany({
        where: { id: { in: [own.id, probeOnly.id] } },
        data: { kindChoice: null },
      })
    }
  })

  it("eine Scheibe, deren Projektion noch fehlt, lässt sich markieren; danach ist sie wieder gerechnet", async () => {
    const ownerId = site.ownerId
    const [first] = await familyCards(db, { ownerId, familyId: site.familyId })
    await db.cardProjection.delete({ where: { cardId: first.id } })
    try {
      expect(await chooseCardKind(db, { cardId: first.id, ownerId, kind: "competition" })).toBe(
        "saved"
      )
    } finally {
      await db.card.update({ where: { id: first.id }, data: { kindChoice: null } })
      await refreshProjections(db, { sourceId: site.sourceId })
    }
    expect((await familyCards(db, { ownerId, familyId: site.familyId }))[0].id).toBe(first.id)
  })
})

describe("ignorierte Disziplinen und wartende Einordnung", () => {
  it("eine ignorierte fehlt überall, auch im Papierkorb; wieder gezeigt ist sie zurück; wartende gezählt", async () => {
    // die übrigen Testdaten haben schon wartende Scheiben (Disziplin „LG 40“ ohne Scheibenbild)
    const baseline = await waitingForDiscipline(db, site.ownerId)
    const discipline = await db.discipline.create({
      data: {
        siteId: site.siteId,
        meytonId: 18_051_010,
        name: `LG Schach ${site.siteId}`,
        targetId: "lp-10m",
        familyId: site.familyId,
        ignoredAt: new Date(),
      },
    })
    const [generated, deleted] = generateSeason({
      seed: 99,
      cards: 12,
      firstMs: Date.UTC(2026, 8, 1, 18),
      everyDays: 1,
      sourceId: site.sourceId,
      disciplineId: discipline.id,
      ownerId: site.ownerId,
      scheibenIdBase: 9_900,
    }).filter((card) => card.shots.some((shot) => shot.stellung !== 0))
    const { cardId } = await writeRevision(db, generated)
    const { cardId: trashedId } = await writeRevision(db, deleted)
    await db.card.update({ where: { id: trashedId }, data: { deletedAt: new Date() } })
    const ids = async () => (await ownerCards(db, { ownerId: site.ownerId })).map((c) => c.id)
    expect(await ids()).not.toContain(cardId)
    expect(await chooseCardScoring(db, { cardId, ownerId: site.ownerId, scoring: "rings" })).toBe(
      false
    )
    // wartend in einer ignorierten Disziplin: „Offen“ und die Zahl am Start-Symbol zeigen sie nicht
    const pendingBefore = await pendingCount(db, site.ownerId)
    const [, , waitingInput] = generateSeason({
      seed: 98,
      cards: 12,
      firstMs: Date.UTC(2026, 7, 1, 18),
      everyDays: 1,
      sourceId: site.sourceId,
      disciplineId: discipline.id,
      ownerId: site.ownerId,
      scheibenIdBase: 9_950,
    }).filter((card) => card.shots.some((shot) => shot.stellung !== 0))
    const { cardId: waitingId } = await writeRevision(db, {
      ...waitingInput,
      card: { ...waitingInput.card, ownerPending: true, sportpassId: BigInt(98_765) },
    })
    expect(await pendingCount(db, site.ownerId)).toBe(pendingBefore)
    expect((await pendingFirstCards(db, site.ownerId)).map((p) => p.card.id)).not.toContain(
      waitingId
    )
    expect(await cardWithShots(db, { cardId, ownerId: site.ownerId })).toBeNull()
    expect((await trashCards(db, site.ownerId)).map((t) => t.card.id)).not.toContain(trashedId)
    expect(await waitingForDiscipline(db, site.ownerId)).toBe(baseline)

    await db.discipline.update({ where: { id: discipline.id }, data: { ignoredAt: null } })
    expect(await ids()).toContain(cardId)
    expect(await pendingCount(db, site.ownerId)).toBe(pendingBefore + 1)
    expect((await trashCards(db, site.ownerId)).map((t) => t.card.id)).toContain(trashedId)

    // neu und ohne Scheibenbild: die Scheibe wartet auf die Einordnung
    await db.discipline.update({ where: { id: discipline.id }, data: { targetId: null } })
    expect(await waitingForDiscipline(db, site.ownerId)).toBe(baseline + 1)
    await db.discipline.update({ where: { id: discipline.id }, data: { confirmedAt: new Date() } })
    expect(await waitingForDiscipline(db, site.ownerId)).toBe(baseline)

    await db.card.deleteMany({ where: { disciplineId: discipline.id } })
    await db.discipline.delete({ where: { id: discipline.id } })
  })
})

describe("Herkunft, Ort und Grundlage für die Ansichten", () => {
  it("Übersicht und Seite nennen Herkunft, Grundlage, Ort und Summen; das Trefferbild die Trefferlage als Summe", async () => {
    const ids: string[] = []
    const entered = async (
      origin: "manual" | "pdf" | "treffsicher",
      details: Parameters<typeof writeEnteredCard>[1]["details"],
      extra: { place?: string; importKey?: string } = {}
    ) => {
      const result = await writeEnteredCard(db, {
        ownerId: site.ownerId,
        origin,
        disciplineId: site.disciplineId,
        startedAtMs: FIRST_MS - 2 * DAY_MS - ids.length * 60_000,
        kind: "training",
        details,
        reason: "eingetragen",
        ...extra,
      })
      if (result.kind !== "saved") throw new Error(result.kind)
      ids.push(result.cardId)
      return result.cardId
    }
    try {
      const series = await entered(
        "manual",
        {
          series: [921, 905, 934, 912].map((decimalTenths, i) => ({
            series: i + 1,
            shots: 10,
            rings: 88,
            decimalTenths,
          })),
        },
        { place: "Vereinsheim Nord" }
      )
      const waiting = await entered("pdf", {})
      const total = await entered(
        "treffsicher",
        { total: { shots: 40, rings: 362 }, center: { xUm: 1400, yUm: -900 } },
        { importKey: `treffsicher:reads-${site.siteId}` }
      )

      const overview = await ownerCards(db, { ownerId: site.ownerId })
      const byId = new Map(overview.map((card) => [card.id, card]))
      expect(byId.get(series)?.provenance).toBe("entered")
      expect(byId.get(series)?.projection.detail).toMatchObject({
        rings: "series",
        tenths: "series",
      })
      expect(byId.get(waiting)?.provenance).toBe("printout")
      expect(byId.get(waiting)?.projection.detail).toMatchObject({ rings: null, tenths: null })
      expect(byId.get(total)?.provenance).toBe("entered")
      expect(
        new Set(overview.filter((card) => !ids.includes(card.id)).map((c) => c.provenance))
      ).toEqual(new Set(["measured"]))

      const page = await cardWithShots(db, { cardId: series, ownerId: site.ownerId })
      expect(page).toMatchObject({ provenance: "entered", place: "Vereinsheim Nord" })
      expect(page?.sums?.series.map((s) => s.decimalTenths)).toEqual([921, 905, 934, 912])
      expect(page?.shots).toEqual([])
      expect(
        (await cardWithShots(db, { cardId: waiting, ownerId: site.ownerId }))?.place
      ).toBeNull()

      const pattern = await patternCardsOf(db, { ownerId: site.ownerId, ids: [series, total] })
      const centers = Object.fromEntries(pattern.map((card) => [card.id, card.summaryCenter]))
      expect(centers[total]).toEqual({ xUm: 1400, yUm: -900, n: 40 })
      expect(centers[series]).toBeNull()
    } finally {
      await db.card.deleteMany({ where: { id: { in: ids } } })
    }
  })
})

describe("wartet eine Scheibe vom Ausdruck noch auf die Anlage?", () => {
  it("mit offenem Auftrag ohne Angabe, nach dem Zurückziehen `waiting: false`; gemessene ohne Feld", async () => {
    const saved = await writeEnteredCard(db, {
      ownerId: site.ownerId,
      origin: "pdf",
      disciplineId: site.disciplineId,
      startedAtMs: FIRST_MS - 3 * DAY_MS,
      kind: "training",
      details: {},
      reason: "printout",
    })
    if (saved.kind !== "saved") throw new Error(saved.kind)
    const request = await db.cardRequest.create({
      data: {
        userId: site.ownerId,
        siteId: site.siteId,
        scheibenId: 4242,
        day: "2026-03-29",
        cardId: saved.cardId,
      },
    })
    try {
      const overview = async () =>
        new Map((await ownerCards(db, { ownerId: site.ownerId })).map((c) => [c.id, c]))
      expect((await overview()).get(saved.cardId)).not.toHaveProperty("waiting")
      expect(
        await cardWithShots(db, { cardId: saved.cardId, ownerId: site.ownerId })
      ).not.toHaveProperty("waiting")

      expect(await dismissRequest(db, { userId: site.ownerId, requestId: request.id })).toBe(true)
      const after = await overview()
      expect(after.get(saved.cardId)?.waiting).toBe(false)
      expect(
        (await cardWithShots(db, { cardId: saved.cardId, ownerId: site.ownerId }))?.waiting
      ).toBe(false)
      const measured = [...after.values()].filter((c) => c.provenance === "measured")
      expect(measured.length).toBeGreaterThan(0)
      for (const card of measured) expect(card).not.toHaveProperty("waiting")
      // ohne Ausdruck (getippte ID) ist die Uhrzeit nicht bekannt; gemessene tragen kein Merkmal
      expect(after.get(saved.cardId)?.timeUnknown).toBe(true)
      expect(
        (await cardWithShots(db, { cardId: saved.cardId, ownerId: site.ownerId }))?.timeUnknown
      ).toBe(true)
      for (const card of measured) expect(card).not.toHaveProperty("timeUnknown")
    } finally {
      await db.card.delete({ where: { id: saved.cardId } })
    }
  })
})

describe("timeKnown", () => {
  it("eine Scheibe vom Ausdruck ohne Ausdruck und eine ohne Uhrzeit eingetragene haben keine bekannte Uhrzeit", () => {
    const known = { timeUnknown: false }
    expect(timeKnown({ origin: "pdf", printouts: 0, ...known })).toBe(false)
    expect(timeKnown({ origin: "pdf", printouts: 1, ...known })).toBe(true)
    expect(timeKnown({ origin: "raw", printouts: 0, ...known })).toBe(true)
    expect(timeKnown({ origin: "manual", printouts: 0, ...known })).toBe(true)
    expect(timeKnown({ origin: "manual", printouts: 0, timeUnknown: true })).toBe(false)
  })
})
