"use server"

import { isCardIdInput, shooterId } from "@/lib/action-guards"
import { db } from "@/lib/db"
import { writeShotExclusion } from "@/lib/db/cards"
import type { ActionResult } from "@/lib/types"

import { excludedFromRaw } from "./raw"
import { SHOTS_TEXTS } from "./texts"

// Schüsse herausnehmen (SF-12): nur eigene, sichtbare, gemessene Scheiben, auch für Admins. Danach rechnet die Seite über
// `router.refresh()` neu.

/** höchstens so viele Fingerabdrücke je Aufruf; eine Scheibe hat weit weniger Schüsse */
const MAX_SHOTS = 500

const isFingerprintList = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length <= MAX_SHOTS &&
  value.every((item) => typeof item === "string" && item.length > 0 && item.length <= 64)

/**
 * die ganze neue Menge der herausgenommenen Schüsse einer Scheibe setzen (`fingerprints`, leer: alle zählen); `out` und
 * `back` sagen, wie viele neu heraus und wieder zurück sind
 */
export async function setExcludedShots(
  cardId: string,
  fingerprints: string[]
): Promise<ActionResult<{ out: number; back: number }>> {
  try {
    const ownerId = await shooterId()
    if (!ownerId) return { error: SHOTS_TEXTS.reload }
    if (!isCardIdInput(cardId)) return { error: SHOTS_TEXTS.missing }
    if (!isFingerprintList(fingerprints)) return { error: SHOTS_TEXTS.changed }
    // der Rohstand vor der Sperre gelesen; kam inzwischen ein neuer Stand, lehnt `writeShotExclusion` ab
    const raw = await excludedFromRaw(db, { cardId, ownerId })
    const result = await writeShotExclusion(db, { cardId, ownerId, out: fingerprints, raw })
    switch (result.kind) {
      case "saved":
        return { success: true, data: { out: result.out, back: result.back } }
      case "unchanged":
        return { success: true, data: { out: 0, back: 0 } }
      case "missing":
      case "notMeasured":
        return { error: SHOTS_TEXTS.missing }
      case "unknownShot":
        return { error: SHOTS_TEXTS.changed }
      case "noneLeft":
        return { error: SHOTS_TEXTS.noneLeft }
    }
  } catch {
    return { error: SHOTS_TEXTS.failed }
  }
}
