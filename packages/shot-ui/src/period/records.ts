// Zeilen der Rekorde R1–R8, R10, R11: Bezeichnung und Wert in der Wertung, rein, ohne React, damit Modelle wie das von
// Start sie nutzen können, ohne eine Client-Komponente zu laden. In ganzen Worten, gezeigt als „Bezeichnung: Wert“, etwa
// „Meiste 10,9 auf einer Scheibe zu 20 Schuss: 1“. Jede Bezeichnung sagt, ob eine Scheibe oder eine Serie gemeint ist,
// denn „10 Schuss“ allein passt auf eine Scheibe zu zehn und auf eine Serie zu zehn. Die Rekorde stehen in vier Gruppen
// (`RECORD_GROUPS`), oben die der üblichen Schusszahl (`splitRecords`).

import type { RecordRef, UsualShots } from "@vereinsheim/shot-core/analysis"
import type { Scoring } from "@vereinsheim/shot-core/metrics"

import { formatValue, ringsText } from "../format"
import type { PeriodModel } from "./model"
import { CARD_WORDS, type PeriodWords } from "./words"

/** so viele neue Rekorde stehen je Abend auf Start */
export const NEW_RECORDS = 5

export type RecordGroupKey = "result" | "precision" | "tens" | "consistency"

export interface RecordGroup {
  key: RecordGroupKey
  title: string
  /** was die Gruppe sagt, ein Satz unter dem Titel */
  lead: string
  /** die Rekorde der Gruppe nach ihrem Schlüssel ohne Schusszahl, in der Folge der Zeilen */
  records: readonly string[]
}

/** die vier Gruppen der Rekorde in ihrer Folge: was sie über das Schießen sagen, nicht ihre Nummer im Katalog */
export const RECORD_GROUPS: readonly RecordGroup[] = [
  { key: "result", title: "Ergebnis", lead: "Wie hoch du kommst.", records: ["R1", "R2", "R8"] },
  {
    key: "precision",
    title: "Präzision",
    lead: "Wie eng die Gruppe wird.",
    records: ["R4", "R4s", "R3"],
  },
  {
    key: "tens",
    title: "Zehner",
    lead: "Wie oft du die Mitte triffst.",
    records: ["R6z", "R6i", "R6zs", "R6is", "R5", "R7"],
  },
  {
    key: "consistency",
    title: "Konstanz",
    lead: "Wie gleichmäßig du schießt, nicht wie hoch.",
    records: ["R7n", "R10", "R11"],
  },
]

export interface RecordRow {
  key: string
  /** die volle Bezeichnung, die für sich steht: „Bestes Ergebnis, Scheibe zu 40 Schuss“ */
  label: string
  /**
   * die Bezeichnung unter dem Kopf „Scheiben zu 40 Schuss“: ohne die Schusszahl der Scheibe („Beste Scheibe“). Eine
   * Serie behält ihre Länge, die sagt der Kopf nicht
   */
  short: string
  value: string
  record: RecordRef
  group: RecordGroupKey
  /** wofür die Schusszahl gilt: die ganze Scheibe oder eine Serie; null bei einem Rekord ohne Schusszahl */
  per: "card" | "series" | null
  /** Schusszahl der Scheibe oder Länge der Serie (`per`); null bei einem Rekord ohne Schusszahl */
  shots: number | null
}

/**
 * Neue Rekorde sind die, die einen früheren ablösen: Ihr Halter liegt im gezeigten Abschnitt (`isHere`, ein Abend oder
 * ein Zeitraum), und vor ihm gab es schon einen Rekord derselben Art und Schusszahl (`earlier`, die Zeilen aus den
 * Scheiben davor). Der erste Rekord einer Schusszahl ist kein neuer: Er hat nichts abgelöst.
 */
export function replacedRecordKeys(
  rows: readonly RecordRow[],
  earlier: readonly RecordRow[],
  isHere: (cardId: string) => boolean
): Set<string> {
  const before = new Set(earlier.map((row) => row.key))
  return new Set(
    rows.filter((row) => isHere(row.record.cardId) && before.has(row.key)).map((row) => row.key)
  )
}

