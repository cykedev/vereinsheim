// Die Sätze zum Stand eines gemessenen Ziels: Zeile in der Liste, große Zahl, Kacheln, Grundlage, Zeile auf Start.
// Reine Funktionen über `measureGoal` (Textbuch Spiegel, „Tagebuch (2b)“).

import { formatValue, percentText } from "@vereinsheim/shot-ui/format"

import type { GoalRule, GoalScoring, GoalStand } from "./measure"
import { unitOf, type GoalUnit } from "./unit"

/** eine Ringzahl in der Wertung des Ziels („355“, „365,5“) */
export const thresholdText = (threshold: number, scoring: GoalScoring) =>
  formatValue(threshold, scoring === "decimal" ? 1 : 0)

/** die Messlatte eines Ziels in ihrer Einheit: Ringe, je Schuss oder mm („355“, „9,5“, „10,0 mm“) */
export const ruleThresholdText = (rule: Pick<GoalRule, "measure" | "threshold" | "scoring">) =>
  rule.measure === "spread"
    ? `${formatValue(rule.threshold, 1)} mm`
    : thresholdText(rule.threshold, rule.scoring)

const valueText = (value: number, scoring: GoalScoring) =>
  formatValue(value, scoring === "decimal" ? 1 : 0)

const meanText = (value: number) => formatValue(value, 1)

const mmText = (value: number) => `${formatValue(value, 2)} mm`

const unitWord = (unit: GoalUnit, n: number) =>
  unit === "shot"
    ? n === 1
      ? "Schuss"
      : "Schüssen"
    : unit === "series"
      ? n === 1
        ? "Serie"
        : "Serien"
      : n === 1
        ? "Scheibe"
        : "Scheiben"

/** „ab 355“, „bis 10,0 mm“: die Streuung soll klein sein, alles andere groß */
const reach = (rule: GoalRule) =>
  `${rule.measure === "spread" ? "bis" : "ab"} ${ruleThresholdText(rule)}`

const meanOf = (stand: GoalStand) =>
  stand.points.length ? stand.points.reduce((s, p) => s + p.value, 0) / stand.points.length : null

/** „noch keine Serie zählt“, „noch kein Schuss zählt“ */
const nothingYet = (unit: GoalUnit) =>
  unit === "shot" ? "noch kein Schuss zählt" : `noch keine ${unitWord(unit, 1)} zählt`

/** gezählt wird nichts: im Zeitraum keine Scheibe, oder es gibt welche und keine zählt */
export function nothingCounted(rule: GoalRule, stand: GoalStand): string {
  if (!stand.cards) return "Noch keine Scheibe in diesem Zeitraum."
  const unit = unitOf(rule.measure)
  if (unit === "shot") return "Noch zählt kein Schuss in diesem Zeitraum."
  return unit === "series"
    ? "Noch zählt keine Serie in diesem Zeitraum."
    : "Noch zählt keine Scheibe in diesem Zeitraum."
}

const REASONS = [
  ["noValue", "ohne Ergebnis"],
  ["otherShots", "mit anderer Schusszahl"],
  ["noSeries", "ohne Serien"],
  ["noPosition", "ohne Lage"],
  ["noShots", "ohne Schusswerte"],
] as const

/** in der Vorschau zuerst, was man am Formular ändern kann: die Schusszahl */
const PREVIEW_REASONS = [REASONS[1], REASONS[0], ...REASONS.slice(2)] as const

/** warum Scheiben nicht zählen, als Aufzählung („5 mit anderer Schusszahl, 1 ohne Ergebnis“); leer, wenn alle zählen */
function reasons(stand: GoalStand): string[] {
  return PREVIEW_REASONS.filter(([key]) => stand.left[key] > 0).map(
    ([key, why]) => `${stand.left[key]} ${why}`
  )
}

/** der Abstand eines Schnitts zur Messlatte, auf eine Stelle: „es fehlen 3,8 bis 350“, „1,2 über 350“, „genau 350“ */
export function averageGap(rule: GoalRule, mean: number): string {
  const threshold = ruleThresholdText(rule)
  // kaufmännisch auf den Betrag, wie `formatValue`: −0,75 ist „0,8“, nicht „0,7“
  const diff = mean - rule.threshold
  const gap = Math.round(Number(Math.abs(diff).toPrecision(12)) * 10) / 10
  if (gap === 0) return `genau ${threshold}`
  return diff < 0
    ? `es fehlen ${meanText(gap)} bis ${threshold}`
    : `${meanText(gap)} über ${threshold}`
}

/** die Zeile in der Liste und im Formular: „6 von 14 Scheiben ab 355“, „Schnitt 352,9 über 41 Scheiben“ */
export function standLine(rule: GoalRule, stand: GoalStand): string {
  if (rule.measure === "average")
    return stand.mean === null
      ? nothingCounted(rule, stand)
      : `Schnitt ${meanText(stand.mean)} über ${stand.counted} ${unitWord("card", stand.counted)}`
  if (!stand.counted) return nothingCounted(rule, stand)
  return `${stand.hits} von ${stand.counted} ${unitWord(unitOf(rule.measure), stand.counted)} ${reach(rule)}`
}

/** die große Zahl und der Satz daneben auf der Seite eines Ziels; null, solange nichts zählt */
export function bigNumber(
  rule: GoalRule,
  stand: GoalStand
): { value: string; caption: string } | null {
  if (!stand.counted) return null
  if (rule.measure === "average")
    return {
      value: meanText(stand.mean as number),
      caption: `Schnitt über ${stand.counted} ${unitWord("card", stand.counted)} · Ziel ${ruleThresholdText(rule)}`,
    }
  const rings = rule.measure === "card" || rule.measure === "series" ? " Ringen" : ""
  return {
    value: String(stand.hits),
    caption: `von ${stand.counted} ${unitWord(unitOf(rule.measure), stand.counted)} ${reach(rule)}${rings}`,
  }
}

