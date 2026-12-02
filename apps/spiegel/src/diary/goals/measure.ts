// Die Messung eines Ziels: welche Scheiben, Serien oder Schüsse zählen, wie viele die Messlatte erreichen, wie es
// zuletzt lief, das Beste und der Schnitt. Rein, ohne Datenbank; die Scheiben kommen aus `resultGoalCards` (Projektion,
// keine Schüsse, ADR-031). Spiegel zeigt Zahlen und urteilt nicht ([[spiegel-diary]]).

import { metricByKey } from "@vereinsheim/shot-core/metrics"
import { projectedShotsAtLeast } from "@vereinsheim/shot-core/projection"

import type { GoalCard } from "@/lib/results-read"

export type GoalMeasure = "card" | "series" | "average" | "shot" | "spread"
export type GoalScoring = "rings" | "decimal"
export type GoalCards = "all" | "training" | "competition"

export interface GoalRule {
  measure: GoalMeasure
  /** in der Wertung des Ziels; je Schuss bei `shot`; bei `spread` in mm */
  threshold: number
  scoring: GoalScoring
  /** Schusszahl einer Scheibe (`card`, `average`) oder einer Serie (`series`, `spread`), die zählt; null bei `shot` */
  shots: number | null
  cards: GoalCards
  /** ISO-Tage, beide eingeschlossen; `to` null heißt offen */
  from: string
  to: string | null
}

/** eine gezählte Scheibe oder Serie */
export interface GoalPoint {
  cardId: string
  day: string
  startedAtMs: number
  /** die Nummer der Serie; bei Scheiben null */
  series: number | null
  /** Ergebnis, Summe der Serie, σ der Serie in mm (`spread`) oder Anteil der Schüsse in Prozent (`shot`) */
  value: number
  /** erreicht die Messlatte; bei `shot` null (der Anteil einer Scheibe trifft nichts) */
  hit: boolean | null
  /** nur `shot`: Schüsse ab der Messlatte und gezählte Schüsse der Scheibe */
  count?: number
  n?: number
}

/** was gezählt wird: Scheiben (`card`, `average`), Serien (`series`, `spread`) oder Schüsse (`shot`) */
export type GoalUnit = "card" | "series" | "shot"

export interface GoalStand {
  unit: GoalUnit
  /** gezählte Scheiben, Serien oder Schüsse */
  counted: number
  hits: number
  /** die letzten zehn gezählten; bei `shot` die Schüsse der letzten zehn Scheiben */
  recent: { counted: number; hits: number }
  best: GoalPoint | null
  /** Schnitt der gezählten Scheiben bei `average`, Anteil aller Schüsse in Prozent bei `shot`, sonst null */
  mean: number | null
  /** in zeitlicher Folge */
  points: GoalPoint[]
  /** Scheiben im Zeitraum und in der Art, ohne Einschießen */
  cards: number
  /** Scheiben davon, die nicht zählen, nach Grund */
  left: {
    noValue: number
    otherShots: number
    noSeries: number
    noPosition: number
    noShots: number
  }
}

export const RECENT = 10

/** ein Wert in Zehnteln auf eine Stelle, damit 355,0000001 und 354,9999999 nicht über die Schwelle kippen */
export const rounded = (value: number, scoring: GoalScoring) =>
  scoring === "decimal" ? Math.round(value * 10) / 10 : Math.round(value)

/** σ wie unter der Scheibe auf die Stellen der Kennzahl gerundet, damit „9,99 mm“ neben „bis 10,0 mm“ nie verfehlt */
const SIGMA_FACTOR = 10 ** metricByKey("group.sigma")!.decimals
export const roundedSigma = (mm: number) =>
  Math.round(Number((mm * SIGMA_FACTOR).toPrecision(12))) / SIGMA_FACTOR

export const unitOf = (measure: GoalMeasure): GoalUnit =>
  measure === "shot" ? "shot" : measure === "series" || measure === "spread" ? "series" : "card"

const inKind = (card: GoalCard, cards: GoalCards) => cards === "all" || card.kind === cards

