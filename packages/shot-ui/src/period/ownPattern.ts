// „Dein Muster“: woran die Ringe eines Zeitraums hängen, in höchstens drei Sätzen (Ringverlust, Lage, Form). Rein,
// ohne React; der Wortlaut steht nur hier (Textbuch).

import type { PatternVerdicts } from "@vereinsheim/shot-core/analysis"
import type { Scoring } from "@vereinsheim/shot-core/metrics"
import { pooledRingLoss, type PooledRingLoss } from "@vereinsheim/shot-core/projection"
import { formatInteger } from "@vereinsheim/lib/format"

import { shownRingLoss } from "../analysis/ringLoss"
import { formatValue, ringsText } from "../format"
import type { PeriodItem } from "./item"
import { positionWords, shapeSentence, type PatternSentence } from "./patternWords"
import { CARD_WORDS, type PeriodWords } from "./words"

/** das Muster eines Zeitraums, fertig für Karte und Kopfzeile; der Server rechnet es, der Browser zeigt es nur */
export interface OwnPattern {
  /**
   * höchstens drei Sätze in fester Folge: Ringverlust, Lage, Form; ein Satz steht nur, wenn sein Urteil ihn trägt.
   * Leer ohne Muster (`reason`)
   */
  sentences: readonly PatternSentence[]
  /**
   * die Antwort in einem kurzen Satz ohne Zahl, für die Zeile im Kopf des Zeitraums: Die Zeile soll am Telefon in zwei
   * Zeilen passen, in jedem Zustand
   */
  headline: string
  /** statt der Sätze: warum es noch kein Muster gibt; null mit Muster */
  reason: string | null
  /** worüber gerechnet ist, in Worten; null ohne Muster */
  basis: string | null
}

/** ab so vielen Scheiben mit Ringverlust im Zeitraum gibt es ein Muster */
export const OWN_PATTERN_MIN_CARDS = 10

export interface OwnPatternInput {
  /** die Scheiben des Zeitraums, eine Familie */
  items: readonly PeriodItem[]
  /** Form und Lage über dieselben Scheiben, wie das Trefferbild sie urteilt (`patternVerdicts`) */
  verdicts: PatternVerdicts
  scoring: Scoring
  /** Einschießen zählt nur mit dem Schalter, wie im Ergebnis des Zeitraums */
  includeWarmup: boolean
  /**
   * die übliche Schusszahl der Familie (`itemUsual`, `projectedUsual`): auf sie ist der Ringverlust gerechnet; null
   * ohne Scheibe, die für Rekorde zählt, dann steht kein Satz zum Ringverlust
   */
  usual: number | null
}

const SPREAD_LEAD = "Die Ringe hängen an der Streuung."
const NO_PATTERN = "Kein klares Muster."
const POSITION_LEAD = "Die Ringe hängen an der Lage."

/**
 * Der Satz zum Ringverlust: was einer Scheibe der üblichen Schusszahl im Schnitt zum Höchstwert fehlt, über alle
 * Schüsse der Scheiben gerechnet. Den Lage-Anteil nennt er nur bei belegtem Versatz und wenn er gerundet über null
 * liegt (`shownRingLoss`, wie die Kachel „Ringverlust“ einer Scheibe); sonst trägt die Streuung alles. Der Lage-Anteil
 * je Scheibe misst gegen ihre eigene Mitte. Ohne Ringe, die gerundet fehlen, kein Satz.
 *
 * Auf die übliche Schusszahl gerechnet sind die Anteile Bruchteile: Gerundet werden die Summe und der Lage-Anteil wie
 * gezeigt, die Streuung ist der Rest. So ergeben die gezeigten Zahlen zusammen den gezeigten Ringverlust.
 */
