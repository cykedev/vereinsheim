// Lesen für das Blatt „Schüsse herausnehmen“ (SF-12). Die geteilte Seite liest es nie.

import type { Db } from "@/lib/db"

import { latestShotRows, shotFromRow } from "../db/cards"
import { VISIBLE_CARD } from "../db/visible"

import { excludedFromRaw } from "./raw"
import { shotChoices, type ShotChoice } from "./rules"

/**
 * Die Schüsse für das Blatt „Schüsse herausnehmen“ (SF-12): die der aktuellen Revision und die herausgenommenen, wie
 * `writeShotExclusion` sie kennt (aus dem Rohstand, sonst die jüngste gespeicherte Zeile). Nur für den Besitzer und nur
 * an gemessenen Scheiben der Anlage; sonst null (eingetragene ändert man im Formular, Scheiben vom Ausdruck haben keine
 * eigenen Schüsse).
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
  const raw = await excludedFromRaw(db, { cardId, ownerId })
  const out = raw ? raw.shots : [...(await latestShotRows(db, cardId, card.excludedShots)).values()]
  return shotChoices(current, out)
}
