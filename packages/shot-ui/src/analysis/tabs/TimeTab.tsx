"use client"

import {
  PAUSE_ALWAYS_MS,
  PAUSE_FACTOR,
  PAUSE_MIN_INTERVALS,
  PAUSE_MIN_MS,
  type PauseRule,
} from "@vereinsheim/shot-core/time"
import {
  cardTrend,
  fatigue,
  movingAverage,
  mpiPath,
  pauseRecovery,
  rhythmProfile,
  seriesCurve,
  seriesSigma,
  tempoSpread,
} from "@vereinsheim/shot-core/analysis"
import {
  computeMetric,
  inScoring,
  metricByKey,
  shotNumbers,
  type Scoring,
} from "@vereinsheim/shot-core/metrics"
import type { ReactNode } from "react"

import { durationText, formatSigned, formatValue, percentText, ringsSigned } from "../../format"
import { CourseChart } from "../charts/CourseChart"
import { ChartSlot } from "../charts/frame"
import { RhythmChart } from "../charts/RhythmChart"
import { AnalysisCard, KeyValues, Muted, Note, Verdict } from "../parts"
import type { CardContext, CardSpec } from "./index"

/** Zeichen der Legende im Verlauf, 14 px */
function LegendItem({ children, label }: { children: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-[7px]">
      <svg viewBox="0 0 14 14" aria-hidden="true" className="size-3.5 shrink-0">
        {children}
      </svg>
      {label}
    </span>
  )
}

/** Mindestzahl für die Streuung des Tempos, wie in der Kachel „Tempo“ */
const TEMPO_MISSING = "ab 4 Schuss mit Zeit"
/** Streuung je Serie mit den Stellen der Kennzahl „Streuung“ der Scheibe */
const SIGMA = metricByKey("group.sigma")!

/**
 * was als Pause gilt, nach der Grundlage der Schwelle; Zahlen aus der Regel in `shot-core/time`.
 * Der übliche Abstand ist der Median aller Abstände bis drei Minuten, nicht das Tempo darüber (das zählt ohne Pausen)
 */
export function pauseRuleText(rule: PauseRule): string {
  const over = `Als Pause gilt ein Abstand über ${durationText(rule.thresholdMs)}`
  const typical = rule.typicalMs === null ? "" : `${formatValue(rule.typicalMs / 1000, 1)} s`
  // „das Doppelte“ statt „das 2,0-Fache“
  const factor = PAUSE_FACTOR === 2 ? "Doppelte" : `${formatValue(PAUSE_FACTOR, 1)}-Fache`
  switch (rule.basis) {
    case "takt":
      return `${over}: das ${factor} deines üblichen Abstands von ${typical}.`
    case "mindestens":
      return `${over}: Das ${factor} deines üblichen Abstands von ${typical} wäre kürzer, eine Pause dauert aber mindestens ${durationText(PAUSE_MIN_MS)}.`
    case "hoechstens":
      return `${over}: Dein üblicher Abstand von ${typical} ist lang. Über ${durationText(PAUSE_ALWAYS_MS)} ist es immer eine Pause.`
    case "fest":
      return `${over}: Deinen üblichen Abstand gibt es erst ab ${PAUSE_MIN_INTERVALS} Abständen.`
  }
}

/**
 * Zeit und Verlauf: Verlauf und Trend, Rhythmus, Tempo und Dauer, Pausen, Ermüdung, Serien im
 * Vergleich, über die Grundlage
 */

