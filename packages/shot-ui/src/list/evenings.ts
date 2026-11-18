// Abende der Scheiben-Liste (`vault/spiegel/spiegel-navigation.md`): reine Funktionen. Ein Abend ist Konto
// und Tag in der Anzeige-Zeitzone, eine Scheibe vor 4 Uhr zählt zum Vortag. Alle Scheiben eines Abends stehen
// gleichberechtigt in zeitlicher Folge, die Abende neueste zuerst; die Familie ist Pflicht, andere Familien des
// Abends nennt der Kopf. Zahlen nur aus dem Fachkern, aus der Projektion jeder Scheibe (ADR-031).

import {
  inScoring,
  metricByKey,
  type MetricDefinition,
  type Scoring,
} from "@vereinsheim/shot-core/metrics"
import { pooledValue } from "@vereinsheim/shot-core/analysis"
import { projectedValues, type ProjectedCard } from "@vereinsheim/shot-core/projection"

import { detailReason, PROVENANCES, REASON_TEXT, type CardProvenance } from "../detail"
import type { ListQuery } from "../nav/routes"
import {
  eveningDay,
  inRange,
  resolveRange,
  type DateRange,
  type NamedPeriod,
} from "../period/calendar"
import {
  byStart,
  cardKind,
  DELTA_WINDOW,
  deltasBefore,
  isProbeOnly,
  type CardKind,
} from "../period/model"
import { EXCLUDED_REASON } from "../period/excluded"
import { WARMUP_REASON } from "../period/warmup"

/** eine Liste aus Meyton (`Rangliste`): Kennung für die Adresse, Name wie Meyton ihn schreibt */
export interface ListOption {
  id: number
  name: string
}

/** eine Scheibe mit Projektion, ihrer Familie und ihrer Liste aus Meyton (die Liste der Scheiben filtert nach beiden) */
export interface ListInputCard {
  card: ProjectedCard
  family: string
  /** die Liste aus Meyton; fehlt oder null ohne (PDF, eigene Scheiben) */
  list?: ListOption | null
  /** woher die Scheibe kommt; fehlt: gemessen */
  provenance?: CardProvenance
  /** vom Ausdruck: `false`, wenn Spiegel die Werte nicht mehr von der Anlage holt; fehlt: wartet */
  waiting?: false
  /** die Uhrzeit ist nicht bekannt (getippte ID ohne Ausdruck); fehlt: bekannt */
  timeUnknown?: true
}

/** der Grund je Zahl einer Zeile ohne Wert: Ganze, Zehntel, Ø, Abstand, Schusszahl */
export type RowReasons = Partial<Record<"rings" | "decimal" | "mean" | "delta" | "shots", string>>

/** der Wert einer Kennzahl der Scheibe in der Wertung aus ihrer Projektion; null ohne Wert */
const projected = (card: ProjectedCard, metric: Readonly<MetricDefinition>, scoring: Scoring) =>
  card.projection.values[inScoring(metric, scoring).key]?.value ?? null

export interface ListRow {
  id: string
  startedAtMs: number
  /** Training, Wettkampf oder Training nur aus Probe */
  kind: CardKind
  /**
   * Ergebnis in der Wertung, die vorn steht: der Wertung der Scheibe (`ProjectedCard.scoring`), ohne sie der
   * amtlichen, ohne beide der Wertung der Liste; nur Probe rechnet wie Wertung und ist nie amtlich. null ohne Wert
   */
  result: number | null
  resultScoring: Scoring
  /** die vordere Wertung ist die der Scheibe (fett) */
  ofCard: boolean
  /** Ergebnis in der anderen Wertung, klein daneben */
  otherResult: number | null
  /** Ø je Schuss in der Wertung der Liste (eine für alle Zeilen, damit die Spalte vergleichbar bleibt) */
  mean: number | null
  /** Abstand zum Schnitt der bis zu fünf Scheiben davor (Familie und Art), im Ø je Schuss; null bei der ersten */
  delta: { delta: number; n: number } | null
  /** Wertungsschüsse, bei nur Probe die Probe */
  shots: number
  /** woher die Scheibe kommt; nur, wenn nicht gemessen (was an den Browser geht, wächst nicht für gemessene) */
  provenance?: CardProvenance
  /** die Uhrzeit ist nicht bekannt; nur dann gesetzt */
  timeUnknown?: true
  /** Einschießen (`warmupIds`): steht in der Liste, zählt im Abstand nicht; nur dann gesetzt */
  warmup?: true
  /** zählt nicht (vom Schützen gesetzt): steht leise in der Liste, ohne Abstand, zählt nirgends; nur dann gesetzt */
  excluded?: true
  /** warum eine Zahl fehlt; nur, wenn eine fehlt */
  reasons?: RowReasons
}

