// Lesen für das Blatt „Schüsse herausnehmen“ (SF-12). Die geteilte Seite liest es nie.

import type { Db } from "@/lib/db"

import { shotFromRow, type ShotInput } from "../db/cards"
import { VISIBLE_CARD } from "../db/visible"

import { shotChoices, type ShotChoice } from "./rules"

/**
 * Die Schüsse für das Blatt „Schüsse herausnehmen“ (SF-12): die der aktuellen Revision und die herausgenommenen (je
 * Fingerabdruck die jüngste Zeile, aus einer früheren Revision). Nur für den Besitzer und nur an gemessenen Scheiben
 * der Anlage; sonst null (eingetragene ändert man im Formular, Scheiben vom Ausdruck haben keine eigenen Schüsse).
 */
export async function cardShotChoices(
  db: Db,
  { cardId, ownerId }: { cardId: string; ownerId: string }
): Promise<ShotChoice[] | null> {
  const card = await db.card.findFirst({
    where: { id: cardId, ownerId, ...VISIBLE_CARD, origin: "raw", sourceId: { not: null } },
    select: { excludedShots: true, currentRevisionId: true },
  })
  if (!card?.currentRevisionId) return null
  const current = (
    await db.shot.findMany({
      where: { revisionId: card.currentRevisionId },
      orderBy: { seq: "asc" },
    })
  ).map(shotFromRow)
  const out = new Map<string, ShotInput>()
  if (card.excludedShots.length) {
    const rows = await db.shot.findMany({
      where: { cardId, fingerprint: { in: card.excludedShots } },
      orderBy: { id: "desc" },
    })
    for (const row of rows)
      if (!out.has(row.fingerprint)) out.set(row.fingerprint, shotFromRow(row))
  }
  return shotChoices(current, [...out.values()])
}
