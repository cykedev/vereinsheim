"use server"

import { isCardIdInput, shooterId } from "@/lib/action-guards"
import { db } from "@/lib/db"
import type { ActionResult } from "@/lib/types"

import { VISIBLE_CARD } from "./db/visible"

// Ob eine Scheibe in den Zahlen zählt ([[spiegel-navigation]] „Zählt nicht“): nur eigene, sichtbare Scheiben, auch für
// Admins. Danach rechnet die Seite über `router.refresh()` neu.

/** die Scheibe aus den Zahlen nehmen (`counts: false`) oder wieder hinein */
export async function setCardCounts(cardId: string, counts: boolean): Promise<ActionResult> {
  try {
    const ownerId = await shooterId()
    if (!ownerId) return { error: "Das geht gerade nicht. Lade die Seite neu." }
    if (typeof counts !== "boolean")
      return { error: "Das ließ sich nicht speichern. Bitte lade die Seite neu." }
    if (!isCardIdInput(cardId)) return { error: "Diese Scheibe gibt es nicht mehr." }
    const { count } = await db.card.updateMany({
      where: { id: cardId, ownerId, ...VISIBLE_CARD },
      data: { excludedAt: counts ? null : new Date() },
    })
    if (count === 0) return { error: "Diese Scheibe gibt es nicht mehr." }
    return { success: true }
  } catch {
    return { error: "Das ließ sich nicht speichern." }
  }
}
