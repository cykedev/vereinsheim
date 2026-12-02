// Die Sätze der Kästen auf der Seite eines Ziels: „Woran es hängt“, „Kommst du näher?“, „Beim Üben“ und die
// Zeile je Scheibe unter „Die letzten Scheiben“. Reine Funktionen über `goalDetail`, `closer`, `practiceComparison`
// und `cardReadings` ([[spiegel-diary]] „Die Seite eines Ziels“).

import { countWord, formatValue, percentText, ringsText } from "@vereinsheim/shot-ui/format"

import type { GoalDetail, SeriesPosition } from "./detail"
import {
  LAST_EVENINGS,
  MIN_CARDS,
  MIN_EVENINGS,
  showsMean,
  type Closer,
  type PracticeComparison,
  type Side,
} from "./judgement"
import { rounded, type GoalRule, type GoalScoring } from "./measure"
import type { CardReading } from "./reading"
import { ruleThresholdText } from "./stand-text"
import { PRACTICE_TEXTS } from "./texts"

export const DETAIL_TEXTS = {
  title: "Woran es hängt",
  cardsTitle: "Die letzten Scheiben",
  allCards: (n: number) => `Alle ${n} Scheiben`,
  closerTitle: "Kommst du näher?",
  practiced: "geübt",
} as const

const valueText = (value: number, scoring: GoalScoring) =>
  formatValue(value, scoring === "decimal" ? 1 : 0)
const mm = (value: number) => formatValue(value, 2)
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)
const cardsWord = (n: number) => plural(n, "Scheibe", "Scheiben")

/**
 * eine Zeile unter „Woran es hängt“: je Serie, wie oft sie die Messlatte geschafft hat („9× ≥ 87“) und wie oft nicht
 * („14× < 87“); der Balken teilt sich im selben Verhältnis, `spoken` ist der Satz für Screenreader
 */
export interface DetailRow {
  label: string
  hits: number
  misses: number
  yes: string
  no: string
  spoken: string
}

export interface DetailView {
  big: { value: string; caption: string } | null
  lines: string[]
  rowsTitle: string | null
  rows: DetailRow[]
  after: string | null
}

export const NO_STANDOUT = "Noch fällt keine Serie klar heraus."

/** der Satz, solange zu wenige Scheiben zählen */
export const tooFewDetail = (cards: number) =>
  `Ab ${countWord(MIN_CARDS)} Scheiben steht hier, woran es hängt. Bisher ${cards}.`

/** eine Zahl ohne Nachkommastellen, wenn sie ganz ist, sonst mit einer */
const short = (value: number) => (Number.isInteger(value) ? String(value) : formatValue(value, 1))

/** „5 Ringe“, bei ganzen Ringen auf einer Hälfte (Median zweier Mitten) „2 bis 3 Ringe“ */
const ringsBig = (value: number, scoring: GoalScoring) =>
  scoring === "rings" && !Number.isInteger(value)
    ? `${Math.floor(value)} bis ${ringsText(Math.ceil(value), 0)}`
    : ringsText(value, scoring === "decimal" ? 1 : 0)

function rowsOf(
  positions: readonly SeriesPosition[],
  yes: string,
  no: string,
  unit: [string, string],
  spokenYes: string,
  spokenNo: string
): DetailRow[] {
  return positions.map((p) => ({
    label: `S${p.series}`,
    hits: p.hits,
    misses: p.counted - p.hits,
    yes: `${p.hits}× ${yes}`,
    no: `${p.counted - p.hits}× ${no}`,
    spoken: `Serie ${p.series}: ${p.hits} ${plural(p.hits, ...unit)} ${spokenYes}, ${p.counted - p.hits} ${spokenNo}`,
  }))
}

