// Worte der Seite Vergleichen (Textbuch Spiegel): die Namen der Seiten, der Satz als Antwort, das Urteil je Zeile, die
// Grundlage, die Legende des Bilds und die Hinweise, wenn kein Vergleich geht. Rein, Datum über `@vereinsheim/lib/format`
// mit der Zeitzone als Parameter.

import {
  formatInteger,
  formatShortDay,
  formatTimeOfDay,
  formatWeekdayDay,
} from "@vereinsheim/lib/format"

import { directionName, formatSigned, formatValue } from "../format"
import type { Basis } from "../period/basis"
import { PREVIOUS_LABEL, type DateRange, type PeriodChoice } from "../period/calendar"
import { LEGEND_OUTLINES } from "../period/patternWords"
import { verdictText } from "../period/sentence"
import type { CardKind } from "../period/state"
import { CARD_WORDS, countOf } from "../period/words"
import type { CompareModel, CompareRow, SideName } from "./model"

/** die drei Arten des Vergleichs, wie das Segment oben sie nennt */
export const COMPARE_TYPES = [
  { value: "cards", label: "Zwei Scheiben" },
  { value: "periods", label: "Zwei Zeiträume" },
  { value: "kind", label: "Wettkampf und Training" },
] as const

/** die Art für beide Zeiträume */
export const COMPARE_KINDS: readonly { value: CardKind; label: string }[] = [
  { value: "all", label: "Alle Arten" },
  { value: "training", label: "Training" },
  { value: "competition", label: "Wettkampf" },
]

/** unter dieser Differenz heißt es „gleich viele“: zwei Stellen nach dem Komma zeigten 0,00 */
const LEVEL = 0.005

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
/** das Ende eines Satzes: Endet er mit einem Datum („am 29.09.“), trägt der Punkt des Datums ihn */
const ended = (text: string) => (text.endsWith(".") ? text : `${text}.`)

/** Seiten bei Wettkampf und Training: A ist Wettkampf, B Training */
export const KIND_NAMES: { a: SideName; b: SideName } = {
  a: { name: "Wettkampf", at: "im Wettkampf", short: "Wettkampf" },
  b: { name: "Training", at: "im Training", short: "Training" },
}

/** ein Zeitraum als Seite: der Name wie im Fortschritt, im Satz mit Präposition */
export function periodSideName(choice: PeriodChoice | "previous", range: DateRange): SideName {
  if (choice === "previous")
    return { name: PREVIOUS_LABEL, at: "im Zeitraum davor", short: "davor" }
  switch (choice.type) {
    case "rolling": {
      const short =
        choice.days === 182 ? "6 Monate" : choice.days === 365 ? "12 Monate" : `${choice.days} Tage`
      // im Dativ: „Tage“ zu „Tagen“, „Monate“ zu „Monaten“
      return { name: range.label, at: `in den letzten ${short.replace(/e$/, "en")}`, short }
    }
    case "all":
      return { name: range.label, at: "in allem", short: range.label }
    case "named":
      return { name: range.label, at: `in „${range.label}“`, short: range.label }
    case "free":
      return {
        name: range.label,
        at: `vom ${range.label.replace(" – ", " bis ")}`,
        // „01.07.2026 – 30.09.2026“ kurz „01.07.–30.09.“
        short: range.label.replace(/(\d{2}\.\d{2}\.)\d{4}/g, "$1").replace(" – ", "–"),
      }
  }
}

/**
 * zwei Scheiben als Seiten: im Chip Wochentag, Tag und Ergebnis („Do 09.10., 362,4“), im Satz der Tag („am 09.10.“),
 * an demselben Tag mit Uhrzeit
 */
export function cardSideNames(
  a: { startedAtMs: number; total: string | null; timeUnknown?: boolean },
  b: { startedAtMs: number; total: string | null; timeUnknown?: boolean },
  timeZone: string
): { a: SideName; b: SideName } {
  const day = (ms: number) => formatShortDay(new Date(ms), timeZone)
  const sameDay = day(a.startedAtMs) === day(b.startedAtMs)
  const name = (card: typeof a): SideName => {
    const at = new Date(card.startedAtMs)
    const when = formatWeekdayDay(at, timeZone)
    const time = card.timeUnknown ? null : formatTimeOfDay(at, timeZone)
    return {
      name: card.total === null ? when : `${when}, ${card.total}`,
      at:
        sameDay && time ? `am ${day(card.startedAtMs)} um ${time}` : `am ${day(card.startedAtMs)}`,
      short: sameDay && time ? time : day(card.startedAtMs),
    }
  }
  return { a: name(a), b: name(b) }
}

