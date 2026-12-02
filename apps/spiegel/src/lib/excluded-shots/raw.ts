// Herausgenommene Schüsse aus dem Rohstand (SF-12): Ein wieder aufgenommener Schuss kommt so zurück, wie Meyton ihn
// jetzt führt, nicht als gespeicherte Zeile einer früheren Revision. Nach einer Löschung in Meyton trägt er die
// nachgerückte Nummer (SF-22); einen gelöschten gibt es nicht mehr.

import type { Db } from "@/lib/db"

import { shotFingerprint, type ExcludedInRaw } from "../db/cards"
import { loadSnapshot } from "../db/raw"
import { adaptStored, disciplineContext, type IngestTarget } from "../ingest/ingest"

/**
 * die herausgenommenen Schüsse einer eigenen gemessenen Scheibe im Rohstand ihrer aktuellen Revision, gedeutet mit
 * demselben Adapter wie beim Einlesen. null, wenn keiner herausgenommen ist oder der Stand nicht zu deuten ist: Dann
 * gelten die gespeicherten Zeilen (`latestShotRows`).
 */
export async function excludedFromRaw(
  db: Db,
  { cardId, ownerId }: { cardId: string; ownerId: string }
): Promise<ExcludedInRaw | null> {
  const card = await db.card.findFirst({
    where: { id: cardId, ownerId, origin: "raw" },
    select: {
      excludedShots: true,
      clockOffsetMs: true,
      source: { select: { siteId: true, site: { select: { timeZone: true } } } },
      currentRevision: { select: { rawSnapshotId: true } },
    },
  })
  const rawSnapshotId = card?.currentRevision?.rawSnapshotId
  if (!card?.excludedShots.length || !card.source || rawSnapshotId == null) return null
  // die Brücke spielt hier keine Rolle: gelesen wird nur
  const target: IngestTarget = {
    bridgeId: 0,
    siteId: card.source.siteId,
    timeZone: card.source.site.timeZone,
  }
  const snapshot = await loadSnapshot(db, rawSnapshotId)
  const context = await disciplineContext(db, target, snapshot)
  if ("problems" in context) return null
  const adapted = await adaptStored(
    db,
    target,
    snapshot,
    { previousLifesign: null, previousLifesignAtMs: null },
    context.known,
    card.clockOffsetMs
  )
  if (adapted.kind === "quarantine") return null
  const excluded = new Set(card.excludedShots)
  return {
    rawSnapshotId,
    shots: adapted.card.shots.filter((shot) => excluded.has(shotFingerprint(shot))),
  }
}
