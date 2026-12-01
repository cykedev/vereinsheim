"use client"

import type { Scoring } from "@vereinsheim/shot-core/metrics"
import { formatDateOnly } from "@vereinsheim/lib/format"
import { cn } from "@vereinsheim/lib/utils"

import { quietProvenance } from "../detail"
import { AnalysisCard, Note } from "../analysis/parts"
import type { PeriodModel } from "./model"
import { useHelpTexts } from "../help/HelpTexts"
import { usePeriodWords } from "./PeriodWords"
import { othersSummary, recordRows, splitRecords, usualHeading, type RecordRow } from "./records"

/** die Zeilen der Rekorde; liegen in `./records` (rein, ohne React), hier weiter für bestehende Aufrufer */
export { recordRows, type RecordRow } from "./records"

export interface PeriodInsightsProps {
  model: Pick<PeriodModel, "records" | "cards" | "usual" | "newRecords"> &
    Partial<Pick<PeriodModel, "recordProvenance">>
  scoring: Scoring
  timeZone: string
  explain: boolean
  onHelp?: (id: string) => void
  /** ein Rekord wählt seine Scheibe, wenn sie im Zeitraum liegt */
  onChoose?: (id: string) => void
  /** die gewählte Scheibe des Zeitraums: ihre Rekorde sind markiert und sagen „gezeigt“ */
  chosen?: string | null
  className?: string
}

/**
 * Analyse über den Zeitraum: die Rekorde (R1–R8, R10, R11, in der Wertung und Art der Seite, über alle Scheiben der
 * Familie). Eine Karte „Gegen deinen Schnitt“ gibt es nicht: Den Abstand zum Schnitt der fünf davor sagt die Ablesung.
 */
export function PeriodInsights({ className, ...props }: PeriodInsightsProps) {
  const words = usePeriodWords()
  return (
    <section aria-label="Analyse" className={cn("@container grid gap-4", className)}>
      <div className="grid min-w-0 gap-1">
        <h2 className="font-display text-xl font-bold tracking-tight">Was der Zeitraum zeigt</h2>
        <p className="text-[13px] text-muted-foreground">{`Analyse über die ${words.many}`}</p>
      </div>
      <RecordsCard {...props} />
    </section>
  )
}

/**
 * Die Karte „Rekorde“ allein: in `PeriodInsights` und im Reiter „Ergebnis“ der Analyse über den Zeitraum.
 *
 * Vier Gruppen nach dem, was ein Rekord sagt (`RECORD_GROUPS`). Oben stehen die Rekorde der üblichen Schusszahl und die
 * ohne Schusszahl, mit kurzer Bezeichnung, denn die Schusszahl nennt der Kopf der Karte. Alle anderen liegen zugeklappt
 * unter „Andere Schusszahlen“ mit voller Bezeichnung. Jeder Rekord steht einmal.
 *
 * Ein Rekord aus dem Zeitraum trägt „neu“ (ein Punkt in Gold, das Wort daneben), aber nur, wenn es auch Rekorde von
 * davor gibt: Liegt jeder im Zeitraum (etwa „Alles“), unterscheidet die Marke nichts.
 *
 * Die ganze Zeile ist der Knopf, mit Linien dazwischen wie in der Liste der Scheiben: Ein „zeigen“ allein am rechten
 * Rand ließ nicht erkennen, zu welchem Rekord es gehört. Die Rekorde der gewählten Scheibe sind markiert.
 */
