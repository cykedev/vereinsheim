// Die Sätze der Kästen auf der Seite eines Ziels: „Woran es hängt“, „Kommst du näher?“, „Beim Üben“ und die
// Zeile je Scheibe unter „Die letzten Scheiben“. Reine Funktionen über `goalDetail`, `closer`, `practiceComparison`
// und `cardReadings` ([[spiegel-diary]] „Die Seite eines Ziels“).

import { countWord, formatValue, percentText, ringsText } from "@vereinsheim/shot-ui/format"

import type { GoalDetail } from "./detail"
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

/** eine Zeile unter „Woran es hängt“ mit Balken: gegen eine Mittellinie (−1 … 1) oder von links (0 … 1) mit Linie */
export interface DetailRow {
  label: string
  text: string
  ok: boolean
  bar:
    | { type: "diverge"; value: number }
    | { type: "fill"; value: number; mark: number | null }
    /** geteilt: der Anteil, der die Messlatte erreicht, links in Gold, der Rest leise */
    | { type: "split"; value: number }
}

export interface DetailView {
  big: { value: string; caption: string } | null
  lines: string[]
  rowsTitle: string | null
  rows: DetailRow[]
  after: string | null
  note: string | null
}

const NO_STANDOUT = "Keine Serie fällt klar heraus."

/** der Satz, solange zu wenige Scheiben zählen */
export const tooFewDetail = (cards: number) =>
  `Ab ${countWord(MIN_CARDS)} Scheiben steht hier, woran es hängt. Bisher ${cards}.`

