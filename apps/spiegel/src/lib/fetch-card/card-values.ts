// Die Werte einer Scheibe aus einem Ausdruck: für eine neue Scheibe vom Ausdruck (`fetchCard`, `importPrintoutIn`) und für
// eine Scheibe aus Treffsicher, die ein passender Ausdruck ergänzt (`adoptPrintoutValues`). Rein.

import type { DisciplineFacts } from "../printouts/plausibility"
import type { StoredPrintout } from "../printouts/store"
import { detailsFromReading } from "../printouts/values"

/**
 * Die Angaben einer neuen Scheibe aus dem Ausdruck: passt die Lesung zur Disziplin, ihre Werte (ohne Lagen, wenn nur
 * die Lagen nicht passen) und die Standnummer; sonst keine (`inconsistent`, wenn der Ausdruck eine Lesung hatte)
 */
export function newCardValues(file: StoredPrintout | null, discipline: DisciplineFacts) {
  const reading = file?.values.reading ?? null
  if (reading === null) return { details: {}, stand: undefined, inconsistent: false }
  const result = detailsFromReading(reading, discipline)
  return result.ok
    ? { details: result.details, stand: result.stand, inconsistent: false }
    : { details: {}, stand: undefined, inconsistent: true }
}
