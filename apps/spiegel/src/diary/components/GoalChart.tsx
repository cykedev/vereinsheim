"use client"

import {
  formatMonthShort,
  formatShortDate,
  formatShortDay,
  zonedDayStartMs,
} from "@vereinsheim/lib/format"
import { ChartSlot, ChartSvg } from "@vereinsheim/shot-ui/analysis/charts/frame"
import { ValuesTable } from "@vereinsheim/shot-ui/analysis/charts/ChartRuler"

import { GOAL_CHART_TEXTS } from "../goals/texts"
import type { GoalPoint } from "../goals/measure"

const H = 132
const PAD = { left: 6, top: 22, bottom: 22 }
/** Breite eines Zeichens der Werte (Mono, 12 px) */
const CHAR_PX = 7.5
/** bis zu so vielen Tagen zeigt die Achse Tage statt Monate */
const DAY_AXIS_DAYS = 45
const DAY_MS = 86_400_000

/** über so viele Abende rechnet die Linie ihren Schnitt */
const TREND_EVENINGS = 5

/**
 * je Abend der Schnitt der Werte seiner letzten `TREND_EVENINGS` Abende, am Anfang über die Abende bis dahin; dazu die
 * Stellen seiner Punkte. Gezählt wird je Punkt, ein Abend mit mehr Scheiben zählt mehr.
 */
export function trendByEvening(points: readonly GoalPoint[]) {
  const evenings: { day: string; sum: number; count: number; first: number; last: number }[] = []
  points.forEach((p, i) => {
    const current = evenings.at(-1)
    if (current && current.day === p.day) {
      current.sum += p.value
      current.count++
      current.last = i
    } else evenings.push({ day: p.day, sum: p.value, count: 1, first: i, last: i })
  })
  return evenings.map((e, i) => {
    const window = evenings.slice(Math.max(0, i - TREND_EVENINGS + 1), i + 1)
    const sum = window.reduce((s, w) => s + w.sum, 0)
    const count = window.reduce((s, w) => s + w.count, 0)
    return { day: e.day, mean: sum / count, first: e.first, last: e.last }
  })
}

/**
 * Der Verlauf eines Ziels in Bildschirm-Pixeln (Schrift 12 px wie jedes Diagramm): ein Punkt je gezählter Scheibe oder
 * Serie in zeitlicher Folge, die Linie des Ziels gestrichelt in Gold, die Punkte, die die Messlatte erreichen, in Gold,
 * die übrigen leise. Ohne Messlatte (der Anteil je Scheibe bei „jeder Schuss“) keine Linie des Ziels und alle Punkte in
 * der Farbe der App. Eine Linie zeigt je Abend den Schnitt der letzten fünf Abende (`trendByEvening`), ihr Wert steht
 * am letzten Abend. Rechts an der Achse
 * der höchste und der tiefste Wert als Maßstab. Unten der erste und letzte Tag (kurzer Zeitraum) oder Monat, darunter
 * die Werte als Tabelle. Ein Verlauf braucht zwei Abende, davor steht ein Satz.
 */