/** der Kasten „Woran es hängt“ in Sätzen und Zeilen */
export function detailView(
  rule: GoalRule,
  detail: GoalDetail,
  dayText: (day: string) => string
): DetailView {
  const empty: DetailView = { big: null, lines: [], rowsTitle: null, rows: [], after: null }
  const threshold = ruleThresholdText(rule)
  if (detail.measure === "tooFew") return { ...empty, lines: [tooFewDetail(detail.cards)] }

  if (detail.measure === "card") {
    const view = { ...empty }
    if (detail.shortfall) {
      view.big = {
        value: ringsBig(detail.shortfall.value, rule.scoring),
        caption: `fehlen einer Scheibe unter ${threshold} meist`,
      }
      view.lines = [`${detail.missed} von ${detail.counted} Scheiben unter ${threshold}.`]
    } else view.lines = [`Bisher hat jede Scheibe ${threshold} erreicht.`]
    if (detail.soll !== null && detail.missed > 0) {
      const soll = short(detail.soll)
      if (detail.positions.length) {
        view.rowsTitle = `Für ${threshold} braucht jede Serie ${soll}. In den ${detail.missed} ${cardsWord(detail.missed)} darunter:`
        view.rows = rowsOf(
          detail.positions,
          `≥ ${soll}`,
          `< ${soll}`,
          ["Serie", "Serien"],
          `ab ${soll}`,
          "darunter"
        )
        view.after =
          detail.standout !== null
            ? `Serie ${detail.standout} bleibt klar öfter unter ${soll} als die übrigen.`
            : NO_STANDOUT
      } else
        view.after = `Ab ${countWord(MIN_CARDS)} Scheiben unter ${threshold} steht hier, welche Serie fehlt. Bisher ${detail.missed}.`
    }
    return view
  }

  if (detail.measure === "series") {
    const view = { ...empty }
    if (detail.shortfall)
      view.big = {
        value: ringsBig(detail.shortfall.value, rule.scoring),
        caption: `fehlen einer Serie unter ${threshold} meist`,
      }
    else if (detail.positions.length) view.lines = [`Bisher hat jede Serie ${threshold} erreicht.`]
    if (detail.positions.length) {
      view.rowsTitle = `Wie oft jede Serie ${threshold} schafft`
      view.rows = rowsOf(
        detail.positions,
        `≥ ${threshold}`,
        `< ${threshold}`,
        ["Mal", "Mal"],
        `ab ${threshold}`,
        "darunter"
      )
      view.after =
        detail.standout !== null
          ? `Serie ${detail.standout} bleibt klar öfter unter ${threshold} als die übrigen.`
          : NO_STANDOUT
    }
    return view
  }

  if (detail.measure === "shot") {
    const view = { ...empty }
    if (detail.misses !== null) {
      const m = detail.misses
      if (m === 0) view.lines.push(`Auf einer Scheibe liegt meist kein Schuss unter ${threshold}.`)
      else
        view.big = {
          // der Median zweier Mitten liegt auf einer Hälfte, und einen halben Schuss gibt es nicht
          value: Number.isInteger(m)
            ? `${m} ${plural(m, "Schuss", "Schüsse")}`
            : `${Math.floor(m)} bis ${Math.ceil(m)} Schüsse`,
          caption: `unter ${threshold} auf einer Scheibe meist`,
        }
    }
    if (detail.longest) {
      const on = dayText(detail.longest.day)
      view.lines.push(
        `Längste Folge ab ${threshold}: ${detail.longest.run} ${plural(detail.longest.run, "Schuss", "Schüsse")} am ${on}${on.endsWith(".") ? "" : "."}`
      )
    }
    if (detail.positions.length) {
      view.rowsTitle = `Wie oft ein Schuss ${threshold} schafft, je Serie`
      view.rows = rowsOf(
        detail.positions,
        `≥ ${threshold}`,
        `< ${threshold}`,
        ["Schuss", "Schüsse"],
        `ab ${threshold}`,
        "darunter"
      )
      view.after =
        detail.standout !== null
          ? `In Serie ${detail.standout} liegen klar öfter Schüsse unter ${threshold} als in den übrigen.`
          : NO_STANDOUT
    } else
      view.lines.push("Für die Serien und die längste Folge fehlt die Reihenfolge der Schüsse.")
    return view
  }

  if (detail.measure === "spread") {
    const view = { ...empty }
    if (detail.median !== null) {
      const gap = detail.median - rule.threshold
      view.big = { value: `${mm(detail.median)} mm`, caption: "streut eine Serie bei dir üblich" }
      view.lines = [
        gap > 0
          ? `Für das Ziel muss sie um ${mm(gap)} mm kleiner werden.`
          : gap < 0
            ? `Das liegt ${mm(-gap)} mm unter der Messlatte.`
            : "Das liegt genau auf der Messlatte.",
      ]
    }
    if (detail.positions.length) {
      const limit = `${short(rule.threshold)} mm`
      view.rowsTitle = `Wie oft jede Serie ${limit} schafft`
      view.rows = rowsOf(
        detail.positions,
        `≤ ${limit}`,
        `> ${limit}`,
        ["Mal", "Mal"],
        `bis ${limit}`,
        "darüber"
      )
      view.after =
        detail.standout !== null
          ? `Serie ${detail.standout} bleibt klar öfter über ${limit} als die übrigen.`
          : NO_STANDOUT
    }
    return view
  }

  // Schnitt
  const view = { ...empty }
  if (detail.needed && rule.to) {
    const value = formatValue(detail.needed.value, 1)
    const coming = `Bis ${dayText(rule.to)} kommen bei deinem Tempo etwa ${detail.needed.remaining} ${cardsWord(detail.needed.remaining)} dazu.`
    if (detail.needed.reachable) {
      view.big = { value, caption: "brauchen die übrigen Scheiben im Schnitt" }
      view.lines = [
        coming,
        `Erreichen sie im Schnitt ${value}, steht der Schnitt bei ${threshold}.`,
      ]
    } else {
      view.big = { value, caption: "bräuchten die übrigen Scheiben im Schnitt" }
      view.lines = [
        coming,
        `So viel bringt keine Scheibe. Bei deinem Tempo erreicht der Schnitt ${threshold} nicht mehr.`,
      ]
    }
  } else if (detail.ended) {
    view.lines = ["Der Zeitraum ist vorbei. Neue Scheiben ändern diesen Schnitt nicht mehr."]
  } else if (detail.mean !== null) {
    // gerundet wie der Vergleich je Scheibe („hebt“, „hält“, „senkt“ unter „Die letzten Scheiben“)
    view.lines = [
      `Jede Scheibe über ${valueText(rounded(detail.mean, rule.scoring), rule.scoring)} hebt den Schnitt.`,
    ]
  }
  return view
}