/** die Zeilen der Rekorde R1–R8, R10, R11 in der Folge der Gruppen, je Rekord nach Schusszahl */
export function recordRows(
  records: PeriodModel["records"],
  scoring: Scoring,
  words: PeriodWords = CARD_WORDS
): RecordRow[] {
  const ringDigits = scoring === "rings" ? 0 : 1
  type Line = Omit<RecordRow, "group">
  const perKey = (
    table: Readonly<Record<number, RecordRef>>,
    prefix: string,
    per: "card" | "series",
    label: (k: number) => string,
    short: (k: number) => string,
    value: (r: RecordRef) => string
  ): [string, Line[]] => [
    prefix,
    Object.keys(table)
      .map(Number)
      .sort((a, b) => a - b)
      .map((k) => ({
        key: `${prefix}:${k}`,
        label: label(k),
        short: short(k),
        value: value(table[k]),
        record: table[k],
        per,
        shots: k,
      })),
  ]
  const one = (
    record: RecordRef | null,
    key: string,
    label: string,
    value: (r: RecordRef) => string
  ): [string, Line[]] => [
    key,
    record
      ? [{ key, label, short: label, value: value(record), record, per: null, shots: null }]
      : [],
  ]
  const rings = (r: RecordRef) => ringsText(r.value, ringDigits)
  const count = (r: RecordRef) => String(r.value)
  const shots = (r: RecordRef) => `${r.value} Schuss`
  const circle = (r: RecordRef) => `${formatValue(r.value, 1)} mm Streukreis`
  const card = (k: number) => `${words.one} zu ${k} Schuss`
  const series = (k: number) => `Serie zu ${k} Schuss`
  /** eine Zeile je Schusszahl der Scheibe: voll mit „…, Scheibe zu 40 Schuss“ oder „… Scheibe zu 40 Schuss“ */
  const perCard = (
    table: Readonly<Record<number, RecordRef>>,
    prefix: string,
    short: string,
    label: (k: number) => string,
    value: (r: RecordRef) => string
  ) => perKey(table, prefix, "card", label, () => short, value)
  /** eine Zeile je Länge der Serie: Die Länge steht auch in der kurzen Bezeichnung */
  const perSeries = (
    table: Readonly<Record<number, RecordRef>>,
    prefix: string,
    label: (k: number) => string,
    value: (r: RecordRef) => string
  ) => perKey(table, prefix, "series", label, label, value)
  const byPrefix = new Map<string, Line[]>([
    perCard(
      records.bestCard,
      "R1",
      `Beste ${words.one}`,
      (k) => `Bestes Ergebnis, ${card(k)}`,
      rings
    ),
    perSeries(records.bestSeries, "R2", (k) => `Beste ${series(k)}`, rings),
    one(records.bestTeiler, "R3", "Bester Teiler", (r) => formatValue(r.value, 1)),
    one(records.tightestSeries, "R4s", `Engste ${series(10)}`, circle),
    perCard(records.tightestCard, "R4", `Engste ${words.one}`, (k) => `Engste ${card(k)}`, circle),
    perCard(
      records.mostPerfect,
      "R5",
      `Meiste 10,9 auf einer ${words.one}`,
      (k) => `Meiste 10,9 auf einer ${card(k)}`,
      count
    ),
    perCard(
      records.mostTens,
      "R6z",
      `Meiste Zehner auf einer ${words.one}`,
      (k) => `Meiste Zehner auf einer ${card(k)}`,
      count
    ),
    perSeries(records.mostTensSeries, "R6zs", (k) => `Meiste Zehner in einer ${series(k)}`, count),
    perCard(
      records.mostInnerTens,
      "R6i",
      `Meiste Innenzehner auf einer ${words.one}`,
      (k) => `Meiste Innenzehner auf einer ${card(k)}`,
      count
    ),
    perSeries(
      records.mostInnerTensSeries,
      "R6is",
      (k) => `Meiste Innenzehner in einer ${series(k)}`,
      count
    ),
    one(records.longestTenRun, "R7", "Längste Zehnerfolge", shots),
    one(records.longestNineRun, "R7n", "Längste Folge ohne Schuss unter 9", shots),
    one(records.bestForm, "R8", `Beste Form (Ø über 5 ${words.many})`, (r) =>
      formatValue(r.value, 2)
    ),
    perCard(
      records.bestWeakestShot,
      "R10",
      "Bester schwächster Schuss",
      (k) => `Bester schwächster Schuss, ${card(k)}`,
      rings
    ),
    perCard(
      records.smallestSeriesSpan,
      "R11",
      "Kleinste Spanne der Serien",
      (k) => `Kleinste Spanne der Serien, ${card(k)}`,
      rings
    ),
  ])
  return RECORD_GROUPS.flatMap((group) =>
    group.records.flatMap((prefix) =>
      (byPrefix.get(prefix) ?? []).map((line) => ({ ...line, group: group.key }))
    )
  )
}

