import {
  computeMetric,
  inScoring,
  metricByKey,
  sumsResult,
  type CardSums,
  type MetricShot,
} from "@vereinsheim/shot-core/metrics"
import { cn } from "@vereinsheim/lib/utils"
import type { ReactNode } from "react"

import { formatValue } from "../format"
import { noResultReason } from "../reasons"
import type { ViewState } from "../view-state"

/**
 * Kennzahlen der ganzen Scheibe unter dem Ergebnis, aus dem Fachkern in der gewählten Wertung (`inScoring`).
 */
export const RESULT_FACTS = [
  ["Zehner", "result.tens"],
  ["Innenzehner", "result.innerTens"],
  ["bester Teiler", "result.bestTeiler"],
] as const

export interface CardResultProps {
  shots: readonly MetricShot[]
  state: ViewState
  /**
   * die Summen der Scheibe neben den Schüssen: Geben die Schüsse in der Wertung kein Ergebnis (etwa Schüsse nur in
   * ganzen Ringen, Serien mit Zehnteln), kommt es aus den Summen, wie in Liste und Fortschritt (`cardValues`)
   */
  sums?: CardSums
  /** die Chips der Einstellungen (Art, dann Wertung), oben rechts neben der Zahl oder schmal darunter (`ResultHead`) */
  chips?: ReactNode
  /** ein Hinweis unten, etwa ein Fehler beim Speichern */
  notice?: ReactNode
  className?: string
}

/**
 * Kopf des Ergebnisses: die große Zahl, darunter ihre erste Zeile (Schusszahl oder Grund) und die Chips der
 * Einstellungen. Ist der Bereich mindestens 25rem breit (Container-Abfrage), stehen die Chips oben rechts in der Zeile
 * der Zahl, an ihrer Oberkante, und die erste Zeile darunter hat die ganze Breite. Die 25rem tragen die breiteste Zahl
 * mit Einheit („654,0 Ringe“, 161 px) und „⇄ Wettkampf“ mit „⇄ Zehntel“ (214 px) mit 12 px Abstand (386 px); die Box
 * der Scheibe hat bei 1280 px innen 407 px. Dieselbe Schwelle hat der Abend auf Start (`EveningBlock`). Schmaler stehen sie zusammen in
 * einer eigenen Zeile unter der ersten, links. Das entscheidet die Breite, nie der Text: So wechselt kein Chip beim
 * Umstellen die Zeile, und die Chips bleiben beisammen. Ohne Chips nur Zahl und Zeile.
 */
export function ResultHead({
  number,
  line,
  chips,
}: {
  number: ReactNode
  line: ReactNode
  chips?: ReactNode
}) {
  if (!chips)
    return (
      <>
        {number}
        {line}
      </>
    )
  return (
    <div data-result-head className="@container">
      <div className="grid gap-x-3 gap-y-1 @min-[25rem]:grid-cols-[minmax(0,1fr)_auto]">
        <div className="row-start-1 min-w-0">{number}</div>
        <div className="row-start-2 min-w-0 @min-[25rem]:col-span-2">{line}</div>
        <div
          data-result-chips
          className="row-start-3 mt-0.5 flex items-center gap-1.5 justify-self-start @min-[25rem]:col-start-2 @min-[25rem]:row-start-1 @min-[25rem]:mt-0 @min-[25rem]:self-start @min-[25rem]:justify-self-end"
        >
          {chips}
        </div>
      </div>
    </div>
  )
}

/**
 * Ergebnis der ganzen Scheibe: groß aus dem Fachkern, darunter die Schusszahl (wie am Ausdruck ohne Probe), Zehner, Innenzehner
 * und bester Teiler; die Chips der Art und der Wertung oben rechts neben der Zahl, schmal unter der Schusszahl
 * (`ResultHead`). Nicht über die Auswahl.
 * Auf dem Telefon im Kopf, ab 768 px als Box über der Ablesung (`CardPage`). Ohne Wert ein
 * Strich mit Grund wie die Kachel.
 */
export function CardResult({ shots, state, sums, chips, notice, className }: CardResultProps) {
  const fromSums = sumsResult(sums, state.scoring)
  const total =
    computeMetric(inScoring(metricByKey("result.decimal")!, state.scoring), shots) ??
    (fromSums ? fromSums.tenths / 10 : null)
  const count = shots.filter((s) => s.kind === "match").length
  return (
    <div className={cn("grid content-start gap-3", className)}>
      <div className="grid gap-1">
        <ResultHead
          chips={chips}
          number={
            <p
              data-result
              className="font-display text-[2.6rem] leading-none font-bold tabular-nums"
            >
              {total === null ? "–" : formatValue(total, state.scoring === "rings" ? 0 : 1)}
              {total !== null && (
                <small className="ml-2 font-sans text-[15px] font-medium text-muted-foreground">
                  Ringe
                </small>
              )}
            </p>
          }
          line={
            <p className="text-[13px] text-muted-foreground">
              {total !== null ? `${count} Schuss` : noResultReason(shots, state.scoring)}
            </p>
          }
        />
        {count > 0 && (
          <dl
            aria-label="Kennzahlen der Scheibe"
            className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]"
          >
            {RESULT_FACTS.map(([term, key]) => {
              const metric = inScoring(metricByKey(key)!, state.scoring)
              const value = computeMetric(metric, shots)
              return (
                <div key={key} className="flex gap-1.5">
                  <dt className="text-muted-foreground">{term}</dt>
                  <dd className="font-semibold tabular-nums">
                    {value === null ? "–" : formatValue(value, metric.decimals)}
                  </dd>
                </div>
              )
            })}
          </dl>
        )}
      </div>
      {notice}
    </div>
  )
}
