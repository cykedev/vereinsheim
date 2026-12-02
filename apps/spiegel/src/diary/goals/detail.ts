// „Woran es hängt“ auf der Seite eines Ziels: je Art eine Zahl, die sagt, wie nah das Ziel ist, und darunter die
// Serien. Eine Serie nennt die Seite nur, wenn sie klar heraussticht (Bonferroni über die Positionen). Rein, aus der
// Messung (`measureGoal`), den Scheiben aus der Projektion und den Lesarten je Scheibe (`cardReadings`).

import { compareShares, mannWhitney, median } from "@vereinsheim/shot-core/stats"

import type { GoalCard } from "@/lib/results-read"

import type { GoalRule, GoalStand } from "./measure"
import { MAX_TENTHS, pointsByCard, type CardReading } from "./reading"

export const ALPHA = 0.05
/** so viele gezählte Scheiben braucht ein Urteil und „Woran es hängt“; darunter sagt die Seite, ab wann */
export const MIN_CARDS = 5
/** so viele Werte braucht jede Seite, bevor eine Serie als herausstechend gilt */
export const MIN_VALUES = 5
/** die Scheiben unter „Schüsse unter der Messlatte je Scheibe“ */
export const RECENT_CARDS = 5

export interface SeriesPosition {
  series: number
  /** Mittel der Summe (Scheibe), Median der σ (Streuung), Zahl der Serien darunter (Serie) */
  value: number
  counted: number
}

export type GoalDetail =
  /** weniger als `MIN_CARDS` gezählte Scheiben: aus so wenigen liest die Seite noch nichts heraus */
  | { measure: "tooFew"; cards: number }
  | {
      measure: "card"
      /** Median von „ab Schuss k nicht mehr zu schaffen“ über die verfehlten Scheiben mit Folge */
      fall: { shot: number; basis: number } | null
      /** das Tempo einer Serie (Ziel × Serienschüsse ÷ Schüsse) und das Mittel je Position */
      tempo: { soll: number; positions: SeriesPosition[]; standout: number | null } | null
    }
  | {
      measure: "series"
      /** Median, wie viel einer verfehlten Serie fehlt */
      shortfall: { value: number; basis: number } | null
      positions: SeriesPosition[]
      standout: number | null
    }
  | {
      measure: "shot"
      longest: { run: number; day: string } | null
      /** Median der Schüsse unter der Messlatte je Scheibe */
      misses: number | null
      recent: { day: string; misses: number }[]
    }
  | {
      measure: "spread"
      /** Median σ aller gezählten Serien */
      median: number | null
      positions: SeriesPosition[]
      standout: number | null
    }
  | {
      measure: "average"
      mean: number | null
      /**
       * was die übrigen Scheiben bis zum Ende im Schnitt bringen müssen, und ob eine Scheibe so viel bringen kann; null
       * ohne Ende, nach dem Ende oder ohne übrige Scheibe
       */
      needed: { value: number; remaining: number; reachable: boolean } | null
      /** der Zeitraum ist vorbei: neue Scheiben ändern den Schnitt nicht mehr */
      ended: boolean
    }

const meanOf = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) / list.length

/**
 * die Position, die klar schlechter ist als die übrigen zusammen: die schlechteste nach dem gezeigten Wert (`center`),
 * Mann-Whitney ihrer Werte gegen die der anderen, p unter `ALPHA` ÷ Zahl der Positionen, je Seite `MIN_VALUES`, und
 * die Ränge in derselben Richtung (ein einzelner Ausreißer kann das Mittel drücken, während die Ränge höher liegen)
 */
function worstByRank(
  byPosition: Map<number, number[]>,
  lowerIsWorse: boolean,
  center: (list: readonly number[]) => number
): number | null {
  if (byPosition.size < 2) return null
  const sorted = [...byPosition].sort((a, b) =>
    lowerIsWorse ? center(a[1]) - center(b[1]) : center(b[1]) - center(a[1])
  )
  const [worst, values] = sorted[0]
  const rest = sorted.slice(1).flatMap(([, list]) => list)
  if (values.length < MIN_VALUES || rest.length < MIN_VALUES) return null
  const test = mannWhitney(values, rest)
  if (!test || test.p >= ALPHA / byPosition.size) return null
  // `u` zählt die Paare, in denen die Position über den übrigen liegt
  const half = (values.length * rest.length) / 2
  return (lowerIsWorse ? test.u < half : test.u > half) ? worst : null
}

/** die Kennungen der gezählten Scheiben mit der häufigsten Form der Serien */
function usualCards(stand: GoalStand, cards: readonly GoalCard[]): Set<string> {
  const counted = new Set(stand.points.map((p) => p.cardId))
  const used = cards.filter((card) => counted.has(card.id))
  const pattern = usualPattern(used)
  return new Set(
    used
      .filter((card) => pattern !== null && card.series?.map((s) => s.shots).join(",") === pattern)
      .map((card) => card.id)
  )
}

const group = (entries: readonly [number, number][]) => {
  const map = new Map<number, number[]>()
  for (const [key, value] of entries) {
    const list = map.get(key)
    if (list) list.push(value)
    else map.set(key, [value])
  }
  return new Map([...map].sort((a, b) => a[0] - b[0]))
}