const shareOf = (side: Side) => percentText(side.counted ? side.hits / side.counted : 0)

const meanOf = (rule: GoalRule, side: Side) =>
  side.mean === null
    ? "–"
    : rule.measure === "spread"
      ? `${mm(side.mean)} mm`
      : rule.measure === "shot"
        ? percentText(side.mean / 100)
        : valueText(side.mean, rule.scoring)

const unitPlural = (rule: GoalRule) =>
  rule.measure === "shot" ? "Schüsse" : rule.measure === "card" ? "Scheiben" : "Serien"

/** „Kommst du näher?“: die Zahlen beider Seiten und das Urteil */
export function closerView(
  rule: GoalRule,
  value: Closer
): { numbers: string | null; verdict: string } {
  if (value.state === "tooFew")
    return {
      numbers: null,
      verdict: `Ab ${countWord(MIN_EVENINGS)} Abenden steht hier, ob du näher kommst. Bisher ${value.evenings} ${plural(value.evenings, "Abend", "Abende")}.`,
    }
  const last = countWord(LAST_EVENINGS)
  const numbers = showsMean(rule, value.last, value.before, "closer")
    ? `Die letzten ${last} Abende im Schnitt ${meanOf(rule, value.last)}, davor ${meanOf(rule, value.before)}.`
    : `Die letzten ${last} Abende ${shareOf(value.last)} der ${unitPlural(rule)}, davor ${shareOf(value.before)}.`
  const verdict =
    value.state === "closer"
      ? "Du kommst näher."
      : value.state === "further"
        ? "Du entfernst dich."
        : "Kein klarer Unterschied."
  return { numbers, verdict }
}

export interface PracticeTile {
  label: string
  value: string
  sub: string
}

/** „Beim Üben“: zwei Kacheln, das Urteil mit Grund und welche geübten Scheiben nicht zählen */
export function practiceView(
  rule: GoalRule,
  practice: PracticeComparison
): {
  tiles: PracticeTile[] | null
  verdict: string | null
  reason: string | null
  notCounting: string | null
} {
  const { excluded, warmup, other } = practice.notCounting
  const total = excluded + warmup + other
  const parts = [
    excluded ? `${excluded} als „zählt nicht“ markiert` : null,
    warmup ? `${warmup} Einschießen` : null,
    other ? `${other} ${plural(other, "passt", "passen")} nicht zur Messung` : null,
  ].filter((part): part is string => part !== null)
  const notCounting = total
    ? `${total} geübte ${cardsWord(total)} ${plural(total, "zählt", "zählen")} nicht: ${parts.join(", ")}.`
    : null
  if (practice.state === "none")
    return {
      tiles: null,
      verdict: null,
      reason: total ? PRACTICE_TEXTS.noneCounting : PRACTICE_TEXTS.noneYet,
      notCounting,
    }
  const mean = showsMean(rule, practice.practiced, practice.other, "practice")
  const tile = (label: string, side: Side): PracticeTile =>
    !side.cards
      ? { label, value: "–", sub: "noch keine Scheibe ohne Üben" }
      : mean
        ? {
            label,
            value: meanOf(rule, side),
            sub: `im Schnitt · ${side.cards} ${cardsWord(side.cards)}`,
          }
        : {
            label,
            value: `${side.hits} von ${side.counted}`,
            sub: `${unitPlural(rule)} ${rule.measure === "spread" ? "bis" : "ab"} ${ruleThresholdText(rule)} · ${shareOf(side)}`,
          }
  const tiles = [tile("beim Üben", practice.practiced), tile("sonst", practice.other)]
  if (practice.state === "tooFew") {
    const few = practice.practiced.cards < MIN_CARDS
    return {
      tiles,
      verdict: "Noch kein Urteil.",
      reason: few
        ? `Ab ${countWord(MIN_CARDS)} geübten Scheiben sagt die Seite, ob es einen Unterschied gibt. Bisher ${practice.practiced.cards}.`
        : `Ab ${countWord(MIN_CARDS)} Scheiben ohne Üben sagt die Seite, ob es einen Unterschied gibt. Bisher ${practice.other.cards}.`,
      notCounting,
    }
  }
  const verdict =
    practice.state === "better"
      ? "Beim Üben klar besser."
      : practice.state === "worse"
        ? "Beim Üben klar schlechter."
        : "Kein klarer Unterschied."
  return { tiles, verdict, reason: null, notCounting }
}

