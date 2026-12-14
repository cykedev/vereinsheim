// Die Sätze der Kästen auf der Seite eines Ziels: „Woran es hängt“, „Kommst du näher?“, „Beim Üben“ und die
// Zeilen der Tabellen mit Scheiben (die letzten und die verfehlten). Reine Funktionen über `goalDetail`, `closer`, `practiceComparison`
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
  missing: "fehlt",
  missedTitle: "Scheiben unter dem Ziel",
} as const

const valueText = (value: number, scoring: GoalScoring) =>
  formatValue(value, scoring === "decimal" ? 1 : 0)
const mm = (value: number) => formatValue(value, 2)
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)
const cardsWord = (n: number) => plural(n, "Scheibe", "Scheiben")

/**
 * je Serie, wie oft sie danebenlag, in einer Zeile: „Serien unter 87 in 23 Scheiben: S1 14 · S2 13 · S3 19 · S4 15.“
 * Gezählt wird, was danebenging, denn der Kasten fragt, woran es hängt.
 */
export interface DetailCounts {
  subject: string
  /** `of` nur, wenn die Serien verschieden oft zählen */
  items: { label: string; misses: number; of: number | null }[]
}

export interface DetailView {
  big: { value: string; caption: string } | null
  lines: string[]
  counts: DetailCounts | null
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

const allEqual = (positions: readonly SeriesPosition[]) =>
  positions.every((p) => p.counted === positions[0].counted)

const missShare = (p: SeriesPosition) => (p.counted ? (p.counted - p.hits) / p.counted : 0)

/** die Serie, die als einzige am häufigsten danebenliegt; null bei Gleichstand oder wenn nichts danebenging */
export function leaderOf(positions: readonly SeriesPosition[]): number | null {
  const max = Math.max(0, ...positions.map(missShare))
  if (max === 0) return null
  const top = positions.filter((p) => missShare(p) === max)
  return top.length === 1 ? top[0].series : null
}

/** „Serien unter 87 in 23 Scheiben“; zählen die Serien verschieden oft, je Serie „3 von 6“ */
function countsOf(
  positions: readonly SeriesPosition[],
  what: string,
  cards: number
): DetailCounts | null {
  if (!positions.length) return null
  const equal = allEqual(positions)
  return {
    subject: equal ? `${what} in ${cards} ${cardsWord(cards)}` : what,
    items: positions.map((p) => ({
      label: `S${p.series}`,
      misses: p.counted - p.hits,
      of: equal ? null : p.counted,
    })),
  }
}

/**
 * ob eine Serie heraussticht: klar (W5), sonst die, die am häufigsten danebenliegt, mit dem Grund, warum das noch kein
 * Urteil ist; ohne eine solche „Noch fällt keine Serie klar heraus.“
 */
function standoutText(
  positions: readonly SeriesPosition[],
  standout: number | null,
  where: string,
  verb: "bleibt" | "liegt" | "shots",
  cards: number
): string {
  if (standout !== null)
    return verb === "shots"
      ? `In Serie ${standout} liegen klar öfter Schüsse ${where} als in den übrigen.`
      : `Serie ${standout} ${verb} klar öfter ${where} als die übrigen.`
  const lead = leaderOf(positions)
  if (lead === null) return NO_STANDOUT
  const most =
    verb === "shots"
      ? `Am häufigsten liegen Schüsse in Serie ${lead} ${where}.`
      : `Am häufigsten ${verb} Serie ${lead} ${where}.`
  return `${most} Bei ${cards} ${cardsWord(cards)} kann das noch Zufall sein.`
}

/** so viele Scheiben zählen in den Serien: bei gleich oft gezählten Positionen die Zahl je Position */
const seriesCards = (positions: readonly SeriesPosition[]) =>
  Math.max(0, ...positions.map((p) => p.counted))

/** der Kasten „Woran es hängt“ in Sätzen; die verfehlten Scheiben einer Scheibe stehen in `missedTable` */
export function detailView(
  rule: GoalRule,
  detail: GoalDetail,
  dayText: (day: string) => string
): DetailView {
  const empty: DetailView = { big: null, lines: [], counts: null, after: null }
  const threshold = ruleThresholdText(rule)
  if (detail.measure === "tooFew") return { ...empty, lines: [tooFewDetail(detail.cards)] }

  if (detail.measure === "card") {
    const view = { ...empty }
    if (!detail.shortfall)
      return { ...view, lines: [`Bisher hat jede Scheibe ${threshold} erreicht.`] }
    view.big = {
      value: ringsBig(detail.shortfall.value, rule.scoring),
      caption: `fehlen meist, wenn eine Scheibe unter ${threshold} bleibt`,
    }
    const soll = detail.soll === null ? null : short(detail.soll)
    view.lines = [
      `${detail.missed} von ${detail.counted} Scheiben unter ${threshold}.` +
        (soll === null ? "" : ` Für ${threshold} braucht jede Serie ${soll}.`),
    ]
    if (soll !== null && detail.positions.length)
      view.after = standoutText(
        detail.positions,
        detail.standout,
        `unter ${soll}`,
        "bleibt",
        detail.missed
      )
    return view
  }

  if (detail.measure === "series") {
    const view = { ...empty }
    if (detail.shortfall)
      view.big = {
        value: ringsBig(detail.shortfall.value, rule.scoring),
        caption: `fehlen meist, wenn eine Serie unter ${threshold} bleibt`,
      }
    else if (detail.positions.length) view.lines = [`Bisher hat jede Serie ${threshold} erreicht.`]
    const cards = seriesCards(detail.positions)
    if (detail.shortfall) {
      view.counts = countsOf(detail.positions, `Serien unter ${threshold}`, cards)
      view.after = standoutText(
        detail.positions,
        detail.standout,
        `unter ${threshold}`,
        "bleibt",
        cards
      )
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
          caption: `liegen auf einer Scheibe meist unter ${threshold}`,
        }
    }
    if (detail.longest) {
      const on = dayText(detail.longest.day)
      view.lines.push(
        `Am längsten ohne Schuss unter ${threshold}: ${detail.longest.run} ${plural(detail.longest.run, "Schuss", "Schüsse")} in Folge am ${on}${on.endsWith(".") ? "" : "."}`
      )
    }
    if (!detail.positions.length)
      view.lines.push("Für die Serien und die längste Folge fehlt die Reihenfolge der Schüsse.")
    else if (detail.positions.some((p) => p.hits < p.counted)) {
      view.counts = countsOf(detail.positions, `Schüsse unter ${threshold}`, detail.cards)
      view.after = standoutText(
        detail.positions,
        detail.standout,
        `unter ${threshold}`,
        "shots",
        detail.cards
      )
    }
    return view
  }

