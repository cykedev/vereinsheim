"use client"

import { inScoring, metricByKey, type Scoring } from "@vereinsheim/shot-core/metrics"
import type { MarkShot } from "@vereinsheim/shot-core/projection"
import type { TargetImage } from "@vereinsheim/shot-core/targets"
import { formatWeekdayDay, zonedDayStartMs } from "@vereinsheim/lib/format"
import { cn } from "@vereinsheim/lib/utils"
import { Target } from "lucide-react"
import type { ReactNode } from "react"

import { quietProvenance } from "../detail"
import { formatValue } from "../format"
import { cardTime } from "../readout/cardMeta"
import { HelpButton } from "../help/HelpButton"
import { KIND_TEXT } from "../list/KindMark"
import { RouteLink } from "../nav/RouteLink"
import type { CardRoute, ListRoute } from "../nav/routes"
import { MiniTarget } from "../target/MiniTarget"
import { EXCLUDED_REASON, EXCLUDED_WORD } from "../period/excluded"
import { basisLine } from "../period/basis"
import { FormStrip } from "./FormStrip"
import type { EveningBlock as EveningBlockModel } from "./model"
import { eveningReferenceText, eveningSentence, formLegend } from "./sentence"

/** Stellen des Ergebnisses in einer Wertung, aus der Kennzahl */
const digits = (scoring: Scoring) => inScoring(metricByKey("result.decimal")!, scoring).decimals
const other = (scoring: Scoring): Scoring => (scoring === "rings" ? "decimal" : "rings")
/** die Wertung des Blocks an der großen Zahl: Blöcke verschiedener Familien können verschieden rechnen */
const SCORING_IN: Readonly<Record<Scoring, string>> = {
  decimal: "in Zehnteln",
  rings: "in ganzen Ringen",
}

/** der Link zu den neuen Rekorden im Fortschritt: nach einer Liste „Noch … weitere“, allein „… neue“ */
const moreRecordsText = (listed: boolean, more: number) =>
  listed
    ? more === 1
      ? "Noch 1 weiterer Rekord im Fortschritt ›"
      : `Noch ${more} weitere Rekorde im Fortschritt ›`
    : more === 1
      ? "1 neuer Rekord im Fortschritt ›"
      : `${more} neue Rekorde im Fortschritt ›`

export interface EveningBlockProps {
  block: EveningBlockModel
  familyLabel: string
  /** die Lagen nach Id, für die kleinen Scheiben (`markShots(cardMarks(…))`); ohne Eintrag bleibt der Platz leer */
  marks: ReadonlyMap<string, readonly MarkShot[]>
  /** das Scheibenbild der Familie */
  target: TargetImage
  timeZone: string
  /** die Adresse einer Scheibe von Start (`openCard({ page: "start" }, …)`); sie öffnet in ihrer Wertung */
  cardRoute: (id: string) => CardRoute
  /** die Adresse der Scheibe eines Rekords, in der Wertung, in der der Rekord steht (die des Blocks) */
  recordRoute: (id: string, scoring: Scoring) => CardRoute
  /** die Liste dieser Familie mit dem Abend als Anker */
  listRoute: ListRoute
  /**
   * die Wertung der Familie als Chip in Worten (`ScoringChip`): schmal in einer eigenen Zeile links unter der großen Zahl,
   * breit rechts daneben
   */
  actions?: ReactNode
  /** ein Hinweis unten, etwa ein Fehler beim Speichern */
  notice?: ReactNode
  /** eine Zeile eines anderen Teils der App neben dem Weg in die Liste (das Tagebuch) */
  extra?: ReactNode
  /** öffnet die Erklärung „Grundlage und Herkunft“ an der Grundlage des Abends; ohne kein „?“ */
  onHelp?: (id: string) => void
  className?: string
}

/**
 * Der letzte Abend einer Familie auf Start: der Satz, Tag und Umfang,
 * der Ø je Schuss des Abends groß mit dem Abstand zum Schnitt, der Streifen im Formband, die Scheiben als Kacheln,
 * neue Rekorde und der Weg in die Liste. Weder die Seite einer Scheibe noch die Liste: die Details liegen einen
 * Tipp weiter.
 */