export function GoalChart({
  points,
  threshold,
  thresholdLabel,
  column,
  value,
  timeZone,
}: {
  points: readonly GoalPoint[]
  /** null: keine Linie */
  threshold: number | null
  thresholdLabel: string | null
  /** Überschrift der Spalte der Werte („Ringe“, „Anteil“, „Streuung“) */
  column: string
  value: (value: number) => string
  timeZone: string
}) {
  if (!points.length) return null
  const byEvening = trendByEvening(points)
  if (byEvening.length < 2)
    return (
      <p data-goal-chart-few className="text-sm text-foreground-2">
        {GOAL_CHART_TEXTS.oneEvening}
      </p>
    )
  const values = points.map((p) => p.value)
  const bounds = threshold === null ? values : [threshold, ...values]
  const low = Math.min(...bounds)
  const high = Math.max(...bounds)
  const span = high - low || 1
  const y = (v: number) => PAD.top + (1 - (v - low) / span) * (H - PAD.top - PAD.bottom)
  const first = points[0].startedAtMs
  const last = points[points.length - 1].startedAtMs
  const short = last - first < DAY_AXIS_DAYS * DAY_MS
  const axis = (ms: number) =>
    short ? formatShortDay(new Date(ms), timeZone) : formatMonthShort(new Date(ms), timeZone)
  const label =
    threshold === null
      ? `Verlauf: ${column} je Scheibe`
      : `Verlauf mit der Linie bei ${thresholdLabel}`
  const bySeries = points.some((p) => p.series !== null)
  // rechts an der Achse der höchste und der tiefste Wert als Maßstab, dazu die Zahl der Linie
  const top = Math.max(...values)
  const bottom = Math.min(...values)
  const right =
    Math.max(
      ...[value(top), value(bottom), thresholdLabel ?? ""].map((text) => text.length * CHAR_PX)
    ) + 10
  return (
    <div data-goal-chart className="grid gap-2">
      <ChartSlot height={H}>
        {(width) => {
          const end = width - right
          const x = (i: number) => PAD.left + (i / (points.length - 1)) * (end - PAD.left)
          const line = threshold === null ? null : y(threshold)
          const trend = byEvening.map((e) => ({ ...e, x: (x(e.first) + x(e.last)) / 2 }))
          const lastEvening = trend[trend.length - 1]
          // der Wert am letzten Abend steht über seinem Punkt, die Zahl der Linie auf der anderen Seite der Linie
          const lastLabel = y(lastEvening.mean) - 8
          const lineLabel = line === null ? null : lastLabel < line ? line + 13 : line - 5
          // ein Wert des Maßstabs, der die Zahl der Linie berührt oder ihr gleicht, entfällt
          const scale = [top, bottom]
            .filter((v, i) => i === 0 || v !== top)
            .map((v) => ({ v, at: y(v) + 4 }))
            .filter(
              ({ v, at }) =>
                lineLabel === null ||
                (Math.abs(at - lineLabel) >= 12 && value(v) !== thresholdLabel)
            )
          return (
            <ChartSvg width={width} height={H} label={label}>
              {line !== null && (
                <>
                  <line
                    x1={PAD.left}
                    x2={end}
                    y1={line}
                    y2={line}
                    stroke="var(--gold)"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                  />
                  <text x={end + 6} y={lineLabel ?? line + 4} data-value>
                    {thresholdLabel}
                  </text>
                </>
              )}
              {points.map((p, i) => (
                <circle
                  key={`${p.cardId}-${p.series ?? 0}`}
                  cx={x(i)}
                  cy={y(p.value)}
                  r={p.hit ? 4.5 : 4}
                  fill={p.hit === null ? "var(--chart-1)" : p.hit ? "var(--gold)" : "var(--quiet)"}
                  stroke="var(--card)"
                  strokeWidth={1.5}
                />
              ))}
              <polyline
                data-goal-trend
                points={trend.map((e) => `${e.x},${y(e.mean)}`).join(" ")}
                fill="none"
                stroke="var(--foreground-2)"
                strokeWidth={1.75}
                strokeLinejoin="round"
              />
              {scale.map(({ v, at }) => (
                <text key={v} x={end + 6} y={at} data-goal-scale>
                  {value(v)}
                </text>
              ))}
              <text
                x={lastEvening.x}
                y={lastLabel}
                textAnchor="end"
                stroke="var(--card)"
                strokeWidth={4}
                paintOrder="stroke"
                data-value
              >
                {value(lastEvening.mean)}
              </text>
              <text x={PAD.left} y={H - 4}>
                {axis(first)}
              </text>
              <text x={end} y={H - 4} textAnchor="end">
                {axis(last)}
              </text>
            </ChartSvg>
          )
        }}
      </ChartSlot>
      <p className="text-[12px] text-muted-foreground">{GOAL_CHART_TEXTS.trend}</p>
      <ValuesTable
        caption={label}
        columns={bySeries ? ["Tag", "Serie", column] : ["Tag", column]}
        rows={points.map((p) => [
          formatShortDate(new Date(zonedDayStartMs(p.day, timeZone) + 12 * 3_600_000), timeZone),
          ...(bySeries ? [String(p.series)] : []),
          value(p.value),
        ])}
      />
    </div>
  )
}