  if (detail.measure === "spread") {
    const view = { ...empty }
    if (detail.median !== null) {
      const gap = detail.median - rule.threshold
      view.big = { value: `${mm(detail.median)} mm`, caption: "streut eine Serie bei dir meist" }
      view.lines = [
        gap > 0
          ? `Für das Ziel muss sie um ${mm(gap)} mm kleiner werden.`
          : gap < 0
            ? `Das liegt ${mm(-gap)} mm unter der Messlatte.`
            : "Das liegt genau auf der Messlatte.",
      ]
    }
    const limit = `${short(rule.threshold)} mm`
    const cards = seriesCards(detail.positions)
    if (detail.positions.some((p) => p.hits < p.counted)) {
      view.counts = countsOf(detail.positions, `Serien über ${limit}`, cards)
      view.after = standoutText(detail.positions, detail.standout, `über ${limit}`, "liegt", cards)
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
/**
 * bei „Jeder Schuss“ die Länge aller Serien, wenn sie in allen Scheiben gleich ist: Dann steht in einer Pille nur, wie
 * viele Schüsse sie schafft, und die Erklärung sagt „von 10“; sonst null
 */
export function uniformSeriesShots(readings: readonly CardReading[]): number | null {
  const lengths = new Set(
    readings.flatMap((r) =>
      r.measure === "shot" && r.series && r.series.length > 1 ? r.series.map((s) => s.shots) : []
    )
  )
  return lengths.size === 1 ? [...lengths][0] : null
}

/**
 * eine Scheibe unter „Die letzten Scheiben“ als Pillen; `seriesShots` aus `uniformSeriesShots` kürzt die Pillen bei
 * „Jeder Schuss“ auf die Zahl der geschafften Schüsse
 */
export function readingView(
  rule: GoalRule,
  reading: CardReading,
  seriesShots: number | null = null
): ReadingView {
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
          ? reading.series.map((s) => ({
              text: seriesShots === s.shots ? String(s.hits) : `${s.hits}/${s.shots}`,
              hit: s.hits === s.shots,
            }))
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

/**
 * eine Zeile der Tabellen mit Scheiben: Tag, Ergebnis, was fehlt oder was sie mit dem Schnitt gemacht hat, je Serie
 * eine Pille in ihrer Spalte
 */
export interface CardRow {
  id: string
  day: string
  total: ReadingPill
  extra: string | null
  chips: { text: string; hit: boolean }[] | null
  practiced: boolean
}

/** die Zeile einer Scheibe unter „Die letzten Scheiben“ */
export function readingRow(
  rule: GoalRule,
  reading: CardReading,
  seriesShots: number | null = null
): CardRow {
  const view = readingView(rule, reading, seriesShots)
  return {
    id: reading.cardId,
    day: reading.day,
    total: view.total,
    extra: view.note,
    chips: view.chips,
    practiced: reading.practiced,
  }
}

/** die Zeilen unter „Die letzten Scheiben“, neueste zuerst wie die Lesungen */
export function readingRows(rule: GoalRule, readings: readonly CardReading[]): CardRow[] {
  const seriesShots = uniformSeriesShots(readings)
  return readings.map((r) => readingRow(rule, r, seriesShots))
}

/**
 * die verfehlten Scheiben eines Ziels „Scheibe“ unter „Woran es hängt“, neueste zuerst, mit dem, was fehlt, und den
 * Serien gegen das Soll; darunter je Serie, wie oft sie unter dem Soll blieb. Null bei anderen Arten oder ohne
 * verfehlte Scheibe.
 */
export function missedTable(
  rule: GoalRule,
  detail: GoalDetail,
  readings: readonly CardReading[]
): { rows: CardRow[]; footer: { label: string; cells: string[] } | null } | null {
  if (detail.measure !== "card" || !detail.missed) return null
  const rows = readings.flatMap((r) =>
    r.measure === "card" && r.margin < 0
      ? [{ ...readingRow(rule, r), extra: `−${valueText(-r.margin, rule.scoring)}` }]
      : []
  )
  const equal = allEqual(detail.positions)
  const footer =
    detail.positions.length && detail.soll !== null
      ? {
          label: `unter ${short(detail.soll)}`,
          cells: detail.positions.map((p) =>
            equal ? String(p.counted - p.hits) : `${p.counted - p.hits}/${p.counted}`
          ),
        }
      : null
  return { rows, footer }
}

/** die Erklärung unter „Die letzten Scheiben“: wogegen die Pillen stehen */
export function readingLegend(rule: GoalRule, readings: readonly CardReading[]): string {
  const threshold = ruleThresholdText(rule)
  const gold = "Gold mit ✓ heißt geschafft."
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
  if (rule.measure === "shot") {
    const of = uniformSeriesShots(readings)
    return `Schüsse ab ${threshold} von allen, dann je Serie${of === null ? "" : ` von ${of}`}. ${gold}`
  }
  return `Ergebnis, dann die Streuung jeder Serie in mm, Messlatte ${short(rule.threshold)} mm. ${gold}`
}