/** ein Wert als Pille: Gold, wenn er die Messlatte schafft; `hit` null zeigt ihn ohne Pille */
export interface ReadingPill {
  text: string
  hit: boolean | null
}

export interface ReadingView {
  /** das Ergebnis der Scheibe (bei „jeder Schuss“: Schüsse ab der Messlatte von allen) */
  total: ReadingPill
  /** je Serie ein Wert gegen die Messlatte; null ohne Serien */
  chips: { text: string; hit: boolean }[] | null
  /** was die Scheibe mit dem Schnitt gemacht hat */
  note: string | null
}

const EFFECT = { up: "hebt den Schnitt", hold: "hält den Schnitt", down: "senkt den Schnitt" }

/** die Zeile einer Scheibe unter „Die letzten Scheiben“ */
export function readingView(rule: GoalRule, reading: CardReading): ReadingView {
  const value = (v: number) => valueText(v, rule.scoring)
  if (reading.measure === "card")
    return {
      total: { text: value(reading.total), hit: reading.margin >= 0 },
      chips: reading.series?.map((s) => ({ text: value(s.value), hit: s.hit })) ?? null,
      note: null,
    }
  if (reading.measure === "average")
    return {
      total: { text: value(reading.total), hit: reading.total >= rule.threshold },
      chips: null,
      note: reading.effect === null ? "erste Scheibe" : EFFECT[reading.effect],
    }
  if (reading.measure === "shot")
    return {
      total: { text: `${reading.count} von ${reading.n}`, hit: null },
      // eine einzige Serie wiederholte nur das Ergebnis
      chips:
        reading.series && reading.series.length > 1
          ? reading.series.map((s) => ({ text: `${s.hits}/${s.shots}`, hit: s.hits === s.shots }))
          : null,
      note: null,
    }
  // eine Streuung, die auf eine Stelle gerundet wie die Messlatte aussieht, mit zwei Stellen
  const spread = (v: number) =>
    formatValue(v, 1) === formatValue(rule.threshold, 1) ? mm(v) : formatValue(v, 1)
  return {
    total: { text: reading.total === null ? "–" : value(reading.total), hit: null },
    chips: reading.values.map((v) => ({
      text: reading.measure === "spread" ? spread(v.value) : value(v.value),
      hit: v.hit,
    })),
    note: null,
  }
}

/** die Erklärung unter „Die letzten Scheiben“: wogegen die Pillen stehen */
export function readingLegend(rule: GoalRule, readings: readonly CardReading[]): string {
  const threshold = ruleThresholdText(rule)
  const gold = "Gold heißt geschafft."
  if (rule.measure === "card") {
    const soll = readings.find(
      (r): r is Extract<CardReading, { measure: "card" }> =>
        r.measure === "card" && r.series !== null
    )?.soll
    return soll == null
      ? `Ergebnis gegen ${threshold}. ${gold}`
      : `Ergebnis gegen ${threshold}, dann jede Serie gegen ${short(soll)}. ${gold}`
  }
  if (rule.measure === "average") return `Ergebnis gegen ${threshold}. ${gold}`
  if (rule.measure === "series") return `Ergebnis, dann jede Serie gegen ${threshold}. ${gold}`
  if (rule.measure === "shot") return `Schüsse ab ${threshold} von allen, dann je Serie. ${gold}`
  return `Ergebnis, dann die Streuung jeder Serie in mm, Messlatte ${short(rule.threshold)} mm. ${gold}`
}
