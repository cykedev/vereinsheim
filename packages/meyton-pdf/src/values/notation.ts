// Was auf einem Ausdruck Ringe und was Zehntel sind. Meyton druckt Summen in zwei Schreibweisen: bei Freihand Ringe
// zuerst und Zehntel in Klammern („88 (92.7)“), bei Auflage Zehntel zuerst und Ringe in Klammern („294.0 (279)“). Eine
// Zahl mit Nachkommastelle ist immer Zehntel. Mehrdeutig sind nur Summen aus zwei ganzen Zahlen („0 (469)“ im Modus
// Probe bei Auflage): Sie deutet allein die Schreibweise, die derselbe Ausdruck an eindeutigen Stellen zeigt. Ohne sie
// bleiben sie ungelesen; geraten wird nie (SF-82).

import type { PrintedNumber, PrintedSum, PrintoutValues, SeriesValues } from "./types"

/** `mixed`: Der Ausdruck zeigt beide Schreibweisen, ein Widerspruch */
export type SumNotation = "ringsFirst" | "tenthsFirst" | "unknown" | "mixed"

/** eine gedeutete Summe; ein Teil ist null, wenn er nicht gedruckt ist */
export interface SumParts {
  rings: number | null
  tenths: number | null
}

/** eine gedeutete Zeile „Serien:“: je Serie Ringe oder Zehntel */
export type ListParts = { rings: number[] } | { tenths: number[] }

const isWhole = (n: PrintedNumber | null) => n !== null && n.decimals === 0
const isDecimal = (n: PrintedNumber | null) => n !== null && n.decimals === 1

/**
 * die Schreibweise aus den eindeutigen Summen (Ergebnis, Köpfe der Serien); nur wenn sie nichts sagen, aus der Zeile
 * „Serien:“ (Kommazahlen dort: Zehntel zuerst)
 */
export function sumNotation(
  values: Pick<PrintoutValues, "result" | "seriesList"> & { series: Pick<SeriesValues, "sum">[] }
): SumNotation {
  let ringsFirst = false
  let tenthsFirst = false
  for (const sum of [values.result, ...values.series.map((s) => s.sum)]) {
    if (sum === null) continue
    if (isWhole(sum.first) && isDecimal(sum.second)) ringsFirst = true
    if (isDecimal(sum.first) && isWhole(sum.second)) tenthsFirst = true
  }
  if (ringsFirst && tenthsFirst) return "mixed"
  if (ringsFirst) return "ringsFirst"
  if (tenthsFirst) return "tenthsFirst"
  return values.seriesList?.some(isDecimal) ? "tenthsFirst" : "unknown"
}

const ringsOf = (n: PrintedNumber) => n.tenths / 10

/**
 * Ringe und Zehntel einer gedruckten Summe in dieser Schreibweise; null, wenn nichts gedruckt ist; `invalid`, wenn die
 * Form nicht zur Schreibweise passt oder nur geraten wäre
 */
export function interpretSum(
  sum: PrintedSum | null,
  notation: SumNotation
): SumParts | "invalid" | null {
  if (sum === null) return null
  const { first, second } = sum
  if (first === null && second === null) return null
  const tenthsFirst = notation === "tenthsFirst"
  if (first !== null && second !== null) {
    if (isWhole(first) && isDecimal(second))
      return tenthsFirst ? "invalid" : { rings: ringsOf(first), tenths: second.tenths }
    if (isDecimal(first) && isWhole(second))
      return tenthsFirst ? { rings: ringsOf(second), tenths: first.tenths } : "invalid"
    if (isWhole(first) && isWhole(second))
      return tenthsFirst ? { rings: ringsOf(second), tenths: first.tenths } : "invalid"
    return "invalid"
  }
  if (first !== null)
    return isWhole(first)
      ? { rings: ringsOf(first), tenths: null }
      : { rings: null, tenths: first.tenths }
  // nur in Klammern: die zweite Zahl der Schreibweise
  if (isWhole(second)) return tenthsFirst ? { rings: ringsOf(second!), tenths: null } : "invalid"
  return tenthsFirst ? "invalid" : { rings: null, tenths: second!.tenths }
}

/**
 * die Zeile „Serien:“: Kommazahlen sind immer Zehntel, ganze Zahlen Ringe (bei Zehntel zuerst wären sie Zehntel ohne
 * Stelle, also mehrdeutig); gemischt nicht lesbar
 */
export function interpretList(
  list: readonly PrintedNumber[] | null,
  notation: SumNotation
): ListParts | "invalid" | null {
  if (list === null) return null
  if (list.every(isDecimal)) return { tenths: list.map((n) => n.tenths) }
  if (list.every(isWhole) && notation !== "tenthsFirst") return { rings: list.map(ringsOf) }
  return "invalid"
}