export function EveningBlock({
  block,
  familyLabel,
  marks,
  target,
  timeZone,
  cardRoute,
  recordRoute,
  listRoute,
  actions,
  notice,
  extra,
  onHelp,
  className,
}: EveningBlockProps) {
  const titleId = `evening-${block.family}`
  const metaId = `evening-${block.family}-meta`
  const date = formatWeekdayDay(
    new Date(zonedDayStartMs(block.day, timeZone) + 12 * 3_600_000),
    timeZone
  )
  const count = block.rows.length
  const sentence = eveningSentence(block, familyLabel)
  const reference = eveningReferenceText(block)
  // die Herkunft einer Scheibe des Abends leise, wie in der Liste
  const provenanceOf = (id: string) =>
    quietProvenance(block.rows.find((row) => row.id === id)?.provenance)
  const legend = formLegend(block)
  return (
    <section
      data-evening-block={block.family}
      aria-labelledby={`${titleId} ${metaId}`}
      className={cn(
        "@container grid gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5",
        className
      )}
    >
      {/* die Disziplin als Überschrift oben: bei einem Mischabend unterscheiden sich die Blöcke auf einen Blick;
          Symbol der Disziplinen wie conventions §4 */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2
          id={titleId}
          className="inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight"
        >
          <Target aria-hidden="true" className="size-[18px] shrink-0 self-center text-primary" />
          {familyLabel}
        </h2>
        <p id={metaId} className="text-[13px] text-muted-foreground tabular-nums">
          {`${date} · ${count} ${count === 1 ? "Scheibe" : "Scheiben"} · ${block.shots} Schuss`}
        </p>
      </div>
      {sentence && (
        <p
          data-evening-sentence
          className="font-display text-[1.45rem] leading-tight font-bold tracking-tight text-balance"
        >
          {sentence}
        </p>
      )}
      <div className="grid gap-1">
        {/* nach der Breite des Blocks, nie nach dem Inhalt: Bräche die Zeile von selbst um, spränge der Chip beim
            Umstellen zwischen „Zehntel“ und „Ganze“ in die nächste Zeile und zurück. Ab 25rem oben rechts an der Zahl,
            dieselbe Schwelle wie an der Scheibe (`ResultHead`) */}
        <div className="grid items-center gap-x-3 gap-y-2 @min-[25rem]:grid-cols-[minmax(0,1fr)_auto]">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span
              data-evening-mean
              className="font-display text-[2.6rem] leading-none font-bold tracking-tight tabular-nums"
            >
              {block.mean === null ? "–" : formatValue(block.mean, 2)}
            </span>
            {/* mit Chip nennt der Chip die Wertung, ohne der Text */}
            <span className="text-[14px] text-muted-foreground">
              {actions ? "Ø je Schuss" : `Ø je Schuss ${SCORING_IN[block.scoring]}`}
            </span>
          </p>
          {actions && (
            <div
              data-evening-actions
              className="flex items-center gap-1.5 justify-self-start @min-[25rem]:self-start @min-[25rem]:justify-self-end"
            >
              {actions}
            </div>
          )}
        </div>
        {reference && (
          <p data-evening-reference className="text-[14px] text-foreground-2 tabular-nums">
            {reference}
          </p>
        )}
        {/* an der Stelle des Bezugs: kein Ø, weil keine Scheibe des Abends zählt */}
        {block.excluded && (
          <p data-evening-excluded className="text-[14px] text-muted-foreground">
            {EXCLUDED_REASON}
          </p>
        )}
        {block.basis && (
          <p
            data-evening-basis
            className="flex items-center gap-1.5 text-[13px] text-muted-foreground"
          >
            {basisLine(block.basis)}
            {onHelp && (
              <HelpButton
                label="Grundlage und Herkunft"
                helpId="grundlage"
                onClick={() => onHelp("grundlage")}
              />
            )}
          </p>
        )}
        {/* der Hinweis zum Chip gleich darunter, nicht am Ende des Blocks */}
        {notice}
      </div>
      <div className="grid gap-1.5">
        <FormStrip strip={block.strip} band={block.band} dateLabel={date} />
        {/* was der Verlauf zeigt, nur was zu sehen ist; die Rechnung steht im Blatt „?“ */}
        {legend && (
          <p data-form-legend className="text-[13px] text-muted-foreground">
            {legend}
          </p>
        )}
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-2">
        {block.rows.map((row) => {
          const placed = marks.get(row.id) ?? []
          const time = cardTime(row.startedAtMs, timeZone, row.timeUnknown)
          // die Wertung beim Namen: vorn die der Scheibe (ohne sie die amtliche), daneben die andere
          const name = (scoring: typeof row.resultScoring) =>
            scoring === "rings" ? "ganze Ringe" : "Zehntel"
          const result =
            row.result === null ? "–" : formatValue(row.result, digits(row.resultScoring))
          const second =
            row.otherResult === null
              ? null
              : `${formatValue(row.otherResult, digits(other(row.resultScoring)))} ${name(other(row.resultScoring))}`
          const reason = row.result === null ? (row.reasons?.[row.resultScoring] ?? null) : null
          const provenance = quietProvenance(row.provenance)
          return (
            // zwei Zeilen, die alle Kacheln einer Reihe teilen (Subgrid): Uhrzeit und Art, darunter das Ergebnis. Bricht
            // in einer Kachel ein Text um, rücken die Zeilen der anderen mit, die Ergebnisse stehen auf einer Linie
            <li key={row.id} className="row-span-2 grid grid-rows-subgrid">
              <RouteLink
                route={cardRoute(row.id)}
                data-start-card={row.id}
                aria-label={`Scheibe${time ? ` um ${time}` : ""}, ${KIND_TEXT[row.kind]}${row.excluded ? `, ${EXCLUDED_WORD}` : row.warmup ? ", Einschießen, zählt nicht" : ""}${provenance ? `, ${provenance}` : ""}, Ergebnis ${result}${row.result === null ? (reason ? ` (${reason})` : "") : ` ${name(row.resultScoring)}`}${second ? `, ${second}` : ""}`}
                className="row-span-2 grid grid-cols-[auto_minmax(0,1fr)] grid-rows-subgrid gap-x-3 gap-y-0.5 rounded-xl border border-line-strong p-2 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"
              >
                {/* ohne Lagen je Schuss die Scheibe leise, ohne Mitte wie die kleinen Scheiben gemessener Scheiben */}
                <MiniTarget
                  target={target}
                  shots={placed}
                  placeholder={!placed.length}
                  className="row-span-2 size-14 self-start"
                />
                <span data-start-meta className="text-[13px] text-muted-foreground">
                  {[
                    time,
                    KIND_TEXT[row.kind],
                    row.excluded ? EXCLUDED_WORD : row.warmup ? "Einschießen" : null,
                    provenance,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {/* umbrechen nur zwischen den Wertungen, jede bleibt beisammen (kein „ganze / Ringe“); ein Grund bricht um */}
                <span
                  data-start-result
                  className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums"
                >
                  <span className="whitespace-nowrap">
                    <span data-result className="text-[17px] font-semibold">
                      {result}
                    </span>
                    {row.result !== null && (
                      <span className="text-[13px] text-muted-foreground">
                        {` ${name(row.resultScoring)}`}
                      </span>
                    )}
                  </span>
                  {/* der Grund darf umbrechen: in einer schmalen Kachel liefe „wartet auf die Anlage“ sonst hinaus */}
                  {reason && (
                    <span data-result-reason className="min-w-0 text-[13px] text-muted-foreground">
                      {reason}
                    </span>
                  )}
                  {second && (
                    <span
                      data-other-result
                      className="text-xs whitespace-nowrap text-muted-foreground"
                    >
                      {`· ${second}`}
                    </span>
                  )}
                </span>
              </RouteLink>
            </li>
          )
        })}
      </ul>
      {/* neue Rekorde der üblichen Schusszahl; liegen neue nur bei anderer Schusszahl, steht nur der Link */}
      {(block.records.length > 0 || block.moreRecords > 0) && (
        <div data-new-records className="grid gap-1.5">
          {block.records.length > 0 && (
            <>
              <h3 className="text-[13px] font-semibold">Neue Rekorde</h3>
              <ul className="grid gap-1 text-[13px]">
                {block.records.map((row) => (
                  <li key={row.key} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 text-foreground-2">
                      {`${row.label}: `}
                      <span className="font-semibold text-foreground tabular-nums">
                        {row.value}
                      </span>
                      {provenanceOf(row.record.cardId) && (
                        <span className="text-muted-foreground">{` · ${provenanceOf(row.record.cardId)}`}</span>
                      )}
                    </span>
                    <RouteLink
                      route={recordRoute(row.record.cardId, block.scoring)}
                      aria-label={`${row.label}: ${row.value} zeigen`}
                      className="shrink-0 font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      zeigen
                    </RouteLink>
                  </li>
                ))}
              </ul>
            </>
          )}
          {block.moreRecords > 0 && (
            <RouteLink
              route={block.recordsRoute}
              data-more-records
              className="justify-self-start text-[13px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {moreRecordsText(block.records.length > 0, block.moreRecords)}
            </RouteLink>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <RouteLink
          route={listRoute}
          data-evening-list-link
          className="text-[13px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          Abend in Scheiben ›
        </RouteLink>
        {extra}
      </div>
    </section>
  )
}
