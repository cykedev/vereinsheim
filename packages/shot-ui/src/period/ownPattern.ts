// „Dein Muster“: woran die Ringe eines Zeitraums hängen, in höchstens drei Sätzen (Ringverlust, Lage, Form). Rein,
// ohne React; der Wortlaut steht nur hier (Textbuch).

import type { PatternSentence } from "./patternWords"

/** das Muster eines Zeitraums, fertig für Karte und Kopfzeile; der Server rechnet es, der Browser zeigt es nur */
export interface OwnPattern {
  /**
   * höchstens drei Sätze in fester Folge: Ringverlust, Lage, Form; ein Satz steht nur, wenn sein Urteil ihn trägt.
   * Leer ohne Muster (`reason`)
   */
  sentences: readonly PatternSentence[]
  /** die Antwort in einem kurzen Satz, für die Zeile im Kopf des Zeitraums */
  headline: string
  /** statt der Sätze: warum es noch kein Muster gibt; null mit Muster */
  reason: string | null
  /** worüber gerechnet ist, in Worten; null ohne Muster */
  basis: string | null
}