const unitWord = (model: Pick<CompareModel, "unit">) =>
  model.unit === "shot" ? "Schüsse" : "Scheiben"

/** ein Hinweis statt des Vergleichs, wenn eine Seite leer ist; sonst null */
export function emptySideText(model: Pick<CompareModel, "type" | "a" | "b">): string | null {
  if (model.a.cards && model.b.cards) return null
  if (model.type === "kind")
    return model.a.cards
      ? "In diesem Zeitraum gibt es kein Training."
      : "In diesem Zeitraum gibt es keinen Wettkampf."
  const empty = model.a.cards ? model.b : model.a
  return `${empty.name} hat keine Scheibe. Wähle einen anderen Zeitraum.`
}

/**
 * Die Antwort als Satz: zuerst das Ergebnis je Schuss (A gegen B), dann Streuung und Lage. Ein Urteil nur mit Test;
 * „gleich viele“ unter 0,005 Ringen.
 */
export function compareSentence(model: CompareModel): { lead: string; more: string | null } {
  const empty = emptySideText(model)
  if (empty) return { lead: empty, more: null }
  if (model.unit === "shot" && (model.a.reason || model.b.reason))
    return {
      lead: "Ein Vergleich Schuss für Schuss braucht Einzelschüsse auf beiden Scheiben.",
      more: null,
    }
  const c = model.result.comparison
  if (!c || c.test === null)
    return { lead: `Für einen Vergleich sind es zu wenige ${unitWord(model)}.`, more: null }
  const a = model.a.at
  const b = model.b.at
  const lead =
    Math.abs(c.delta) < LEVEL
      ? ended(`${capital(a)} gleich viele Ringe je Schuss wie ${b}`)
      : `${capital(a)} ${formatValue(Math.abs(c.delta), 2)} Ringe je Schuss ${
          c.delta > 0 ? "mehr" : "weniger"
        } als ${ended(b)} ${
          c.verdict === "unclear"
            ? "Ein klarer Unterschied ist das nicht."
            : "Das ist ein klarer Unterschied."
        }`
  const spread = model.spread.comparison
  const spreadClear = spread !== null && spread.verdict !== "unclear"
  const shift = model.position?.verdict === "shifted" ? model.position : null
  const more = [
    spreadClear
      ? `Die Streuung ist ${a} klar ${spread.verdict === "lower" ? "kleiner" : "größer"}.`
      : null,
    shift
      ? `Die Mitte lag ${a} ${formatValue(shift.distanceUm / 1000, 1)} mm weiter ${directionName(shift.shiftUm)}.`
      : null,
  ].filter(Boolean)
  return {
    lead,
    more: more.length ? more.join(" ") : "Streuung und Lage zeigen keinen klaren Unterschied.",
  }
}

/**
 * welche Seite eine Zeile in Gold zeigt: die mit dem klar besseren Wert (Test und Mittel zeigen dieselbe Richtung); ohne
 * klaren Unterschied oder bei einer Zahl ohne Richtung (Tempo) keine
 */
export function goldSide(row: CompareRow): "a" | "b" | null {
  const c = row.comparison
  if (!c || c.test === null || c.verdict === "unclear" || row.better === "none") return null
  const aHigher = c.verdict === "higher"
  return aHigher === (row.better === "higher") ? "a" : "b"
}

/**
 * Was eine Zeile aufgeklappt sagt: über wie viele Scheiben jede Seite rechnet, mit dem kurzen Namen aus dem Kopf der
 * Tabelle und einem Doppelpunkt (ein Name wie „2026“ liefe sonst in die Zahl), dann der Abstand A − B und das Urteil in
 * Alltagsworten („90 Tage: 7 von 13 Scheiben · davor: 2 Scheiben · Abstand +0,19 · zu wenige Scheiben“). Zählt auf
 * einer Seite alles, nur ihre Zahl. Warum die übrigen nicht zählen, steht in der
 * Grundlage unter der Tabelle (`basisText`): Je Seite und Grund wäre die Zeile am Telefon zu lang. Bei zwei Scheiben
 * null, dort gibt es nichts aufzuklappen.
 */
export function rowDetail(
  row: CompareRow,
  names: { a: Pick<SideName, "short">; b: Pick<SideName, "short"> }
): string | null {
  if (!row.basis) return null
  const side = (name: string, basis: Basis) =>
    basis.counted === 0
      ? `${name}: keine ${CARD_WORDS.one} mit Wert`
      : basis.counted === basis.of
        ? `${name}: ${countOf(basis.counted, CARD_WORDS)}`
        : `${name}: ${formatInteger(basis.counted)} von ${countOf(basis.of, CARD_WORDS)}`
  const c = row.comparison
  return [
    side(names.a.short, row.basis.a),
    side(names.b.short, row.basis.b),
    c ? `Abstand ${formatSigned(c.delta, row.decimals)}` : null,
    c ? verdictText(c, row.better) : null,
  ]
    .filter(Boolean)
    .join(" · ")
}