export function RecordsCard({
  model,
  scoring,
  timeZone,
  explain,
  onHelp,
  onChoose,
  chosen = null,
}: Omit<PeriodInsightsProps, "className">) {
  const inPeriod = new Set(model.cards.map((c) => c.id))
  const date = (ms: number) => formatDateOnly(new Date(ms), timeZone)
  const words = usePeriodWords()
  const texts = useHelpTexts()
  const rows = recordRows(model.records, scoring, words)
  const { groups, others } = splitRecords(rows, model.usual)
  // die Herkunft leise wie in der Liste, nie „gemessen“
  const provenanceOf = (id: string) => quietProvenance(model.recordProvenance?.[id])
  const here = (r: RecordRow) => inPeriod.has(r.record.cardId)
  const marking = rows.some((r) => !here(r))
  // „neu“ nur, wenn der Rekord einen früheren ablöst (`PeriodModel.newRecords`)
  const replaced = new Set(model.newRecords)
  const isNew = (r: RecordRow) => replaced.has(r.key)
  const row = (r: RecordRow, name: string) => {
    const shown = r.record.cardId === chosen
    const text = (
      <span className="min-w-0">
        <span className="text-muted-foreground">{`${name}: `}</span>
        <span className="font-semibold tabular-nums">{r.value}</span>
        {isNew(r) && (
          <span data-new className="ml-2 inline-flex items-baseline gap-1 text-foreground-2">
            <span aria-hidden="true" className="size-1.5 self-center rounded-full bg-gold" />
            neu
          </span>
        )}
        <span className="text-muted-foreground">
          {` · ${date(r.record.atMs)}${r.record.detail ? ` · ${r.record.detail}` : ""}`}
          {provenanceOf(r.record.cardId) && ` · ${provenanceOf(r.record.cardId)}`}
        </span>
      </span>
    )
    const line = "grid w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 px-2 py-1.5"
    return (
      <li
        key={r.key}
        data-record={r.key}
        data-record-card={r.record.cardId}
        data-record-new={isNew(r) || undefined}
      >
        {here(r) && onChoose ? (
          <button
            type="button"
            // kein `aria-pressed`: ein zweiter Klick nimmt die Wahl nicht zurück, er springt nur (wie `pick` in der Liste)
            aria-current={shown ? "true" : undefined}
            onClick={() => onChoose(r.record.cardId)}
            className={cn(
              line,
              "cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-ring",
              shown ? "bg-accent-wash" : "hover:bg-surface-2"
            )}
          >
            {text}
            <span
              className={cn(
                "text-[12.5px] font-semibold",
                shown ? "text-foreground-2" : "text-primary"
              )}
            >
              {shown ? "gezeigt" : "zeigen"}
            </span>
          </button>
        ) : (
          <div className={line}>
            {text}
            {here(r) ? (
              <span />
            ) : (
              <span title="außerhalb des Zeitraums" className="text-[12.5px] text-muted-foreground">
                außerhalb<span className="sr-only"> des Zeitraums</span>
              </span>
            )}
          </div>
        )}
      </li>
    )
  }
  // Linien zwischen den Rekorden; die Zeilen reichen um ihren Innenabstand über den Rand, der Text bleibt bündig
  const list = "-mx-2 grid divide-y divide-border text-[13px]"
  return (
    <AnalysisCard
      help="rekorde"
      texts={texts}
      tag={usualHeading(model.usual, words) ?? undefined}
      explain={explain}
      onHelp={onHelp}
    >
      {rows.length ? (
        <>
          {marking && !rows.some(isNew) && <Note>Im Zeitraum kein neuer Rekord.</Note>}
          {/* nebeneinander, sobald zwei Gruppen Platz haben: am Desktop steht die Karte allein in voller Breite */}
          <div className="@container">
            <div className="grid gap-x-8 gap-y-4 @min-[52rem]:grid-cols-2">
              {groups.map(({ group, rows: top }) => (
                // ohne Namen keine Landmarke: vier je Karte wären zu viele; die Überschrift trägt die Gruppe
                <section
                  key={group.key}
                  data-record-group={group.key}
                  className="grid content-start gap-1"
                >
                  <h4 className="flex flex-wrap items-baseline gap-x-2 text-[13px] font-normal">
                    <span className="font-semibold">{group.title}</span>
                    <span className="text-muted-foreground">{group.lead}</span>
                  </h4>
                  <ul className={list}>{top.map((r) => row(r, r.short))}</ul>
                </section>
              ))}
            </div>
          </div>
          {/* aufgeklappt, wenn darin ein neuer liegt: Der Link „… neue Rekorde im Fortschritt“ auf Start führt hierher */}
          {others.length > 0 && (
            <details data-other-records open={others.some(isNew)}>
              <summary className="cursor-pointer text-[13px] font-semibold text-primary">
                {othersSummary(others)}
              </summary>
              <ul className={cn(list, "mt-2")}>{others.map((r) => row(r, r.label))}</ul>
            </details>
          )}
        </>
      ) : (
        <Note>{words.noRecords}</Note>
      )}
    </AnalysisCard>
  )
}