/**
 * steht der Rekord oben? Ein Rekord ohne Schusszahl immer, einer je Schusszahl nur bei der üblichen der Scheibe, einer
 * je Serie nur bei der üblichen Serienlänge
 */
export const isUsualRecord = (row: Pick<RecordRow, "per" | "shots">, usual: UsualShots): boolean =>
  row.per === null || row.shots === (row.per === "card" ? usual.shots : usual.series)

export interface RecordSplit {
  /** je Gruppe mit mindestens einem Rekord die Rekorde der üblichen Schusszahl und die ohne Schusszahl */
  groups: { group: RecordGroup; rows: RecordRow[] }[]
  /** alle anderen, in der Folge der Gruppen */
  others: RecordRow[]
}

/** die Zeilen geteilt in die vier Gruppen (oben) und die Rekorde anderer Schusszahlen (zugeklappt darunter) */
export function splitRecords(rows: readonly RecordRow[], usual: UsualShots): RecordSplit {
  const top = rows.filter((row) => isUsualRecord(row, usual))
  return {
    groups: RECORD_GROUPS.map((group) => ({
      group,
      rows: top.filter((row) => row.group === group.key),
    })).filter(({ rows }) => rows.length > 0),
    others: rows.filter((row) => !isUsualRecord(row, usual)),
  }
}

/** Kopf über den Rekorden: „Scheiben zu 40 Schuss“; null ohne übliche Schusszahl */
export const usualHeading = (usual: UsualShots, words: PeriodWords = CARD_WORDS): string | null =>
  usual.shots === null ? null : `${words.many} zu ${usual.shots} Schuss`

/**
 * der Name der zugeklappten Liste: „Andere Schusszahlen (20 Schuss: 6 Rekorde, Serien zu 5 Schuss: 1 Rekord)“; Scheiben
 * vor Serien, je nach Schusszahl. Eine Serie heißt beim Namen, denn „5 Schuss“ allein läse sich als Scheibe zu fünf
 */
export function othersSummary(others: readonly Pick<RecordRow, "per" | "shots">[]): string {
  const counts = new Map<string, { per: "card" | "series"; shots: number; n: number }>()
  for (const { per, shots } of others) {
    if (per === null || shots === null) continue
    const key = `${per}:${shots}`
    const entry = counts.get(key) ?? { per, shots, n: 0 }
    counts.set(key, { ...entry, n: entry.n + 1 })
  }
  const parts = [...counts.values()]
    .sort((a, b) => (a.per === b.per ? a.shots - b.shots : a.per === "card" ? -1 : 1))
    .map(
      ({ per, shots, n }) =>
        `${per === "series" ? "Serien zu " : ""}${shots} Schuss: ${n} ${n === 1 ? "Rekord" : "Rekorde"}`
    )
  return `Andere Schusszahlen (${parts.join(", ")})`
}