export interface Evening {
  /** ISO-Tag, zugleich der Anker */
  day: string
  /** die Scheiben des Abends, neueste zuerst */
  rows: ListRow[]
  shots: number
  /** Scheiben anderer Familien an diesem Abend */
  others: { family: string; count: number }[]
}

export interface CardListModel {
  /** die gezeigte Familie; null nur ohne Scheiben */
  family: string | null
  evenings: Evening[]
  /** Merkmale der Scheiben dieser Familie, für den Filter */
  flags: string[]
  /** Herkünfte der Scheiben dieser Familie in fester Folge, die gewählte auch ohne Scheibe */
  provenances: CardProvenance[]
  /** Listen aus Meyton der Scheiben dieser Familie nach Name, die gewählte auch ohne Scheibe der Familie */
  lists: ListOption[]
  /** die gewählte Liste; null ohne Wahl oder wenn keine Scheibe sie kennt (gilt dann als keine) */
  list: ListOption | null
  /** gezeigte Scheiben */
  cards: number
  /** Wertung der Liste (in der App die der Familie): Ø und Abstand, vorn beim Ergebnis ohne Wertung der Scheibe */
  scoring: Scoring
  /** Stellen aus den Kennzahlen: Ergebnis je Wertung, Ø in der Wertung der Liste; der Abstand hat die des Ø */
  digits: { result: Record<Scoring, number>; mean: number }
  /** der Zeitraum aus „Alle in Scheiben zeigen“; null: alle Abende */
  range: DateRange | null
}

/**
 * Der letzte Abend: der Abend der neuesten Scheibe mit allen seinen Scheiben, über alle Familien, in zeitlicher
 * Folge; null ohne Scheiben. Eine Stelle für Start und das Blättern von Start.
 */
export function lastEvening(
  input: readonly ListInputCard[],
  timeZone: string
): { day: string; cards: ListInputCard[] } | null {
  const sorted = [...input].sort((a, b) => byStart(a.card, b.card))
  const newest = sorted.at(-1)
  if (!newest) return null
  const day = eveningDay(newest.card.startedAtMs, timeZone)
  return { day, cards: sorted.filter((c) => eveningDay(c.card.startedAtMs, timeZone) === day) }
}

/** ein Monat der Liste: seine Abende, neueste zuerst, mit Zahl der Scheiben und der Wertungsschüsse */
export interface Month {
  /** JJJJ-MM */
  month: string
  evenings: Evening[]
  cards: number
  shots: number
}

/** die Abende nach Monat, in ihrer Folge (neueste zuerst); der Monat ist der des Abends */
export function eveningsByMonth(evenings: readonly Evening[]): Month[] {
  const months: Month[] = []
  for (const evening of evenings) {
    const month = evening.day.slice(0, 7)
    let current = months.at(-1)
    if (current?.month !== month) {
      current = { month, evenings: [], cards: 0, shots: 0 }
      months.push(current)
    }
    current.evenings.push(evening)
    current.cards += evening.rows.length
    current.shots += evening.shots
  }
  return months
}

