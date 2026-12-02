// Was eine gezählte Scheibe zu einem Ziel beigetragen hat, je Art: Abstand und „ab Schuss nicht mehr zu schaffen“ (W5),
// die Serien gegen die Messlatte, die längste Folge (I10), was sie mit dem Schnitt gemacht hat. Rein, aus der Messung
// (`measureGoal`) und der Folge der Schüsse aus der Projektion (Version 10, ADR-031).

import type { GoalCard } from "@/lib/results-read"

import { rounded, type GoalPoint, type GoalRule, type GoalScoring, type GoalStand } from "./measure"

/** der höchste Wert eines Schusses in Zehnteln: Ring 10 bzw. 10,9 */
export const MAX_TENTHS: Record<GoalScoring, number> = { rings: 100, decimal: 109 }

/**
 * der erste Schuss k (ab 1), nach dem auch lauter Höchstwerte das Ziel nicht mehr erreichen: Summe nach k plus
 * (Schüsse − k) × Höchstwert unter dem Ziel. Null, wenn die Scheibe das Ziel erreicht
 */
export function fallAt(
  sequence: readonly number[],
  goalTenths: number,
  maxTenths: number
): number | null {
  const n = sequence.length
  let sum = 0
  for (let k = 1; k <= n; k++) {
    sum += sequence[k - 1]
    if (sum + (n - k) * maxTenths < goalTenths) return k
  }
  return null
}

/**
 * der tiefste Stand hinter dem Tempo (Ziel ÷ Schüsse je Schuss) in Zehnteln, mit dem Schuss; null, wenn die Scheibe nie
 * dahinter lag oder der tiefste Stand am letzten Schuss liegt (dann sagt der Abstand am Ende dasselbe)
 */
export function behindTempo(
  sequence: readonly number[],
  goalTenths: number
): { at: number; tenths: number } | null {
  const n = sequence.length
  if (!n) return null
  let sum = 0
  let low: { at: number; scaled: number } | null = null
  for (let k = 1; k <= n; k++) {
    sum += sequence[k - 1]
    // ganzzahlig: Summe × n − k × Ziel ist n-mal der Stand gegen das Tempo
    const scaled = sum * n - k * goalTenths
    if (scaled < 0 && (low === null || scaled < low.scaled)) low = { at: k, scaled }
  }
  if (low === null || low.at === n) return null
  return { at: low.at, tenths: -low.scaled / n }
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
        fallAt: number | null
        behind: { at: number; tenths: number } | null
        /** die Folge der Schüsse ist bekannt */
        order: boolean
      }
    | {
        measure: "series" | "spread"
        values: { series: number; value: number; hit: boolean }[]
        hits: number
        counted: number
      }
    | { measure: "shot"; count: number; n: number; longest: number | null }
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
    const sequence = byId.get(first.cardId)?.sequence?.[rule.scoring] ?? null
    if (rule.measure === "card") {
      const order = sequence !== null && sequence.length === rule.shots
      out.push({
        ...base,
        measure: "card",
        total: first.value,
        margin: rounded(first.value - rule.threshold, rule.scoring),
        fallAt: order ? fallAt(sequence, goalTenths, MAX_TENTHS[rule.scoring]) : null,
        behind: order ? behindTempo(sequence, goalTenths) : null,
        order,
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