/** der Kasten „Woran es hängt“ in Sätzen und Zeilen */
export function detailView(
  rule: GoalRule,
  detail: GoalDetail,
  dayText: (day: string) => string
): DetailView {
  const empty: DetailView = {
    big: null,
    lines: [],
    rowsTitle: null,
    rows: [],
    after: null,
    note: null,
  }
  const threshold = ruleThresholdText(rule)
  if (detail.measure === "tooFew") return { ...empty, lines: [tooFewDetail(detail.cards)] }
  if (detail.measure === "card") {
    const view = { ...empty }
    if (detail.fall) {
      view.big = {
        value: `Schuss ${detail.fall.shot}`,
        caption: "ab da meist nicht mehr zu schaffen",
      }
      view.lines = [
        `Danach hätten auch lauter ${rule.scoring === "decimal" ? "10,9" : "Zehnen"} nicht mehr gereicht.`,
      ]
      view.note = `„Schuss ${detail.fall.shot}“ aus ${detail.fall.basis} verfehlten ${cardsWord(detail.fall.basis)} mit Reihenfolge der Schüsse`
    }
    if (detail.tempo) {
      const { soll, positions, standout } = detail.tempo
      const diffs = positions.map((p) => p.value - soll)
      const scale = Math.max(2, ...diffs.map(Math.abs))
      view.rowsTitle = `Jede Serie gegen ${formatValue(soll, 1)}, das Tempo für ${threshold}`
      view.rows = positions.map((p, i) => {
        const diff = diffs[i]
        const gap = formatValue(Math.abs(diff), 1)
        return {
          label: `S${p.series}`,
          text: `${formatValue(p.value, 1)} · ${gap === "0,0" ? "genau im Tempo" : `${gap} ${diff < 0 ? "darunter" : "drüber"}`}`,
          ok: diff >= 0,
          bar: { type: "diverge", value: diff / scale },
        }
      })
      view.after =
        standout !== null
          ? `Serie ${standout} liegt klar unter den übrigen.`
          : diffs.every((d) => d < 0)
            ? `Jede Serie liegt unter dem Tempo. ${NO_STANDOUT}`
            : diffs.every((d) => d >= 0)
              ? "Jede Serie liegt im Tempo oder darüber."
              : NO_STANDOUT
    }
    return view
  }

  if (detail.measure === "series") {
    const view = { ...empty }
    if (detail.shortfall) {
      const v = detail.shortfall.value
      view.big = {
        // ganze Ringe: der Median zweier Mitten liegt auf einer Hälfte, gezeigt als „2 bis 3 Ringe“
        value:
          rule.scoring === "rings" && !Number.isInteger(v)
            ? `${Math.floor(v)} bis ${ringsText(Math.ceil(v), 0)}`
            : ringsText(v, rule.scoring === "decimal" ? 1 : 0),
        caption: `fehlen einer Serie unter ${threshold} meist`,
      }
    } else if (detail.positions.length) {
      view.lines = [`Bisher hat jede Serie ${threshold} erreicht.`]
    }
    if (detail.positions.length) {
      view.rowsTitle = `Wie oft jede Serie ${threshold} schafft`
      view.rows = detail.positions.map((p) => ({
        label: `S${p.series}`,
        text: `${p.counted - p.value} ab ${threshold} · ${p.value} darunter`,
        ok: p.value === 0,
        bar: { type: "split", value: p.counted ? (p.counted - p.value) / p.counted : 0 },
      }))
      view.after =
        detail.standout !== null
          ? `Serie ${detail.standout} bleibt klar öfter darunter als die übrigen.`
          : NO_STANDOUT
    }
    return view
  }

  if (detail.measure === "shot") {
    const view = { ...empty }
    if (detail.longest) {
      view.big = {
        value: String(detail.longest.run),
        caption: `${plural(detail.longest.run, "Schuss", "Schüsse")} am Stück ab ${threshold}, deine längste Folge`,
      }
      const on = dayText(detail.longest.day)
      view.lines.push(`Geschafft am ${on}${on.endsWith(".") ? "" : "."}`)
    } else if (detail.recent.length) {
      view.lines.push("Für die längste Folge fehlt die Reihenfolge der Schüsse.")
    }
    if (detail.misses !== null)
      view.lines.push(
        // der Median zweier Mitten liegt auf einer Hälfte, und einen halben Schuss gibt es nicht
        Number.isInteger(detail.misses)
          ? `Auf einer Scheibe ${plural(detail.misses, "ist", "sind")} meist ${detail.misses} ${plural(detail.misses, "Schuss", "Schüsse")} unter ${threshold}.`
          : `Auf einer Scheibe sind meist ${Math.floor(detail.misses)} bis ${Math.ceil(detail.misses)} Schüsse unter ${threshold}.`
      )
    if (detail.recent.length) {
      const max = Math.max(1, ...detail.recent.map((r) => r.misses))
      view.rowsTitle = `Schüsse unter ${threshold} je Scheibe`
      view.rows = detail.recent.map((r) => ({
        label: dayText(r.day),
        text: String(r.misses),
        ok: r.misses === 0,
        bar: { type: "fill", value: r.misses / max, mark: null },
      }))
    }
    return view
  }

  if (detail.measure === "spread") {
    const view = { ...empty }
    if (detail.median !== null) {
      const gap = detail.median - rule.threshold
      view.big = { value: `${mm(detail.median)} mm`, caption: "streut eine Serie bei dir üblich" }
      view.lines = [
        gap > 0
          ? `Für das Ziel muss die übliche Streuung um ${mm(gap)} mm kleiner werden.`
          : gap < 0
            ? `Die übliche Streuung liegt ${mm(-gap)} mm unter der Messlatte.`
            : "Die übliche Streuung liegt genau auf der Messlatte.",
      ]
    }
    if (detail.positions.length) {
      const top = Math.max(rule.threshold, ...detail.positions.map((p) => p.value)) * 1.15
      view.rowsTitle = `Übliche Streuung jeder Serie, Linie bei ${threshold}`
      view.rows = detail.positions.map((p) => ({
        label: `S${p.series}`,
        text: `${mm(p.value)} mm`,
        ok: p.value <= rule.threshold,
        bar: { type: "fill", value: p.value / top, mark: rule.threshold / top },
      }))
      view.after =
        detail.standout !== null
          ? `Serie ${detail.standout} streut klar mehr als die übrigen.`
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

export interface ReadingView {
  value: string
  parts: { text: string; hit: boolean }[]
  extra: string | null
  chips: { text: string; hit: boolean }[] | null
}

/** die Zeile einer Scheibe unter „Die letzten Scheiben“ */
export function readingView(rule: GoalRule, reading: CardReading): ReadingView {
  if (reading.measure === "card") {
    const parts: ReadingView["parts"] = []
    let extra: string | null = null
    const tempo = (tenths: number) => valueText(tenths / 10, rule.scoring)
    // gezeigt nur, wenn der Rückstand in der Wertung der Anzeige mehr als 0 ist (Zehntel: „0,0“)
    const behind =
      reading.behind && rounded(reading.behind.tenths / 10, rule.scoring) > 0
        ? reading.behind
        : null
    if (reading.margin >= 0) {
      parts.push({
        text:
          reading.margin === 0
            ? "genau erreicht"
            : `erreicht, ${valueText(reading.margin, rule.scoring)} drüber`,
        hit: true,
      })
      if (behind)
        extra = `bei Schuss ${behind.at} am knappsten, ${tempo(behind.tenths)} hinter dem Tempo`
    } else {
      parts.push({ text: `${valueText(-reading.margin, rule.scoring)} darunter`, hit: false })
      if (reading.fallAt !== null)
        parts.push({ text: `ab Schuss ${reading.fallAt} nicht mehr zu schaffen`, hit: false })
      if (!reading.order) extra = "Reihenfolge der Schüsse fehlt, deshalb kein „ab Schuss“"
      else if (behind)
        extra = `bei Schuss ${behind.at} schon ${tempo(behind.tenths)} hinter dem Tempo`
    }
    return { value: valueText(reading.total, rule.scoring), parts, extra, chips: null }
  }
  if (reading.measure === "shot")
    return {
      value: `${reading.count} von ${reading.n}`,
      parts:
        reading.longest === null ? [] : [{ text: `längste Folge ${reading.longest}`, hit: false }],
      extra: null,
      chips: null,
    }
  if (reading.measure === "average") {
    const effect = {
      up: { text: "hebt den Schnitt", hit: true },
      hold: { text: "hält den Schnitt", hit: false },
      down: { text: "senkt den Schnitt", hit: false },
    }
    return {
      value: valueText(reading.total, rule.scoring),
      parts: [
        reading.effect === null ? { text: "erste Scheibe", hit: false } : effect[reading.effect],
      ],
      extra: null,
      chips: null,
    }
  }
  return {
    value: `${reading.hits} von ${reading.counted}`,
    parts: [],
    extra: null,
    chips: reading.values.map((v) => ({
      text: reading.measure === "spread" ? mm(v.value) : valueText(v.value, rule.scoring),
      hit: v.hit,
    })),
  }
}
