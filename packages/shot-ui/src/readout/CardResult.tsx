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
  /** die Chips der Einstellungen (Art, dann Wertung) in der Zeile der Schusszahl (`ResultLine`) */
  chips?: ReactNode
  /** ein Hinweis unten, etwa ein Fehler beim Speichern */
  notice?: ReactNode
  className?: string
}

/**
 * Die erste Zeile unter der großen Zahl mit den Chips der Einstellungen rechts. Ob die Chips daneben oder darunter
 * stehen, entscheidet die Breite des Bereichs (Container-Abfrage ab 20rem), nie ihr Text: Sonst spränge ein Chip beim
 * Umstellen zwischen „Zehntel“ und „Ganze“ in die nächste Zeile. Die Chips bleiben beisammen, ein langer Text links
 * bricht in sich um. Ohne Chips nur der Text.
 */
export function ResultLine({ chips, children }: { chips?: ReactNode; children: ReactNode }) {
  if (!chips) return <>{children}</>
  return (
    <div data-result-line className="@container">
      <div className="grid items-center gap-x-3 gap-y-1.5 @min-[20rem]:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">{children}</div>
        <div
          data-result-chips
          className="flex items-center gap-1.5 justify-self-start @min-[20rem]:justify-self-end"
        >
          {chips}
        </div>
      </div>
    </div>
  )
}

/**
 * Ergebnis der ganzen Scheibe: groß aus dem Fachkern, darunter die Schusszahl (wie am Ausdruck ohne Probe), Zehner, Innenzehner
 * und bester Teiler; rechts neben der Schusszahl die Chips der Art und der Wertung. Nicht über die Auswahl.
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
        <p data-result className="font-display text-[2.6rem] leading-none font-bold tabular-nums">
          {total === null ? "–" : formatValue(total, state.scoring === "rings" ? 0 : 1)}
          {total !== null && (
            <small className="ml-2 font-sans text-[15px] font-medium text-muted-foreground">
              Ringe
            </small>
          )}
        </p>
        <ResultLine chips={chips}>
          <p className="text-[13px] text-muted-foreground">
            {total !== null ? `${count} Schuss` : noResultReason(shots, state.scoring)}
          </p>
        </ResultLine>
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
