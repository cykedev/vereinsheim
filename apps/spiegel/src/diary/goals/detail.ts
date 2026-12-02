// „Woran es hängt“ auf der Seite eines Ziels: je Art eine Zahl, die sagt, wie viel meist fehlt, und darunter je Serie,
// wie oft sie die Messlatte schafft. Eine Serie nennt die Seite nur, wenn sie klar heraussticht (Bonferroni über die
// Positionen). Rein, aus der Messung (`measureGoal`) und den Scheiben aus der Projektion.

import { compareShares, mannWhitney, median } from "@vereinsheim/shot-core/stats"

import type { GoalCard } from "@/lib/results-read"

import type { GoalRule, GoalStand } from "./measure"
import { MAX_TENTHS, type CardReading } from "./reading"

export const ALPHA = 0.05
/** so viele gezählte Scheiben braucht ein Urteil und „Woran es hängt“; darunter sagt die Seite, ab wann */
export const MIN_CARDS = 5
/** so viele Werte braucht jede Seite, bevor eine Serie als herausstechend gilt */
export const MIN_VALUES = 5

/** eine Serienposition: wie oft sie die Messlatte geschafft hat, von wie vielen */
export interface SeriesPosition {
  series: number
  hits: number
  counted: number
}

export type GoalDetail =
  /** weniger als `MIN_CARDS` gezählte Scheiben: aus so wenigen liest die Seite noch nichts heraus */
  | { measure: "tooFew"; cards: number }
  | {
      measure: "card"
      /** Median, wie viel einer verfehlten Scheibe fehlt */
      shortfall: { value: number; basis: number } | null
      /** verfehlte und gezählte Scheiben */
      missed: number
      counted: number
      /** was jede Serie für das Ziel braucht (Ziel × Serienschüsse ÷ Schüsse); null ohne gleich lange Serien */
      soll: number | null
      /** je Serie in den verfehlten Scheiben, wie oft sie das Soll schafft; leer ohne Soll oder ohne verfehlte Scheibe */
      positions: SeriesPosition[]
      standout: number | null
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
      /** Median der Schüsse unter der Messlatte je Scheibe */
      misses: number | null
      longest: { run: number; day: string } | null
      /** je Serie, wie viele Schüsse die Messlatte schaffen; nur Scheiben mit Reihenfolge der Schüsse */
      positions: SeriesPosition[]
      /** so viele Scheiben zählen in `positions` */
      cards: number
      standout: number | null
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
 * die Position, die klar öfter verfehlt als die übrigen zusammen: die mit dem kleinsten Anteil geschafft, z-Test ihrer
 * Anteile gegen die der anderen, p unter `ALPHA` ÷ Zahl der Positionen, je Seite `MIN_VALUES`
 */
function standoutByShares(positions: readonly SeriesPosition[]): number | null {
  if (positions.length < 2) return null
  const missShare = (p: SeriesPosition) => (p.counted ? (p.counted - p.hits) / p.counted : 0)
  const worst = [...positions].sort((a, b) => missShare(b) - missShare(a))[0]
  const rest = positions.filter((p) => p !== worst)
  const restN = rest.reduce((s, p) => s + p.counted, 0)
  const restMisses = rest.reduce((s, p) => s + p.counted - p.hits, 0)
  if (worst.counted < MIN_VALUES || restN < MIN_VALUES) return null
  const test = compareShares(
    { count: worst.counted - worst.hits, n: worst.counted },
    { count: restMisses, n: restN }
  )
  // die gewählte Position verfehlt am häufigsten: ein kleines p heißt hier „öfter“, nicht „seltener“
  return test && test.p < ALPHA / positions.length ? worst.series : null
}

/**
 * die Position, deren Anteile je Scheibe klar unter denen der übrigen liegen: Mann-Whitney über Scheiben (die Schüsse
 * einer Serie hängen zusammen, ein Test über Schüsse wäre zu schnell „klar“), p unter `ALPHA` ÷ Zahl der Positionen,
 * je Seite `MIN_VALUES`, Mittel und Ränge in derselben Richtung (ein Ausreißer kann das Mittel drücken)
 */
function standoutByCards(byPosition: Map<number, number[]>): number | null {
  if (byPosition.size < 2) return null
  const [worst, values] = [...byPosition].sort((a, b) => meanOf(a[1]) - meanOf(b[1]))[0]
  const rest = [...byPosition].filter(([series]) => series !== worst).flatMap(([, list]) => list)
  if (values.length < MIN_VALUES || rest.length < MIN_VALUES) return null
  const test = mannWhitney(values, rest)
  if (!test || test.p >= ALPHA / byPosition.size) return null
  // `u` zählt die Paare, in denen die Position über den übrigen liegt
  return test.u < (values.length * rest.length) / 2 ? worst : null
}

const shotsOf = (card: GoalCard) => card.series!.map((s) => s.shots).join(",")

/** die häufigste Form der Serien (Schusszahl je Serie), bei Gleichstand die mit mehr Serien */
function usualPattern(cards: readonly GoalCard[]): string | null {
  const counts = new Map<string, number>()
  for (const card of cards) {
    if (!card.series?.length) continue
    const key = shotsOf(card)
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

/** die gezählten Scheiben und die mit der häufigsten Form der Serien */
function countedCards(stand: GoalStand, cards: readonly GoalCard[]) {
  const ids = new Set(stand.points.map((p) => p.cardId))
  const used = cards.filter((card) => ids.has(card.id))
  const pattern = usualPattern(used)
  const usual = used.filter(
    (card) => pattern !== null && card.series?.length && shotsOf(card) === pattern
  )
  return { used, usual, pattern }
}

/** je Position Treffer und Zahl, aufsteigend nach Position */
function positionsOf(entries: readonly [number, boolean][]): SeriesPosition[] {
  const map = new Map<number, SeriesPosition>()
  for (const [series, hit] of entries) {
    const entry = map.get(series) ?? { series, hits: 0, counted: 0 }
    entry.counted++
    if (hit) entry.hits++
    map.set(series, entry)
  }
  return [...map.values()].sort((a, b) => a.series - b.series)
}

/** der Median einer Liste, die nicht leer ist */
const medianOf = (list: readonly number[]) => median(list) as number

const DAY_MS = 86_400_000
const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`)

export function goalDetail(
  rule: GoalRule,
  stand: GoalStand,
  cards: readonly GoalCard[],
  readings: readonly CardReading[],
  today: string
): GoalDetail {
  const counted = new Set(stand.points.map((p) => p.cardId)).size
  if (counted < MIN_CARDS) return { measure: "tooFew", cards: counted }

  if (rule.measure === "card") {
    const missedPoints = stand.points.filter((p) => p.hit === false)
    const missedIds = new Set(missedPoints.map((p) => p.cardId))
    const { usual, pattern } = countedCards(stand, cards)
    const shots = pattern?.split(",").map(Number) ?? []
    const equal = shots.length > 1 && shots.every((s) => s === shots[0])
    const soll = equal && rule.shots ? (rule.threshold * shots[0]) / rule.shots : null
    const positions =
      soll !== null && missedIds.size > 0
        ? positionsOf(
            usual
              .filter((card) => missedIds.has(card.id))
              .flatMap((card) =>
                card.series!.flatMap((s) => {
                  const value = s[rule.scoring]
                  return value === null
                    ? []
                    : [[s.series, value >= soll - 1e-9] as [number, boolean]]
                })
              )
          )
        : []
    return {
      measure: "card",
      shortfall: missedPoints.length
        ? {
            value: medianOf(missedPoints.map((p) => rule.threshold - p.value)),
            basis: missedPoints.length,
          }
        : null,
      missed: missedIds.size,
      counted,
      soll,
      positions,
      standout: standoutByShares(positions),
    }
  }

  if (rule.measure === "series" || rule.measure === "spread") {
    const { usual } = countedCards(stand, cards)
    const usualIds = new Set(usual.map((card) => card.id))
    const positions = positionsOf(
      stand.points
        .filter((p) => usualIds.has(p.cardId))
        .map((p) => [p.series as number, p.hit === true] as [number, boolean])
    )
    const standout = standoutByShares(positions)
    if (rule.measure === "spread")
      return {
        measure: "spread",
        median: stand.points.length ? medianOf(stand.points.map((p) => p.value)) : null,
        positions,
        standout,
      }
    const missed = stand.points.filter((p) => p.hit === false)
    return {
      measure: "series",
      shortfall: missed.length
        ? { value: medianOf(missed.map((p) => rule.threshold - p.value)), basis: missed.length }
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
    const goalTenths = Math.round(rule.threshold * 10)
    const { usual } = countedCards(stand, cards)
    // je Scheibe und Position der Anteil der Schüsse ab der Messlatte, aus der Folge der Schüsse
    const entries: [number, boolean][] = []
    const shares = new Map<number, number[]>()
    let withSequence = 0
    for (const card of usual) {
      const sequence = card.sequence?.[rule.scoring]
      const total = card.series!.reduce((s, series) => s + series.shots, 0)
      if (!sequence || sequence.length !== total) continue
      withSequence++
      let at = 0
      for (const series of card.series!) {
        const values = sequence.slice(at, at + series.shots)
        at += series.shots
        const hits = values.filter((v) => v >= goalTenths).length
        for (const v of values) entries.push([series.series, v >= goalTenths])
        const list = shares.get(series.series)
        if (list) list.push(hits / values.length)
        else shares.set(series.series, [hits / values.length])
      }
    }
    const perCard = stand.points.map((p) => (p.n ?? 0) - (p.count ?? 0))
    return {
      measure: "shot",
      misses: perCard.length ? medianOf(perCard) : null,
      longest,
      positions: positionsOf(entries),
      cards: withSequence,
      standout: standoutByCards(shares),
    }
  }

  // Schnitt: Tempo der Scheiben bisher, je Woche seit Beginn (mindestens eine Woche)
  const n = stand.points.length
  let needed: Extract<GoalDetail, { measure: "average" }>["needed"] = null
  if (rule.to !== null && rule.to > today && n) {
    const weeksSoFar = Math.max(1, (dayMs(today) - dayMs(rule.from) + DAY_MS) / (7 * DAY_MS))
    const weeksLeft = (dayMs(rule.to) - dayMs(today)) / (7 * DAY_MS)
    const remaining = Math.round((n / weeksSoFar) * weeksLeft)
    if (remaining >= 1) {
      const sum = stand.points.reduce((s, p) => s + p.value, 0)
      const value = (rule.threshold * (n + remaining) - sum) / remaining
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