export interface CardListContext {
  timeZone: string
  nowMs: number
  named: readonly NamedPeriod[]
  scoring: Scoring
}

/** die Listen ohne Doppelte, nach Name wie im Deutschen sortiert */
function listsOf(lists: readonly (ListOption | null | undefined)[]): ListOption[] {
  const byId = new Map<number, ListOption>()
  for (const list of lists) if (list) byId.set(list.id, { id: list.id, name: list.name })
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, "de") || a.id - b.id)
}

/** der Abend einer Scheibe; aus `period/calendar`, hier weiter exportiert */
export { eveningDay } from "../period/calendar"

export function cardListModel(
  input: readonly ListInputCard[],
  query: ListQuery,
  context: CardListContext
): CardListModel {
  const family = query.family ?? input[0]?.family ?? null
  const ofFamilyInput = input.filter((c) => c.family === family)
  const ofFamily = ofFamilyInput.map((c) => c.card)
  // eine gewählte Liste, die keine Scheibe kennt, gilt als keine (Ungültiges ist die Vorgabe, nie ein Fehler)
  const list = input.find((c) => c.list && c.list.id === query.list)?.list ?? null
  const listOf = new Map(input.map((c) => [c.card.id, c.list?.id ?? null]))
  const provenanceOf = new Map(input.map((c) => [c.card.id, c.provenance ?? "measured"]))
  const notWaiting = new Set(input.filter((c) => c.waiting === false).map((c) => c.card.id))
  const timeUnknown = new Set(input.filter((c) => c.timeUnknown).map((c) => c.card.id))
  const ofKind = ofFamily
    .filter((card) => query.kind === "all" || card.kind === query.kind)
    .sort(byStart)
  const range = query.range
    ? resolveRange(query.range, {
        ...context,
        firstMs: ofFamily.length ? Math.min(...ofFamily.map((c) => c.startedAtMs)) : null,
      })
    : null
  const shown = ofKind.filter(
    (card) =>
      (!query.flag || card.flags.includes(query.flag)) &&
      (!list || listOf.get(card.id) === list.id) &&
      (!query.provenance || (provenanceOf.get(card.id) ?? "measured") === query.provenance) &&
      (!range || inRange(card.startedAtMs, range))
  )

  const resultMetric = (scoring: Scoring) => inScoring(metricByKey("result.decimal")!, scoring)
  const other = (scoring: Scoring): Scoring => (scoring === "rings" ? "decimal" : "rings")
  const meanMetric = inScoring(metricByKey("result.decimalMean")!, context.scoring)
  // der Abstand rechnet über die Familie in der Art, auch vor dem Zeitraum, ohne Einschießen und ohne Scheiben, die
  // nicht zählen (wie die Seite eines Zeitraums)
  const deltas = deltasBefore(
    projectedValues(ofKind, metricByKey("result.decimalMean")!, context.scoring),
    new Set(shown.map((c) => c.id)),
    DELTA_WINDOW,
    // der Schnitt davor über die Schüsse der Scheiben ([[adr-034]])
    (before) => pooledValue(before, meanMetric) as number
  )

  const days = new Map<string, Evening>()
  for (const card of shown) {
    const day = eveningDay(card.startedAtMs, context.timeZone)
    // ein Training nur aus Probe hat keine Wertung der Disziplin, ein Wettkampf nur aus Probe schon
    const ofCard =
      card.scoring ?? (isProbeOnly(card) && card.kind !== "competition" ? undefined : card.official)
    const resultScoring = ofCard ?? context.scoring
    const provenance = provenanceOf.get(card.id) ?? "measured"
    // Werte wie am Ausdruck (die Wertung, bei nur Probe die Probe): so rechnet die Projektion
    const result = projected(card, resultMetric(resultScoring), resultScoring)
    const otherResult = projected(card, resultMetric(other(resultScoring)), other(resultScoring))
    const mean = projected(card, meanMetric, context.scoring)
    const delta = deltas.get(card.id) ?? null
    const reasonFor = (metric: Readonly<MetricDefinition>) =>
      REASON_TEXT[
        detailReason(
          {
            detail: card.projection.detail,
            shots: card.projection.printedShots,
            provenance,
            ...(notWaiting.has(card.id) ? { waiting: false } : {}),
          },
          metric
        )
      ]
    const value = (scoring: Scoring) => (scoring === resultScoring ? result : otherResult)
    const reasons: RowReasons = {
      ...(value("rings") === null ? { rings: reasonFor(resultMetric("rings")) } : {}),
      ...(value("decimal") === null ? { decimal: reasonFor(resultMetric("decimal")) } : {}),
      ...(mean === null ? { mean: reasonFor(meanMetric) } : {}),
      ...(delta === null
        ? {
            delta: card.excluded
              ? EXCLUDED_REASON
              : card.warmup
                ? WARMUP_REASON
                : mean === null
                  ? reasonFor(meanMetric)
                  : "keine Scheibe davor",
          }
        : {}),
      ...(card.projection.printedShots === 0 ? { shots: reasonFor(resultMetric("rings")) } : {}),
    }
    const row: ListRow = {
      id: card.id,
      startedAtMs: card.startedAtMs,
      kind: cardKind(card),
      result,
      resultScoring,
      ofCard: ofCard !== undefined,
      otherResult,
      mean,
      delta,
      shots: card.projection.printedShots,
      ...(provenance !== "measured" ? { provenance } : {}),
      ...(timeUnknown.has(card.id) ? { timeUnknown: true as const } : {}),
      ...(card.warmup ? { warmup: true as const } : {}),
      ...(card.excluded ? { excluded: true as const } : {}),
      ...(Object.keys(reasons).length ? { reasons } : {}),
    }
    const evening = days.get(day) ?? { day, rows: [], shots: 0, others: [] }
    evening.rows.push(row)
    evening.shots += row.shots
    days.set(day, evening)
  }

  // andere Familien des Abends, unabhängig von Art und Merkmal, aber nur im Zeitraum: `listOnEvening` lässt Art und
  // Merkmal fallen und behält den Zeitraum, so steht der Abend nach dem Sprung sicher in der Liste
  for (const other of input) {
    if (other.family === family) continue
    if (range && !inRange(other.card.startedAtMs, range)) continue
    const evening = days.get(eveningDay(other.card.startedAtMs, context.timeZone))
    if (!evening) continue
    const entry = evening.others.find((o) => o.family === other.family)
    if (entry) entry.count++
    else evening.others.push({ family: other.family, count: 1 })
  }

  // neueste zuerst, auch die Scheiben eines Abends (die Blöcke einer ScheibenID stehen sonst unter der älteren)
  for (const evening of days.values()) evening.rows.reverse()

  return {
    family,
    evenings: [...days.values()].sort((a, b) => (a.day < b.day ? 1 : -1)),
    // ein gewähltes Merkmal bleibt wählbar, auch wenn die Familie es nicht hat (sonst ließe es sich nicht lösen)
    flags: [
      ...new Set([...ofFamily.flatMap((c) => c.flags), ...(query.flag ? [query.flag] : [])]),
    ].sort(),
    // eine gewählte Herkunft bleibt wählbar wie ein Merkmal
    provenances: PROVENANCES.filter(
      (p) =>
        p === query.provenance ||
        ofFamily.some((card) => (provenanceOf.get(card.id) ?? "measured") === p)
    ),
    // eine gewählte Liste bleibt wählbar, auch ohne Scheibe der Familie, wie ein Merkmal
    lists: listsOf([...ofFamilyInput.map((c) => c.list), list]),
    list: list ? { id: list.id, name: list.name } : null,
    cards: shown.length,
    scoring: context.scoring,
    digits: {
      result: { decimal: resultMetric("decimal").decimals, rings: resultMetric("rings").decimals },
      mean: meanMetric.decimals,
    },
    range,
  }
}
