"use client"

import type { Scoring } from "@vereinsheim/shot-core/metrics"
import type { MarkShot } from "@vereinsheim/shot-core/projection"
import type { TargetImage } from "@vereinsheim/shot-core/targets"
import {
  formatMonthYear,
  formatWeekdayDate,
  formatWeekdayDay,
  zonedDayStartMs,
} from "@vereinsheim/lib/format"
import { cn } from "@vereinsheim/lib/utils"

import { Dash } from "../Dash"
import { cardTime, TIME_UNKNOWN } from "../readout/cardMeta"
import { quietProvenance } from "../detail"
import { formatSigned, formatValue } from "../format"
import { EXCLUDED_WORD } from "../period/excluded"
import { JUMP_BAR } from "@vereinsheim/ui/design2/bar"
import { RouteLink, shouldIntercept, useRouteNavigate } from "../nav/RouteLink"
import type { CardRoute, ListRoute } from "../nav/routes"
import { MiniTarget } from "../target/MiniTarget"
import { eveningsByMonth, type CardListModel, type ListRow } from "./evenings"
import { KIND_TEXT, KindMark, narrowWord } from "./KindMark"

/** die Wertung im Namen der Zeile */
const SCORING_IN: Readonly<Record<Scoring, string>> = {
  decimal: "in Zehnteln",
  rings: "in ganzen Ringen",
}

/** auf dem Telefon ohne Uhrzeit, Abstand und Schusszahl; ab 32rem Breite der Liste (Container) mit */
const WIDE = "hidden @min-[32rem]:table-cell"
// am Telefon enger: zwei Spalten für die Wertungen brauchen den Platz; ab 32rem breiter
const CELL = "px-1 py-2 @min-[32rem]:px-2"

/** Mittag des Tages: das Datum eines Abends, unabhängig von der Zeitumstellung */
const noonOf = (day: string, timeZone: string) =>
  new Date(zonedDayStartMs(day, timeZone) + 12 * 3_600_000)

export interface EveningListProps {
  model: CardListModel
  /**
   * die Lagen nach Id, für die kleinen Scheiben (`markShots(cardMarks(…))`: wie am Ausdruck, nur mit Lage); ohne
   * Eintrag bleibt der Platz leer
   */
  marks: ReadonlyMap<string, readonly MarkShot[]>
  /** das Scheibenbild der Familie */
  target: TargetImage
  /** Namen der Familien für den Hinweis auf andere Familien des Abends */
  families: readonly { value: string; label: string }[]
  timeZone: string
  /** die Adresse einer Scheibe aus dieser Liste (`openCard` mit der Liste als Herkunft); die ganze Zeile führt hin */
  cardRoute: (id: string) => CardRoute
  /** die Liste einer anderen Familie an diesem Abend (`listOnEvening`) */
  otherFamilyRoute: (family: string, day: string) => ListRoute
  /** der Abend, zu dem man kam (Anker): seine Zeilen sind markiert */
  evening?: string | null
  /** die Scheibe, von der man kam (`pick`): ihre Zeile ist markiert und `aria-current` */
  pick?: string | null
  /**
   * kurz bevor eine Zeile ihre Scheibe öffnet (Klick auf Zeile oder kleine Scheibe, ohne Strg und Co.): Die App schreibt
   * damit `pick` in die Adresse der Liste, dann markiert auch das Zurück des Browsers die Scheibe, von der man kommt
   */
  onOpen?: (id: string) => void
  className?: string
}

/**
 * Scheiben-Liste nach Abend, im Stil der Liste eines Zeitraums: je Monat eine Karte mit Kopf und
 * einer Tabelle, je Abend eine Gruppe von Zeilen (das Datum steht einmal, die Scheiben in zeitlicher Folge), dazu
 * der Hinweis auf andere Familien des Abends. Die Gruppe trägt den ISO-Tag als Anker. Die ganze Zeile öffnet die
 * Scheibe; ihr Knopf ist die kleine Scheibe und trägt die Werte der Zeile als Namen.
 */