function ringLossSentence(
  pooled: PooledRingLoss,
  usual: number,
  offset: boolean,
  scoring: Scoring
): PatternSentence | null {
  const digits = scoring === "rings" ? 0 : 1
  const unit = scoring === "rings" ? 1 : 10
  const scale = usual / pooled.shots
  const position = pooled.position * scale
  const spread = pooled.spread * scale
  // in Einheiten der Anzeige (ganze Ringe oder Zehntel) als ganze Zahlen
  const totalUnits = Math.round((position + spread) * unit)
  if (totalUnits <= 0) return null
  const total = ringsText(totalUnits / unit, digits)
  const one = total === "1 Ring"
  const start = `Auf ${formatInteger(usual)} Schuss ${one ? "fehlt" : "fehlen"} dir im Schnitt ${total}`
  const rest = one ? "Er geht auf die Streuung" : "Sie gehen auf die Streuung"
  if (!offset)
    return { lead: SPREAD_LEAD, more: `${start}. ${rest}, ein Versatz ist nicht belegt.` }
  // die Werte stehen schon in der Wertung: derselbe Wert unter beiden Schlüsseln, gelesen wird der der Wertung
  const shown = shownRingLoss(
    {
      positionLoss: { decimal: position, rings: position },
      spreadLoss: { decimal: spread, rings: spread },
    },
    scoring
  )
  // versetzt, aber der Versatz kostet keine Ringe: kein „die Lage kostet nichts“ vor dem Satz „Deine Lage ist versetzt“
  if (shown.position === null)
    return {
      lead: SPREAD_LEAD,
      more: `${start}. ${one ? "Er geht fast ganz auf die Streuung." : "Sie gehen fast alle auf die Streuung."}`,
    }
  const positionUnits = Math.round(shown.position * unit)
  const spreadUnits = totalUnits - positionUnits
  return {
    lead: positionUnits > spreadUnits ? POSITION_LEAD : SPREAD_LEAD,
    more: `${start}, etwa ${formatValue(spreadUnits / unit, digits)} durch die Streuung, ${formatValue(positionUnits / unit, digits)} durch die Lage.`,
  }
}

/** „im Zeitraum sind es 9“, „ist es eine“, „ist es keine“ */
const haveText = (n: number) =>
  n === 0 ? "ist es keine" : n === 1 ? "ist es eine" : `sind es ${formatInteger(n)}`

/**
 * „Dein Muster“ eines Zeitraums: höchstens drei Sätze in fester Folge. Der Ringverlust ist eine Summe ohne eigenes
 * Urteil; Lage und Form urteilen wie das Trefferbild, der Satz zur Lage steht nur bei belegtem Versatz
 * (`verdict === "offset"`), der zur Form nur bei „länglich“. Gezählt werden die Scheiben mit Ringverlust (jeder Schuss
 * mit Lage), ohne die, die nicht zählen, Einschießen nur mit `includeWarmup`. Unter `OWN_PATTERN_MIN_CARDS` ein Satz,
 * der sagt, was fehlt.
 */
export function ownPattern(input: OwnPatternInput, words: PeriodWords = CARD_WORDS): OwnPattern {
  const counted = input.items.filter(
    (item) => item.ringLoss && !item.excluded && (input.includeWarmup || !item.warmup)
  )
  const pooled = pooledRingLoss(
    counted.map((item) => item.ringLoss),
    input.scoring
  )
  if (!pooled || counted.length < OWN_PATTERN_MIN_CARDS)
    return {
      sentences: [],
      headline: `Noch zu wenige ${words.many}.`,
      reason: `Für dein Muster braucht es zehn ${words.many} mit Lage je Schuss, im Zeitraum ${haveText(counted.length)}.`,
      basis: null,
    }
  const { overTime, shape } = input.verdicts
  const offset = overTime.verdict === "offset"
  const form = shape?.verdict === "elongated" ? shapeSentence(shape) : null
  const ringLoss =
    input.usual === null ? null : ringLossSentence(pooled, input.usual, offset, input.scoring)
  const sentences: PatternSentence[] = [
    ringLoss,
    offset ? { lead: positionWords(overTime).lead, more: null } : null,
    form ? { lead: form, more: null } : null,
  ].filter((sentence) => sentence !== null)
  const shown = sentences.length
    ? sentences
    : [
        {
          lead: NO_PATTERN,
          more: "Ein Versatz ist nicht belegt. Auch eine längliche Gruppe ist nicht belegt.",
        },
      ]
  // die Kopfzeile in der Folge der Sätze, kurz: der Ringverlust, sonst Lage oder Form ohne Richtung und Zahl
  const headline = ringLoss
    ? ringLoss.lead
    : offset
      ? "Deine Lage ist versetzt."
      : form
        ? "Die Gruppe ist länglich."
        : NO_PATTERN
  return {
    sentences: shown,
    headline,
    reason: null,
    basis: `Über ${formatInteger(pooled.cards)} ${words.many} mit Lage je Schuss, zusammen ${formatInteger(pooled.shots)} Schuss.`,
  }
}
