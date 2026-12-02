// Herausgenommene Schüsse beim Einlesen der Brücke (SF-12) mit den eingefrorenen Fällen: Ein späterer Stand bringt sie
// nicht zurück (SF-10), und ein wieder aufgenommener Schuss kommt mit der Nummer, die Meyton ihm nach einer Löschung gibt
// (SF-22), aus dem Rohstand.

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { computeChecksum } from "@vereinsheim/ingest-contract/checksum"
import type { SnapshotV1 } from "@vereinsheim/ingest-contract/snapshot"
import { frozenExpected, frozenReadings } from "@vereinsheim/ssmdb2-cases/frozen"

import { createPrismaClient } from "@/lib/db"
import { createTestSite, type TestSite } from "../../../test/fixtures"
import { shotFingerprint, shotFromRow, writeShotExclusion } from "../db/cards"
import { excludedFromRaw } from "../excluded-shots/raw"

import { ingestBatch } from "./ingest"

const db = createPrismaClient()
let site: TestSite
let bridgeId: number
/** eine eigene ScheibenID je Test */
let nextId = 760_000

beforeAll(async () => {
  site = await createTestSite(db, "excluded-ingest")
  bridgeId = (
    await db.bridge.create({
      data: { siteId: site.siteId, name: "Test", tokenHash: `excluded-ingest-${site.siteId}` },
    })
  ).id
  await db.sportpassConsent.create({
    data: {
      userId: site.ownerId,
      siteId: site.siteId,
      sportpassId: BigInt(12345678),
      confirmedAt: new Date(),
      firstCardConfirmedAt: new Date(),
    },
  })
})
afterAll(async () => {
  await site.remove()
  await db.$disconnect()
})

/** die gesendeten Stände einer Scheibe eines Falls unter einer eigenen ScheibenID */
function sent(caseId: string, scheibenId = nextId++): SnapshotV1[] {
  const expected = frozenExpected(caseId).cards[0]
  const readings = frozenReadings(caseId)
  return expected.sentReadings.map((n) => {
    const s = readings
      .find((r) => r.reading === n)!
      .snapshots.find((x) => x.scheibenId === expected.scheibenId)!
    const data = {
      ...s.data,
      scheiben: {
        ...s.data.scheiben,
        rows: s.data.scheiben.rows.map((row) => ({ ...row, ScheibenID: String(scheibenId) })),
      },
    }
    return { ...s, scheibenId, data, checksum: computeChecksum(data) }
  })
}

const ingest = (snapshot: SnapshotV1) =>
  ingestBatch(db, { bridgeId, siteId: site.siteId, timeZone: "Europe/Berlin" }, [snapshot], {
    nowMs: Date.parse(snapshot.observedAt),
  })

async function onlyCard(scheibenId: number) {
  const cards = await db.card.findMany({
    where: { sourceId: site.sourceId, scheibenId },
    include: { currentRevision: { include: { shots: { orderBy: { seq: "asc" } } } } },
  })
  expect(cards).toHaveLength(1)
  return { ...cards[0], shots: cards[0].currentRevision!.shots.map(shotFromRow) }
}

/** wie die Action: erst den Rohstand lesen, dann unter der Sperre schreiben */
async function setOut(cardId: string, out: string[]) {
  const raw = await excludedFromRaw(db, { cardId, ownerId: site.ownerId })
  return writeShotExclusion(db, { cardId, ownerId: site.ownerId, out, raw })
}

describe("herausgenommene Schüsse beim Einlesen", () => {
  it("ein späterer Stand bringt sie nicht zurück, die neuen Schüsse kommen dazu (SF-10)", async () => {
    const snapshots = sent("SF-10")
    expect(snapshots).toHaveLength(3)
    await ingest(snapshots[0])
    await ingest(snapshots[1])
    const first = await onlyCard(snapshots[0].scheibenId)
    expect(first.shots).toHaveLength(20)

    const out = first.shots.slice(-2).map(shotFingerprint)
    expect(await setOut(first.id, out)).toMatchObject({ kind: "saved", out: 2 })
    expect((await onlyCard(snapshots[0].scheibenId)).shots).toHaveLength(18)

    await ingest(snapshots[2])
    const after = await onlyCard(snapshots[0].scheibenId)
    expect(after.id).toBe(first.id)
    expect(after.shots).toHaveLength(38)
    expect(after.shots.map(shotFingerprint)).not.toContain(out[0])
    expect(after.shots.map(shotFingerprint)).not.toContain(out[1])
  })

  it("wieder aufgenommen trägt der Schuss die Nummer nach der Löschung in Meyton (SF-22)", async () => {
    const snapshots = sent("SF-22")
    expect(snapshots).toHaveLength(2)
    await ingest(snapshots[0])
    const first = await onlyCard(snapshots[0].scheibenId)
    expect(first.shots).toHaveLength(20)
    const last = first.shots.at(-1)!
    expect(last.treffer).toBe(20)
    const fingerprint = shotFingerprint(last)
    expect(await setOut(first.id, [fingerprint])).toMatchObject({ kind: "saved", out: 1 })

    // Meyton löscht Schuss 5, die übrigen rücken nach; der herausgenommene bleibt draußen
    await ingest(snapshots[1])
    const corrected = await onlyCard(snapshots[0].scheibenId)
    expect(corrected.shots).toHaveLength(18)
    expect(corrected.shots.map(shotFingerprint)).not.toContain(fingerprint)

    expect(await setOut(first.id, [])).toMatchObject({ kind: "saved", back: 1 })
    const back = await onlyCard(snapshots[0].scheibenId)
    expect(back.shots).toHaveLength(19)
    const returned = back.shots.find((shot) => shotFingerprint(shot) === fingerprint)
    expect(returned?.treffer).toBe(19)
    expect(back.shots.map((shot) => shot.treffer)).toEqual(
      Array.from({ length: 19 }, (_, i) => i + 1)
    )
  })
})