/**
 * Wochentag und Datum des Abends („Di 31.03.“): unter 32rem Breite des Bereichs in zwei Zeilen, in jedem Monat gleich.
 * Sonst trüge das breiteste Datum die Spalte, und die Tabelle liefe bei 360 px in ihrer Karte über
 */
function EveningDate({ day, timeZone }: { day: string; timeZone: string }) {
  const text = formatWeekdayDay(noonOf(day, timeZone), timeZone)
  // `formatWeekdayDay` setzt ein Leerzeichen zwischen Wochentag und Datum
  const gap = text.indexOf(" ")
  return (
    <>
      {text.slice(0, gap)}{" "}
      <span data-evening-date className="block @min-[32rem]:inline">
        {text.slice(gap + 1)}
      </span>
    </>
  )
}

export function EveningList({
  model,
  marks,
  target,
  families,
  timeZone,
  cardRoute,
  otherFamilyRoute,
  evening: markedEvening = null,
  pick = null,
  onOpen,
  className,
}: EveningListProps) {
  const go = useRouteNavigate()
  if (!model.evenings.length) {
    return (
      <p className={cn("text-[13px] text-muted-foreground", className)}>
        Keine Scheiben für diese Filter.
      </p>
    )
  }
  const nameOf = (family: string) => families.find((f) => f.value === family)?.label ?? family
  const { digits } = model
  const otherScoring = (row: ListRow): Scoring =>
    row.resultScoring === "rings" ? "decimal" : "rings"
  const resultText = (value: number | null, scoring: Scoring) =>
    value === null ? "–" : formatValue(value, digits.result[scoring])
  const resultReason = (row: ListRow) => row.reasons?.[row.resultScoring]
  const rowName = (row: ListRow, day: string, time: string | null) =>
    [
      formatWeekdayDate(noonOf(day, timeZone), timeZone),
      time,
      KIND_TEXT[row.kind],
      row.excluded ? EXCLUDED_WORD : row.warmup ? "Einschießen, zählt nicht" : null,
      quietProvenance(row.provenance),
      row.result === null
        ? `ohne Ergebnis${resultReason(row) ? ` (${resultReason(row)})` : ""}`
        : `Ergebnis ${resultText(row.result, row.resultScoring)} ${SCORING_IN[row.resultScoring]}${row.ofCard ? " (Wertung der Scheibe)" : ""}`,
      row.otherResult === null
        ? null
        : `${resultText(row.otherResult, otherScoring(row))} ${SCORING_IN[otherScoring(row)]}`,
      row.mean === null ? null : `Ø ${formatValue(row.mean, digits.mean)} je Schuss`,
      row.delta ? `${formatSigned(row.delta.delta, digits.mean)} zum Schnitt davor` : null,
      `${row.shots} Schuss`,
    ]
      .filter(Boolean)
      .join(", ")

  return (
    <div data-evening-list className={cn("@container grid gap-7", className)}>
      {eveningsByMonth(model.evenings).map((month) => {
        const title = formatMonthYear(noonOf(`${month.month}-15`, timeZone), timeZone)
        return (
          <section
            key={month.month}
            data-month={month.month}
            aria-labelledby={`month-${month.month}`}
            className="grid gap-2"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-1">
              <h2
                id={`month-${month.month}`}
                className="font-display text-xl font-bold tracking-tight"
              >
                {title}
              </h2>
              <p className="text-[13px] text-muted-foreground">
                {`${month.cards} ${month.cards === 1 ? "Scheibe" : "Scheiben"} · ${month.shots} Schuss`}
              </p>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-border bg-card p-2">
              <table className="w-full border-collapse text-[13px] tabular-nums">
                <caption className="sr-only">{`Scheiben im ${title} nach Abend, neueste zuerst`}</caption>
                <thead className="text-xs text-muted-foreground">
                  {/* oben, auch wenn ein Kopf zweizeilig umbricht */}
                  <tr className="align-top">
                    <th scope="col" className={cn(CELL, "py-1.5 text-left font-medium")}>
                      Datum
                    </th>
                    <th scope="col" className="w-12 px-1.5 py-1.5 @min-[32rem]:px-2">
                      <span className="sr-only">Scheibe</span>
                    </th>
                    <th scope="col" className={cn(CELL, WIDE, "py-1.5 text-left font-medium")}>
                      Uhrzeit
                    </th>
                    <th scope="col" className={cn(CELL, "py-1.5 text-left font-medium")}>
                      Art
                    </th>
                    <th scope="col" className={cn(CELL, "py-1.5 text-right font-medium")}>
                      {/* „Ganze“ reicht im Kopf, neben „Zehntel“; der Screenreader hört „Ganze Ringe“ */}
                      Ganze<span className="sr-only"> Ringe</span>
                    </th>
                    <th scope="col" className={cn(CELL, "py-1.5 text-right font-medium")}>
                      Zehntel
                    </th>
                    <th scope="col" className={cn(CELL, "py-1.5 text-right font-medium")}>
                      Ø je Schuss
                    </th>
                    <th
                      scope="col"
                      title="Abstand zum Schnitt der bis zu fünf Scheiben davor"
                      className={cn(CELL, WIDE, "py-1.5 text-right font-medium")}
                    >
                      zum Schnitt
                    </th>
                    <th scope="col" className={cn(CELL, WIDE, "py-1.5 text-right font-medium")}>
                      Schuss
                    </th>
                  </tr>
                </thead>
                {month.evenings.map((evening) => {
                  return (
                    <tbody
                      key={evening.day}
                      id={evening.day}
                      data-evening={evening.day}
                      className={cn(JUMP_BAR.scrollMargin, "border-t border-border")}
                    >
                      {evening.rows.map((row, i) => {
                        const placed = marks.get(row.id) ?? []
                        const marked = evening.day === markedEvening || row.id === pick
                        const time = cardTime(row.startedAtMs, timeZone, row.timeUnknown)
                        return (
                          <tr
                            key={row.id}
                            data-card-row={row.id}
                            data-provenance={row.provenance}
                            data-marked={marked || undefined}
                            aria-current={row.id === pick ? "true" : undefined}
                            onClick={(event) => {
                              // der Link der kleinen Scheibe geht selbst; mit Strg, Cmd, Shift oder Alt bleibt die
                              // Zeile stehen (einen neuen Tab öffnet der Link, nicht die Zeile)
                              if ((event.target as Element).closest("a") || !shouldIntercept(event))
                                return
                              onOpen?.(row.id)
                              go(cardRoute(row.id))
                            }}
                            className={cn(
                              // alle Zellen oben, auf der Höhe der Oberkante der kleinen Scheibe
                              "cursor-pointer align-top",
                              // wohin man kam, wie die Wahl im Fortschritt;
                              // das Überfahren nimmt die Markierung nicht weg
                              marked ? "bg-accent-wash" : "hover:bg-surface-2"
                            )}
                          >
                            {/* jede Zeile hat ihre Datumszelle (das Hervorheben bleibt ein Rechteck), das Datum
                                steht nur in der ersten des Abends */}
                            {i === 0 ? (
                              <th
                                scope="row"
                                className={cn(CELL, "text-left font-semibold whitespace-nowrap")}
                              >
                                <EveningDate day={evening.day} timeZone={timeZone} />
                              </th>
                            ) : (
                              <td className={CELL} />
                            )}
                            {/* Luft zu beiden Seiten der kleinen Scheibe, auch am Telefon */}
                            <td className="px-1.5 py-2 @min-[32rem]:px-2">
                              <RouteLink
                                route={cardRoute(row.id)}
                                aria-label={rowName(row, evening.day, time)}
                                // die Zeile kann keinen Fokus nehmen, der Link schon: hier wird „aktuell“ angesagt
                                aria-current={row.id === pick ? "true" : undefined}
                                onClick={(event) => {
                                  if (shouldIntercept(event)) onOpen?.(row.id)
                                }}
                                className="block cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-ring"
                              >
                                {/* ohne Lagen je Schuss die Scheibe leise, ohne Mitte wie die kleinen Scheiben gemessener Scheiben */}
                                <MiniTarget
                                  target={target}
                                  shots={placed}
                                  placeholder={!placed.length}
                                  className="size-12"
                                />
                              </RouteLink>
                            </td>
                            <td className={cn(CELL, WIDE, "text-foreground-2")}>
                              {time ?? <Dash reason={TIME_UNKNOWN} />}
                            </td>
                            <td className={cn(CELL, "text-muted-foreground")}>
                              <KindMark
                                kind={row.kind}
                                warmup={row.warmup}
                                excluded={row.excluded}
                              />
                              {row.provenance && (
                                <span
                                  data-provenance-word
                                  className="block text-xs text-muted-foreground"
                                >
                                  {narrowWord(quietProvenance(row.provenance) ?? "")}
                                </span>
                              )}
                            </td>
                            {/* beide Wertungen mit Namen in eigenen Spalten, die der Scheibe fett */}
                            {(["rings", "decimal"] as const).map((scoring) => {
                              const value =
                                row.resultScoring === scoring ? row.result : row.otherResult
                              // Einschießen zählt nicht: seine Zahlen leise, auch die Wertung der Scheibe
                              const ofCard = row.ofCard && row.resultScoring === scoring
                              return (
                                <td
                                  key={scoring}
                                  {...{
                                    [scoring === "rings" ? "data-rings" : "data-decimal"]: true,
                                  }}
                                  data-card-scoring={ofCard || undefined}
                                  className={cn(
                                    CELL,
                                    "text-right whitespace-nowrap",
                                    row.warmup || row.excluded
                                      ? "text-muted-foreground"
                                      : ofCard
                                        ? "font-semibold"
                                        : "text-foreground-2"
                                  )}
                                >
                                  {value === null ? (
                                    <Dash reason={row.reasons?.[scoring]} />
                                  ) : (
                                    resultText(value, scoring)
                                  )}
                                </td>
                              )
                            })}
                            <td
                              data-mean
                              className={cn(
                                CELL,
                                "text-right",
                                (row.warmup || row.excluded) && "text-muted-foreground"
                              )}
                            >
                              {row.mean === null ? (
                                <Dash reason={row.reasons?.mean} />
                              ) : (
                                formatValue(row.mean, digits.mean)
                              )}
                            </td>
                            <td
                              data-delta
                              className={cn(CELL, WIDE, "text-right text-foreground-2")}
                            >
                              {row.delta ? (
                                formatSigned(row.delta.delta, digits.mean)
                              ) : (
                                <Dash reason={row.reasons?.delta} />
                              )}
                            </td>
                            <td className={cn(CELL, WIDE, "text-right text-muted-foreground")}>
                              {row.shots === 0 && row.reasons?.shots ? (
                                <Dash reason={row.reasons.shots} />
                              ) : (
                                row.shots
                              )}
                            </td>
                          </tr>
                        )
                      })}
                      {evening.others.length > 0 && (
                        <tr>
                          <td colSpan={9} className="px-1 pb-1.5 text-right">
                            {evening.others.map((other) => (
                              <RouteLink
                                key={other.family}
                                route={otherFamilyRoute(other.family, evening.day)}
                                data-other-family={other.family}
                                className="inline-block cursor-pointer rounded-full px-2 py-0.5 text-xs font-semibold text-primary hover:bg-accent-wash focus-visible:outline-2 focus-visible:outline-ring"
                              >
                                {`auch ${other.count} ${other.count === 1 ? "Scheibe" : "Scheiben"} ${nameOf(other.family)} ›`}
                              </RouteLink>
                            ))}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  )
                })}
              </table>
            </div>
          </section>
        )
      })}
    </div>
  )
}