/** liegen die Mitten klar auseinander? Dann steht der Abstand in Gold */
export const positionClear = (model: Pick<CompareModel, "position">) =>
  model.position?.verdict === "shifted"

/** die Zeile unter der Tabelle: was Gold heißt, ohne Urteil warum keins */
export function tableNote(model: CompareModel): string {
  const c = model.result.comparison
  if (!c || c.test === null) return `Für ein Urteil sind es zu wenige ${unitWord(model)}.`
  return "Gold mit ✓ heißt: ein klarer Unterschied, dieser Wert ist besser. Sonst ist kein Unterschied belegt."
}

/** der Abstand der Mitten als Wert der Zeile Lage („1,1 mm auseinander“); ohne Lage null */
export function positionValue(model: CompareModel): string | null {
  const p = model.position
  return p ? `${formatValue(p.distanceUm / 1000, 1)} mm auseinander` : null
}

/**
 * warum eine Zeile ohne Wert ist („–“ mit Grund); hat die Seite keine Einzelschüsse, ihr Grund („Nur Serien-Summen.“)
 */
export function missingReason(
  row: Pick<CompareRow, "key">,
  side?: Pick<CompareModel["a"], "reason">
): string {
  if (side?.reason) return `${capital(side.reason)}.`
  if (row.key.startsWith("group.")) return "Ohne Lage der Schüsse."
  if (row.key.startsWith("time.")) return "Ohne Zeit der Schüsse."
  return "Ohne Wertungsschuss."
}

const cards = (n: number) => `${formatInteger(n)} ${n === 1 ? "Scheibe" : "Scheiben"}`

/**
 * die Grundlage unter den Zeilen: Scheiben und Schüsse je Seite mit denen ohne Lage je Schuss und ohne Werte, geteilte
 * Scheiben, bei zwei Scheiben die Schüsse; fehlen einer Scheibe die Einzelschüsse, warum
 */
export function basisText(model: CompareModel): string {
  if (model.unit === "shot") {
    const reasons = [
      model.a.reason ? `A: ${model.a.reason}.` : null,
      model.b.reason ? `B: ${model.b.reason}.` : null,
    ].filter(Boolean)
    if (reasons.length)
      return `${reasons.join(" ")} Schuss für Schuss vergleicht Spiegel nur Einzelschüsse.`
    return `Verglichen Schuss für Schuss: ${formatInteger(model.a.shots)} gegen ${formatInteger(model.b.shots)} Wertungsschüsse.`
  }
  const side = (label: string, s: CompareModel["a"]) =>
    `${label}: ${cards(s.cards)}, ${formatInteger(s.shots)} Schuss${
      s.withoutPosition ? `, ${formatInteger(s.withoutPosition)} ohne Lage je Schuss` : ""
    }${s.withoutValues ? `, ${formatInteger(s.withoutValues)} ohne Werte` : ""}.`
  const shared = model.shared
    ? model.shared === 1
      ? " 1 Scheibe liegt in beiden Zeiträumen. Sie zählt nur in A."
      : ` ${formatInteger(model.shared)} Scheiben liegen in beiden Zeiträumen. Sie zählen nur in A.`
    : ""
  return `${side("A", model.a)} ${side("B", model.b)}${shared}`
}

/** die Legende unter dem Bild; ohne jede Lage der Hinweis, dass das Bild fehlt */
export function pictureLegend(picture: CompareModel["picture"]): string {
  if (picture.style === "outlines") return LEGEND_OUTLINES
  if (picture.style === "mixed")
    return `${LEGEND_OUTLINES} Die kleinere Seite steht mit jedem Schuss als Punkt.`
  const none = (side: CompareModel["picture"]["a"]) => side.kind === "dots" && !side.points.length
  if (none(picture.a) && none(picture.b)) return "Für das Bild fehlen die Lagen der Schüsse."
  return "Jeder Punkt ist ein Schuss. Der Ringwert steht in den Zahlen."
}

/** warum zwei Scheiben nicht verglichen werden */
export type CardProblem = "missing" | "same" | "families"

export function problemText(problem: CardProblem): string {
  switch (problem) {
    case "missing":
      return "Wähle zwei Scheiben."
    case "same":
      return "Wähle zwei verschiedene Scheiben."
    case "families":
      return "Die beiden Scheiben gehören zu verschiedenen Disziplinen. Wähle zwei aus einer."
  }
}
