// Die Werte eines Ausdrucks an seine Scheibe ([[meyton-printout]] „Werte lesen“): Unter den Ausdrucken einer Scheibe vom
// Ausdruck ohne Brücke gibt der zuletzt gedruckte mit gespeicherter Lesung die Angaben (`readingOrder`); passt seine
// Lesung nicht zur Disziplin (Scheibenbild, Schusszahl), ist er `inconsistent`, behält die Lesung, und der nächste kommt
// dran. Geschrieben wird über `writeEnteredCardIn` (Herkunft `pdf`): gleiche Angaben ändern nichts, andere sind eine neue
// Revision. Ändert sich die Disziplin, ruft `recomputeDisciplineCard` dies erneut. Eine Scheibe aus Treffsicher, die die
// Werte ihres Ausdrucks übernommen hat (Schlüssel `treffsicher:`), liest einen Ausdruck im Modus Probe als Wertung wie
// bei der Übernahme (`scoringReading`); sonst würde sie beim nächsten Lesen eine Scheibe nur aus Probe. Sie nimmt nur
// Ausdrucke, deren Lesung zu den Zahlen ihrer Revision aus Treffsicher passt (`fitsEnteredTotal`); passt keiner oder
// gibt keiner Werte (etwa nach einer anderen Disziplin), bleibt sie, wie sie ist, ohne Revision ohne Angaben.

import type { Prisma } from "@/generated/prisma/client"

import { writeEnteredCardIn } from "../db/entered"
import { IMPORT_KEY } from "../entered/details"
import { lockCard } from "../db/purge"
import { DISCIPLINE_FACTS_SELECT, disciplineFacts } from "./plausibility"
import { markPrintoutValues } from "./queries"
import {
  detailsFromReading,
  fitsEnteredTotal,
  readingOrder,
  scoringReading,
  storedReading,
  withPositionsFirst,
} from "./values"

type Tx = Prisma.TransactionClient

/** `taken`: Werte vom Ausdruck geschrieben; `none`: kein Ausdruck gibt Werte; `skipped`: keine Scheibe vom Ausdruck */
export type ApplyOutcome = "taken" | "none" | "skipped"

/**
 * Wendet die Werte der Ausdrucke einer Scheibe an, in der Transaktion des Aufrufers und unter der Sperre ihrer Zeile.
 * Nur an einer eigenen, sichtbaren Scheibe ohne Brücke (nicht wartend, nicht im Papierkorb), vom Ausdruck oder aus
 * Treffsicher übernommen. Eine aus Treffsicher nimmt nur einen Ausdruck, der zu ihrem eingetragenen Ergebnis passt, und
 * bleibt sonst, wie sie ist. Gibt bei einer Scheibe vom Ausdruck keiner Werte, hat sie aber welche, bekommt sie eine
 * Revision ohne Angaben.
 */
export async function applyPrintoutValues(tx: Tx, cardId: string): Promise<ApplyOutcome> {
  if (!(await lockCard(tx, cardId))) return "skipped"
  const card = await tx.card.findUnique({
    where: { id: cardId },
    select: {
      ownerId: true,
      origin: true,
      sourceId: true,
      deletedAt: true,
      ownerPending: true,
      disciplineId: true,
      startedAt: true,
      kind: true,
      importKey: true,
      discipline: { select: DISCIPLINE_FACTS_SELECT },
      currentRevision: {
        select: {
          totalShots: true,
          _count: { select: { shots: true, seriesSums: true } },
        },
      },
      printouts: {
        select: {
          id: true,
          valuesStatus: true,
          reading: true,
          printedAt: true,
          storedAt: true,
        },
      },
      // die Zahlen, mit denen die Übernahme die Scheibe angelegt hat
      revisions: {
        where: { reason: "treffsicher" },
        orderBy: { number: "desc" },
        take: 1,
        select: { totalRings: true, totalDecimalTenths: true, totalShots: true },
      },
    },
  })
  const fromTreffsicher =
    card?.origin === "treffsicher" && card.importKey !== null && IMPORT_KEY.test(card.importKey)
  if (
    !card ||
    card.ownerId === null ||
    (card.origin !== "pdf" && !fromTreffsicher) ||
    card.sourceId !== null ||
    card.deletedAt !== null ||
    card.ownerPending
  )
    return "skipped"
  const ownerId = card.ownerId

  const write = (
    details: Parameters<typeof writeEnteredCardIn>[1]["details"],
    stand?: string | null
  ) =>
    writeEnteredCardIn(tx, {
      cardId,
      ownerId,
      origin: "pdf",
      disciplineId: card.disciplineId,
      startedAtMs: card.startedAt.getTime(),
      kind: card.kind,
      details,
      ...(stand === undefined ? {} : { stand }),
      reason: "printout",
    })

  const discipline = disciplineFacts(card.discipline)
  const transferred = card.importKey !== null && IMPORT_KEY.test(card.importKey)
  const entered = transferred ? card.revisions[0] : undefined
  const candidates = readingOrder(card.printouts)
    .filter((printout) => !entered || fitsEnteredTotal(storedReading(printout.reading), entered))
    .map((printout) => {
      const reading = storedReading(printout.reading)
      return {
        printout,
        result: detailsFromReading(transferred ? scoringReading(reading) : reading, discipline),
      }
    })
  for (const { printout, result } of withPositionsFirst(candidates)) {
    if (!result.ok) {
      if (printout.valuesStatus !== "inconsistent")
        await markPrintoutValues(tx, printout.id, "inconsistent")
      continue
    }
    const saved = await write(result.details, result.stand)
    if (saved.kind === "saved") {
      if (printout.valuesStatus !== "ok") await markPrintoutValues(tx, printout.id, "ok")
      return "taken"
    }
    await markPrintoutValues(tx, printout.id, "inconsistent")
  }
  // eine Scheibe aus Treffsicher ohne passenden Ausdruck, der Werte gibt, bleibt, wie sie ist
  if (entered) return "none"

  const revision = card.currentRevision
  const hasValues =
    revision !== null &&
    (revision._count.shots > 0 || revision._count.seriesSums > 0 || revision.totalShots !== null)
  if (hasValues) await write({}, null)
  return "none"
}