export function timeCards({
  input,
  explain,
  onHelp,
  chosenShot,
  onShowShot,
}: CardContext): CardSpec[] {
  const { base, card, scoring } = input
  // Lineal in Verlauf und Rhythmus: auf dem Schuss der Scheibe, „Auf der Scheibe“ zurück
  const numbers = shotNumbers(base)
  const chosenNumber = chosenShot ? (numbers.get(chosenShot) ?? null) : null
  const onShow = onShowShot
    ? (number: number) => {
        const shot = base.find((s) => numbers.get(s) === number)
        if (shot) onShowShot(shot)
      }
    : undefined
  // Punkte und gleitender Schnitt des Verlaufs in Zehnteln, gleich in welcher Wertung; ohne Zehntel
  // (SF-18) in ganzen Ringen. Die Zahl des Trends folgt der Wertung wie Ø und Summen: dieselbe Zahl steht in Übersicht
  // und Beobachtungen
  const course: Scoring = movingAverage(base, "decimal").length >= 2 ? "decimal" : "rings"
  const trend = cardTrend(base, scoring)
  // Abstände über die ganze Karte: eine späte Probe ist keine Lücke (SF-04)
  const profile = rhythmProfile(base, 5, card)
  const timed = profile.filter((p) => p.intervalMs !== null).length
  const pace = tempoSpread(base, card)
  const duration = computeMetric(inScoring(metricByKey("time.duration")!, scoring), base, card)
  // der Median wie die Kachel an der Scheibe ab 3 Schuss mit Zeit, die Streuung ab 4
  const medianSeconds = computeMetric(metricByKey("time.intervalMedian")!, base, card)
  const recovery = pauseRecovery(base, scoring, card)
  const tired = fatigue(base, scoring)
  const series = seriesCurve(base, scoring)
  const spreads = seriesSigma(base)
  const path = mpiPath(base)
  const digits = scoring === "rings" ? 0 : 1

  return [
    {
      key: "verlauf-und-trend",
      wide: true,
      element: (
        <AnalysisCard help="verlauf-und-trend" wide explain={explain} onHelp={onHelp}>
          {/* wie das Diagramm: ab zwei Schuss mit Wert */}
          {movingAverage(base, course).length >= 2 ? (
            <>
              <ChartSlot height={230}>
                {(width) => (
                  <CourseChart
                    width={width}
                    shots={base}
                    card={card}
                    scoring={course}
                    chosenNumber={chosenNumber}
                    onShow={onShow}
                  />
                )}
              </ChartSlot>
              <div className="flex flex-wrap items-center gap-x-[18px] gap-y-1.5 text-[13px] text-muted-foreground">
                <LegendItem label="Wert je Schuss">
                  {/* die vier Ringfarben, wie die Punkte im Diagramm */}
                  <circle cx={4} cy={4} r={2.6} fill="var(--score-10)" />
                  <circle cx={10} cy={4} r={2.6} fill="var(--score-9)" />
                  <circle cx={4} cy={10} r={2.6} fill="var(--score-8)" />
                  <circle cx={10} cy={10} r={2.6} fill="var(--score-7)" />
                </LegendItem>
                <LegendItem label="Schnitt der letzten zehn">
                  <path d="M1 7h12" stroke="var(--primary)" strokeWidth={2} />
                </LegendItem>
                <LegendItem label="noch keine zehn">
                  <path d="M1 7h12" stroke="var(--primary)" strokeWidth={2} strokeDasharray="3 3" />
                </LegendItem>
                <LegendItem label="Pause">
                  <path
                    d="M7 1v12"
                    stroke="var(--warning)"
                    strokeWidth={1.5}
                    strokeDasharray="3 3"
                  />
                </LegendItem>
              </div>
              <Note>
                {trend
                  ? `Trend: Wert je Schuss ${formatSigned(trend.perTenShots, 2)} Ringe alle zehn Schuss (je Zehnerserie ${formatSigned(trend.perTenShots * 10, 1)} Ringe), ${trend.clear ? `klar ${trend.direction === "up" ? "steigend" : "fallend"} (Mann-Kendall, 95 %)` : "nicht klar"}.`
                  : "Einen Trend gibt es ab 10 Schuss."}
              </Note>
            </>
          ) : (
            <Note>{base.length >= 2 ? "ab 2 Schuss mit Wert" : "ab 2 Schuss"}</Note>
          )}
        </AnalysisCard>
      ),
    },
    {
      key: "rhythmus",
      wide: true,
      element: (
        <AnalysisCard help="rhythmus" wide explain={explain} onHelp={onHelp}>
          {timed >= 2 ? (
            <>
              <ChartSlot height={190}>
                {(width) => (
                  <RhythmChart
                    width={width}
                    shots={base}
                    card={card}
                    chosenNumber={chosenNumber}
                    onShow={onShow}
                  />
                )}
              </ChartSlot>
              <Note>
                Säule: Abstand zum vorigen Schuss; Linie: Median der letzten fünf Abstände, Pausen
                zählen nicht hinein.
              </Note>
            </>
          ) : (
            <Note>ab 3 Schuss mit Zeit</Note>
          )}
        </AnalysisCard>
      ),
    },
    {
      key: "tempo-und-dauer",
      element: (
        <AnalysisCard help="tempo-und-dauer" explain={explain} onHelp={onHelp}>
          {medianSeconds !== null || duration !== null ? (
            <>
              <KeyValues
                rows={[
                  [
                    "Tempo (Median)",
                    medianSeconds !== null ? (
                      `${formatValue(medianSeconds, 0)} s`
                    ) : (
                      <>
                        –<Muted> ab 3 Schuss mit Zeit</Muted>
                      </>
                    ),
                  ],
                  [
                    "Mittlere Hälfte (IQR)",
                    pace ? (
                      <>
                        {`${formatValue(pace.iqrMs / 1000, 0)} s`}
                        <Muted>{` (${pace.relative === null ? "–" : percentText(pace.relative)} vom Median)`}</Muted>
                      </>
                    ) : (
                      <>
                        –<Muted>{` ${TEMPO_MISSING}`}</Muted>
                      </>
                    ),
                  ],
                  ["Dauer", duration === null ? "–" : durationText(duration * 1000)],
                ]}
              />
              <Note>
                Konstanter ist nicht automatisch besser: Die Streuung zeigt, wie gleichmäßig du im
                Ablauf bist.
              </Note>
            </>
          ) : (
            <Note>{TEMPO_MISSING}</Note>
          )}
        </AnalysisCard>
      ),
    },
    {
      key: "pausen",
      element: (
        <AnalysisCard help="pausen" explain={explain} onHelp={onHelp}>
          {!recovery ? (
            <Note>ab 2 Schuss mit Zeit</Note>
          ) : recovery.effects.length ? (
            <>
              <KeyValues
                rows={[
                  [
                    "Pausen",
                    `${recovery.pauses} · zusammen ${durationText(recovery.totalPauseMs)}`,
                  ],
                  ...recovery.effects.map((effect) => {
                    const interval = profile.find((p) => p.number === effect.afterShot)?.intervalMs
                    const d = effect.deltaRings
                    // kein Urteil, wo kein Wert ist oder die Zahl „±0,00“ zeigt, wie in den Beobachtungen
                    const verdict =
                      effect.direction === "up" ? (
                        <Verdict tone="ok">klar stärker</Verdict>
                      ) : effect.direction === "down" ? (
                        <Verdict tone="warn">klar schwächer</Verdict>
                      ) : d === null || Math.abs(d) < 0.005 ? null : (
                        <Verdict tone="none">kann Zufall sein</Verdict>
                      )
                    return [
                      `Vor Schuss ${effect.afterShot}`,
                      <span
                        key={effect.afterShot}
                        className="inline-flex flex-wrap items-center gap-x-2 gap-y-1"
                      >
                        {`${interval ? `${durationText(interval)} ` : ""}Pause · danach ${d === null ? "–" : `Ø ${formatSigned(d, 2)} Ringe je Schuss`}`}
                        {verdict}
                      </span>,
                    ] as const
                  }),
                ]}
              />
              <Note>
                „Danach“: Ø der bis zu drei Schüsse nach der Pause gegen den Ø deiner übrigen
                Schüsse. „Klar“ heißt: Reiner Zufall brächte einen so großen Unterschied nur in 5
                von 100 Fällen.
              </Note>
              {/* die Zahl der Pausen mit Test, durch die sich die Grenze teilt */}
              {recovery.tests > 1 && (
                <Note>
                  {`Bei ${recovery.tests} Pausen ist die Grenze strenger. Sonst wäre leicht eine davon zufällig „klar“.`}
                </Note>
              )}
              <Note>{pauseRuleText(recovery.rule)}</Note>
            </>
          ) : (
            <>
              <Note>{`Keine Pause: kein Abstand über ${durationText(recovery.rule.thresholdMs)}.`}</Note>
              <Note>{pauseRuleText(recovery.rule)}</Note>
            </>
          )}
        </AnalysisCard>
      ),
    },
    {
      key: "ermuedung",
      element: (
        <AnalysisCard help="ermuedung" explain={explain} onHelp={onHelp}>
          {tired ? (
            <>
              <KeyValues
                rows={[
                  ["Erste zehn", `Ø ${formatValue(tired.firstMeanRings, 2)}`],
                  ["Letzte zehn", `Ø ${formatValue(tired.lastMeanRings, 2)}`],
                  [
                    "Unterschied je Schuss",
                    <>
                      {`${formatSigned(tired.deltaRings, 2)} Ringe`}
                      <Muted>{` (zehn Schuss: ${ringsSigned(tired.deltaRings * 10, digits)})`}</Muted>
                    </>,
                  ],
                  tired.deltaR50Um !== null && [
                    "R50 letzte gegen erste",
                    `${formatSigned(tired.deltaR50Um / 1000, 2)} mm`,
                  ],
                ]}
              />
              {tired.direction === "down" ? (
                <Verdict tone="warn">klar schwächer</Verdict>
              ) : tired.direction === "up" ? (
                <Verdict tone="ok">klar stärker</Verdict>
              ) : tired.deltaRings === 0 ? null : (
                // genau im Schnitt braucht kein Urteil, wie der Satz in den Beobachtungen
                <Verdict tone="none">kann Zufall sein</Verdict>
              )}
              <Note>
                „Klar“ heißt: Reiner Zufall brächte einen so großen Unterschied nur in 5 von 100
                Fällen. Das Urteil gilt für den Wert, nicht für die Gruppe.
              </Note>
            </>
          ) : (
            <Note>ab 20 Wertungsschüssen</Note>
          )}
        </AnalysisCard>
      ),
    },
    {
      key: "serien-im-vergleich",
      element: (
        <AnalysisCard help="serien-im-vergleich" explain={explain} onHelp={onHelp}>
          {series.length ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[13px] tabular-nums">
                  <thead className="text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-2 py-1.5 text-left font-medium">
                        Serie
                      </th>
                      <th scope="col" className="px-2 py-1.5 text-right font-medium">
                        Ergebnis
                      </th>
                      <th scope="col" className="px-2 py-1.5 text-right font-medium">
                        Streuung mm
                      </th>
                      <th scope="col" className="px-2 py-1.5 text-right font-medium">
                        Versatz mm
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {series.map((p) => {
                      const sigma = spreads.find((q) => q.series === p.series)?.sigmaMm ?? null
                      const offset = path.find((q) => q.series === p.series)?.offsetUm
                      return (
                        <tr
                          key={p.series}
                          data-series-row={p.series}
                          className="border-t border-border"
                        >
                          <td className="px-2 py-1.5 font-semibold">
                            {`S${p.series}`}
                            <Muted>{` (${p.shots})`}</Muted>
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            {p.total === null ? "–" : formatValue(p.total, digits)}
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            {sigma === null ? "–" : formatValue(sigma, SIGMA.decimals)}
                          </td>
                          <td className="px-2 py-1.5 text-right">
                            {offset === undefined ? "–" : formatValue(offset / 1000, 2)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <Note>
                Versatz: Abstand des Serien-Schwerpunkts zum Schwerpunkt der Scheibe. Streuung ab
                drei Schuss je Serie mit Lage.
              </Note>
            </>
          ) : (
            <Note>ab 1 Schuss</Note>
          )}
        </AnalysisCard>
      ),
    },
  ]
}