/** die häufigste Form der Serien (Schusszahl je Serie), bei Gleichstand die mit mehr Serien */
function usualPattern(cards: readonly GoalCard[]): string | null {
  const counts = new Map<string, number>()
  for (const card of cards) {
    if (!card.series?.length) continue
    const key = card.series.map((s) => s.shots).join(",")
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  let best: [string, number] | null = null
  for (const entry of counts) {
    if (
      !best ||
      entry[1] > best[1] ||
      (entry[1] === best[1] && entry[0].split(",").length > best[0].split(",").length)
    )
      best = entry
  }
  return best?.[0] ?? null
}

const DAY_MS = 86_400_000
const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`)

export function goalDetail(
  rule: GoalRule,
  stand: GoalStand,
  cards: readonly GoalCard[],
  readings: readonly CardReading[],
  today: string
): GoalDetail {
  const countedCards = new Set(stand.points.map((p) => p.cardId)).size
  if (countedCards < MIN_CARDS) return { measure: "tooFew", cards: countedCards }
  if (rule.measure === "card") {
    const falls = readings.flatMap((r) =>
      r.measure === "card" && r.fallAt !== null ? [r.fallAt] : []
    )
    const counted = new Set(stand.points.map((p) => p.cardId))
    const used = cards.filter((card) => counted.has(card.id))
    const pattern = usualPattern(used)
    let tempo: Extract<GoalDetail, { measure: "card" }>["tempo"] = null
    if (pattern && rule.shots) {
      const values = group(
        used
          .filter((card) => card.series?.map((s) => s.shots).join(",") === pattern)
          .flatMap((card) =>
            card.series!.flatMap((s) => {
              const value = s[rule.scoring]
              return value === null ? [] : [[s.series, value] as [number, number]]
            })
          )
      )
      const seriesShots = Number(pattern.split(",")[0])
      const equal = pattern.split(",").every((s) => Number(s) === seriesShots)
      if (values.size && equal)
        tempo = {
          soll: (rule.threshold * seriesShots) / rule.shots,
          positions: [...values].map(([series, list]) => ({
            series,
            value: meanOf(list),
            counted: list.length,
          })),
          standout: worstByRank(values, true, meanOf),
        }
    }
    return {
      measure: "card",
      fall: falls.length
        ? { shot: Math.round(median(falls) as number), basis: falls.length }
        : null,
      tempo,
    }
  }

  if (rule.measure === "series") {
    const missed = stand.points.filter((p) => p.hit === false)
    const usual = usualCards(stand, cards)
    const byPosition = new Map<number, { counted: number; misses: number }>()
    for (const p of stand.points.filter((p) => usual.has(p.cardId))) {
      const entry = byPosition.get(p.series as number) ?? { counted: 0, misses: 0 }
      entry.counted++
      if (p.hit === false) entry.misses++
      byPosition.set(p.series as number, entry)
    }
    const positions = [...byPosition]
      .sort((a, b) => a[0] - b[0])
      .map(([series, { counted, misses }]) => ({ series, value: misses, counted }))
    let standout: number | null = null
    if (positions.length >= 2) {
      const worst = [...positions].sort((a, b) => b.value / b.counted - a.value / a.counted)[0]
      const rest = positions.filter((p) => p !== worst)
      const restN = rest.reduce((s, p) => s + p.counted, 0)
      const restMisses = rest.reduce((s, p) => s + p.value, 0)
      if (worst.counted >= MIN_VALUES && restN >= MIN_VALUES) {
        const test = compareShares(
          { count: worst.value, n: worst.counted },
          { count: restMisses, n: restN }
        )
        if (test && test.diff > 0 && test.p < ALPHA / positions.length) standout = worst.series
      }
    }
    return {
      measure: "series",
      shortfall: missed.length
        ? {
            value: median(missed.map((p) => rule.threshold - p.value)) as number,
            basis: missed.length,
          }
        : null,
      positions,
      standout,
    }
  }

  if (rule.measure === "shot") {
    let longest: { run: number; day: string } | null = null
    for (const r of [...readings].reverse())
      if (r.measure === "shot" && r.longest !== null && (!longest || r.longest > longest.run))
        longest = { run: r.longest, day: r.day }
    const perCard = pointsByCard(stand).map((points) => ({
      day: points[0].day,
      misses: (points[0].n ?? 0) - (points[0].count ?? 0),
    }))
    return {
      measure: "shot",
      longest,
      misses: perCard.length ? (median(perCard.map((c) => c.misses)) as number) : null,
      recent: perCard.slice(-RECENT_CARDS).reverse(),
    }
  }

  if (rule.measure === "spread") {
    const usual = usualCards(stand, cards)
    const values = group(
      stand.points
        .filter((p) => usual.has(p.cardId))
        .map((p) => [p.series as number, p.value] as [number, number])
    )
    const medianOf = (list: readonly number[]) => median(list) as number
    return {
      measure: "spread",
      median: stand.points.length ? medianOf(stand.points.map((p) => p.value)) : null,
      positions: [...values].map(([series, list]) => ({
        series,
        value: medianOf(list),
        counted: list.length,
      })),
      standout: worstByRank(values, false, medianOf),
    }
  }

  // Schnitt: Tempo der Scheiben bisher, je Woche seit Beginn (mindestens eine Woche)
  const counted = stand.points.length
  let needed: Extract<GoalDetail, { measure: "average" }>["needed"] = null
  if (rule.to !== null && rule.to > today && counted) {
    const weeksSoFar = Math.max(1, (dayMs(today) - dayMs(rule.from) + DAY_MS) / (7 * DAY_MS))
    const weeksLeft = (dayMs(rule.to) - dayMs(today)) / (7 * DAY_MS)
    const remaining = Math.round((counted / weeksSoFar) * weeksLeft)
    if (remaining >= 1) {
      const sum = stand.points.reduce((s, p) => s + p.value, 0)
      const value = (rule.threshold * (counted + remaining) - sum) / remaining
      const max = rule.shots ? (rule.shots * MAX_TENTHS[rule.scoring]) / 10 : null
      needed = { value, remaining, reachable: max === null || value <= max }
    }
  }
  return {
    measure: "average",
    mean: stand.mean,
    needed,
    ended: rule.to !== null && rule.to < today,
  }
}