const lowerIsBetter = (measure: GoalMeasure) => measure === "spread"

export function measureGoal(rule: GoalRule, cards: readonly GoalCard[]): GoalStand {
  const left = { noValue: 0, otherShots: 0, noSeries: 0, noPosition: 0, noShots: 0 }
  const points: GoalPoint[] = []
  const inPeriod = cards
    .filter((card) => card.day >= rule.from && (rule.to === null || card.day <= rule.to))
    .filter((card) => inKind(card, rule.cards) && !card.warmup && !card.excluded)
    .sort((a, b) => a.startedAtMs - b.startedAtMs)
  const base = (card: GoalCard, series: number | null) => ({
    cardId: card.id,
    day: card.day,
    startedAtMs: card.startedAtMs,
    series,
  })
  const point = (card: GoalCard, series: number | null, raw: number): GoalPoint => {
    const value = rounded(raw, rule.scoring)
    return { ...base(card, series), value, hit: value >= rule.threshold }
  }
  const tenths = Math.round(rule.threshold * 10)
  for (const card of inPeriod) {
    if (rule.measure === "shot") {
      if (!card.shotValues) {
        left.noShots++
        continue
      }
      const { n, count } = projectedShotsAtLeast(card.shotValues, rule.scoring, tenths)
      if (!n) {
        left.noValue++
        continue
      }
      points.push({
        ...base(card, null),
        value: rounded((count / n) * 100, "decimal"),
        hit: null,
        count,
        n,
      })
      continue
    }
    if (rule.measure === "series" || rule.measure === "spread") {
      // ohne Serien: nur ein Gesamtergebnis, oder die Projektion ist älter als Version 7 und wird nachgerechnet
      if (!card.series?.length) {
        left.noSeries++
        continue
      }
      const before = points.length
      const fitting = card.series.filter((series) => series.shots === rule.shots)
      for (const series of fitting) {
        if (rule.measure === "spread") {
          if (series.sigmaMm === null || series.sigmaMm === undefined) continue
          const value = roundedSigma(series.sigmaMm)
          points.push({ ...base(card, series.series), value, hit: value <= rule.threshold })
          continue
        }
        const value = series[rule.scoring]
        if (value !== null) points.push(point(card, series.series, value))
      }
      // keine Serie der Scheibe zählt: andere Schusszahl, oder die passenden haben keinen Wert bzw. keine Lage
      if (points.length === before) {
        if (!fitting.length) left.otherShots++
        else if (rule.measure === "spread") left.noPosition++
        else left.noValue++
      }
      continue
    }
    if (card.shots !== rule.shots) {
      left.otherShots++
      continue
    }
    const value = card[rule.scoring]
    if (value === null) {
      left.noValue++
      continue
    }
    points.push(point(card, null, value))
  }
  const recent = points.slice(-RECENT)
  const better = (a: GoalPoint, b: GoalPoint) =>
    lowerIsBetter(rule.measure) ? a.value < b.value : a.value > b.value
  const best = points.reduce<GoalPoint | null>(
    (top, p) => (top === null || better(p, top) ? p : top),
    null
  )
  if (rule.measure === "shot") {
    const sum = (list: readonly GoalPoint[], key: "count" | "n") =>
      list.reduce((total, p) => total + (p[key] ?? 0), 0)
    const counted = sum(points, "n")
    const hits = sum(points, "count")
    return {
      unit: "shot",
      counted,
      hits,
      recent: { counted: sum(recent, "n"), hits: sum(recent, "count") },
      best,
      mean: counted ? rounded((hits / counted) * 100, "decimal") : null,
      points,
      cards: inPeriod.length,
      left,
    }
  }
  return {
    unit: unitOf(rule.measure),
    counted: points.length,
    hits: points.filter((p) => p.hit).length,
    recent: { counted: recent.length, hits: recent.filter((p) => p.hit).length },
    best,
    mean:
      rule.measure === "average" && points.length
        ? points.reduce((sum, p) => sum + p.value, 0) / points.length
        : null,
    points,
    cards: inPeriod.length,
    left,
  }
}