/** die drei Kacheln: die letzten zehn, das Beste mit Tag, der Schnitt; null, solange nichts zählt */
export function standTiles(
  rule: GoalRule,
  stand: GoalStand,
  dayText: (day: string) => string
): { recent: string | null; best: { value: string; day: string }; mean: string } | null {
  if (!stand.counted || !stand.best) return null
  const shown = (value: number) =>
    rule.measure === "shot"
      ? percentText(value / 100)
      : rule.measure === "spread"
        ? mmText(value)
        : valueText(value, rule.scoring)
  const mean =
    rule.measure === "shot"
      ? percentText((stand.mean as number) / 100)
      : rule.measure === "spread"
        ? mmText(meanOf(stand) as number)
        : meanText(meanOf(stand) as number)
  return {
    // umfasst „zuletzt“ alles Gezählte, sagte die Kachel dasselbe wie die große Zahl
    recent:
      stand.recent.counted < stand.counted
        ? `${stand.recent.hits} von ${stand.recent.counted}`
        : null,
    best: { value: shown(stand.best.value), day: dayText(stand.best.day) },
    mean,
  }
}

/**
 * wie der Verlauf eines Ziels seine Werte zeigt: die Linie der Messlatte (bei „jeder Schuss“ keine, der Anteil einer
 * Scheibe trifft nichts), die Überschrift der Spalte und der Wert in der Tabelle
 */
export function chartScale(rule: GoalRule): {
  threshold: number | null
  thresholdLabel: string | null
  column: string
  value: (value: number) => string
} {
  if (rule.measure === "shot")
    return {
      threshold: null,
      thresholdLabel: null,
      column: "Anteil",
      value: (value) => percentText(value / 100),
    }
  if (rule.measure === "spread")
    return {
      threshold: rule.threshold,
      thresholdLabel: ruleThresholdText(rule),
      column: "Streuung",
      value: mmText,
    }
  return {
    threshold: rule.threshold,
    thresholdLabel: thresholdText(rule.threshold, rule.scoring),
    column: "Ringe",
    value: (value) => valueText(value, rule.scoring),
  }
}

/** die Grundlage, nur wenn Scheiben im Zeitraum nicht zählen („über 14 Scheiben · 2 ohne Ergebnis zählen nicht“) */
export function basisLine(stand: GoalStand): string | null {
  const missing = REASONS.filter(([key]) => stand.left[key] > 0)
  if (!missing.length) return null
  return [
    `über ${stand.cards} ${unitWord("card", stand.cards)}`,
    ...missing.map(([key, why]) => {
      const n = stand.left[key]
      return `${n} ${why} ${n === 1 ? "zählt" : "zählen"} nicht`
    }),
  ].join(" · ")
}

/**
 * der Zustand der Zeile auf Start: „6 von 14 Scheiben“, beim Schnitt „bisher 352,9“; zählt nichts, „noch keine Scheibe
 * zählt“ (bei Serie und Streuung „noch keine Serie zählt“, je Schuss „noch kein Schuss zählt“) statt „0 von 0“
 */
export function startState(rule: GoalRule, stand: GoalStand): string {
  if (!stand.counted || (rule.measure === "average" && stand.mean === null))
    return nothingYet(unitOf(rule.measure))
  if (rule.measure === "average") return `bisher ${meanText(stand.mean!)}`
  return `${stand.hits} von ${stand.counted} ${unitWord(unitOf(rule.measure), stand.counted)}`
}

/** vorn in der Zeile auf Start: „Ziel ab 350“, „Ziel Schnitt 350“, „Ziel jeder Schuss ab 9“, „Ziel Streuung bis 10,0 mm“ */
export function startTitle(rule: Pick<GoalRule, "measure" | "threshold" | "scoring">): string {
  const threshold = ruleThresholdText(rule)
  if (rule.measure === "average") return `Ziel Schnitt ${threshold}`
  if (rule.measure === "shot") return `Ziel jeder Schuss ab ${threshold}`
  if (rule.measure === "spread") return `Ziel Streuung bis ${threshold}`
  return `Ziel ab ${threshold}`
}

/** die Messlatte als kurze Zeile im Blatt „geübt“: „Scheibe ab 355“, „Schnitt 350“, „Jeder Schuss ab 9“, „Streuung bis 10,0 mm“ */
export function ruleLabel(rule: Pick<GoalRule, "measure" | "threshold" | "scoring">): string {
  const threshold = ruleThresholdText(rule)
  if (rule.measure === "average") return `Schnitt ${threshold}`
  if (rule.measure === "shot") return `Jeder Schuss ab ${threshold}`
  if (rule.measure === "spread") return `Streuung bis ${threshold}`
  return `${rule.measure === "series" ? "Serie" : "Scheibe"} ab ${threshold}`
}

/** der Satz unter dem Formular: was die Messung mit den Scheiben im Zeitraum ergäbe */
export function previewLine(rule: GoalRule, stand: GoalStand): string {
  if (!stand.cards) return "Bisher keine Scheibe in diesem Zeitraum."
  if (!stand.counted)
    return `Bisher zählt keine der ${stand.cards} ${unitWord("card", stand.cards)}: ${reasons(stand).join(", ")}.`
  return `Bisher in diesem Zeitraum: ${standLine(rule, stand)}.`
}
