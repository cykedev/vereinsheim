// Was eine gezählte Scheibe zu einem Ziel beigetragen hat, je Art: Ergebnis und Serien gegen das Soll je Serie, die
// Serien gegen die Messlatte, die Schüsse ab der Messlatte je Serie und die längste Folge (I10), was sie mit dem Schnitt
// gemacht hat. Rein, aus der Messung (`measureGoal`) und der Folge der Schüsse aus der Projektion (Version 10, ADR-031).

import type { GoalCard } from "@/lib/results-read"

import { rounded, type GoalPoint, type GoalRule, type GoalScoring, type GoalStand } from "./measure"

/** der höchste Wert eines Schusses in Zehnteln: Ring 10 bzw. 10,9 */
export const MAX_TENTHS: Record<GoalScoring, number> = { rings: 100, decimal: 109 }

/** je Serie die Schüsse ab `tenths`, aus der Folge der Schüsse; null, wenn Folge und Serien nicht zusammenpassen */
function shotsBySeries(
  sequence: readonly number[],
  series: readonly { shots: number }[],
  tenths: number
): { hits: number; shots: number }[] | null {
  if (!series.length || series.reduce((s, x) => s + x.shots, 0) !== sequence.length) return null
  let at = 0
  return series.map(({ shots }) => {
    const values = sequence.slice(at, at + shots)
    at += shots
    return { hits: values.filter((v) => v >= tenths).length, shots }
  })
}

/** die längste Folge von Schüssen ab `tenths` */
export function longestRun(sequence: readonly number[], tenths: number): number {
  let best = 0
  let run = 0
  for (const value of sequence) {
    run = value >= tenths ? run + 1 : 0
    if (run > best) best = run
  }
  return best
}

interface ReadingBase {
  cardId: string
  day: string
  startedAtMs: number
  practiced: boolean
}

export type CardReading = ReadingBase &
  (
    | {
        measure: "card"
        total: number
        /** Ergebnis minus Messlatte, in der Wertung */
        margin: number
        /** was jede Serie für das Ziel braucht (Ziel × Serienschüsse ÷ Schüsse); null ohne gleich lange Serien */
        soll: number | null
        /** jede Serie gegen das Soll; null ohne Soll oder ohne Wert einer Serie */
        series: { value: number; hit: boolean }[] | null
      }
    | {
        measure: "series" | "spread"
        /** Ergebnis der Scheibe in der Wertung des Ziels */
        total: number | null
        values: { series: number; value: number; hit: boolean }[]
        hits: number
        counted: number
      }
    | {
        measure: "shot"
        count: number
        n: number
        longest: number | null
        /** je Serie die Schüsse ab der Messlatte; null ohne Reihenfolge der Schüsse */
        series: { hits: number; shots: number }[] | null
      }
    | {
        measure: "average"
        total: number
        /** gegen den Schnitt der Scheiben davor; bei der ersten null */
        effect: "up" | "hold" | "down" | null
      }
  )

/** die Punkte der Messung je Scheibe, in zeitlicher Folge der Scheiben */
export function pointsByCard(stand: GoalStand): GoalPoint[][] {
  const groups = new Map<string, GoalPoint[]>()
  for (const point of stand.points) {
    const list = groups.get(point.cardId)
    if (list) list.push(point)
    else groups.set(point.cardId, [point])
  }
  return [...groups.values()]
}

/** je gezählter Scheibe, was sie zum Ziel beigetragen hat, die neueste zuerst */
export function cardReadings(
  rule: GoalRule,
  stand: GoalStand,
  cards: readonly GoalCard[],
  practiced: ReadonlySet<string>
): CardReading[] {
  const byId = new Map(cards.map((card) => [card.id, card]))
  const goalTenths = Math.round(rule.threshold * 10)
  const out: CardReading[] = []
  let sum = 0
  let before = 0
  for (const points of pointsByCard(stand)) {
    const first = points[0]
    const base: ReadingBase = {
      cardId: first.cardId,
      day: first.day,
      startedAtMs: first.startedAtMs,
      practiced: practiced.has(first.cardId),
    }
    const card = byId.get(first.cardId)
    const sequence = card?.sequence?.[rule.scoring] ?? null
    if (rule.measure === "card") {
      const series = card?.series ?? []
      const equal = series.length > 1 && series.every((s) => s.shots === series[0].shots)
      const soll = equal && rule.shots ? (rule.threshold * series[0].shots) / rule.shots : null
      out.push({
        ...base,
        measure: "card",
        total: first.value,
        margin: rounded(first.value - rule.threshold, rule.scoring),
        soll,
        series:
          soll === null || series.some((s) => s[rule.scoring] === null)
            ? null
            : series.map((s) => ({
                value: s[rule.scoring] as number,
                hit: (s[rule.scoring] as number) >= soll - 1e-9,
              })),
      })
    } else if (rule.measure === "series" || rule.measure === "spread") {
      const values = points.map((p) => ({
        series: p.series as number,
        value: p.value,
        hit: p.hit === true,
      }))
      out.push({
        ...base,
        measure: rule.measure,
        total: card?.[rule.scoring] ?? null,
        values,
        hits: values.filter((v) => v.hit).length,
        counted: values.length,
      })
    } else if (rule.measure === "shot") {
      out.push({
        ...base,
        measure: "shot",
        count: first.count ?? 0,
        n: first.n ?? 0,
        longest: sequence ? longestRun(sequence, goalTenths) : null,
        series: sequence ? shotsBySeries(sequence, card?.series ?? [], goalTenths) : null,
      })
    } else {
      const mean = before ? rounded(sum / before, rule.scoring) : null
      out.push({
        ...base,
        measure: "average",
        total: first.value,
        effect:
          mean === null ? null : first.value > mean ? "up" : first.value < mean ? "down" : "hold",
      })
      sum += first.value
      before++
    }
  }
  return out.reverse()
}
