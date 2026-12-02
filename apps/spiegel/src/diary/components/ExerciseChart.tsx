"use client"

import { formatMonthShort, formatShortDate, zonedDayStartMs } from "@vereinsheim/lib/format"
import { ChartSlot, ChartSvg } from "@vereinsheim/shot-ui/analysis/charts/frame"
import { ValuesTable } from "@vereinsheim/shot-ui/analysis/charts/ChartRuler"
import { percentText } from "@vereinsheim/shot-ui/format"

import type { ExerciseEvening } from "../exercises/measure"
import { EXERCISE_TEXTS } from "../exercises/texts"
import type { ExerciseKind } from "../exercises/validation"

const H = 140
const PAD = { left: 40, right: 8, top: 10, bottom: 22 }
const TICKS = [0, 0.5, 1]

/**
 * Der Verlauf einer Übung in Bildschirm-Pixeln (Schrift 12 px wie jedes Diagramm): je Abend der Anteil über der
 * Messlatte als Punkt, dahinter leise das Band „sicher zwischen“ (Wilson), die Punkte verbunden in zeitlicher Folge.
 * Die Achse geht immer von 0 bis 100 %, damit ein Abend mit wenigen Schüssen nicht groß wirkt. Darunter die Werte als
 * Tabelle.
 */
export function ExerciseChart({
  evenings,
  kind,
  timeZone,
}: {
  /** nur Abende mit Gezähltem, in zeitlicher Folge */
  evenings: readonly ExerciseEvening[]
  kind: ExerciseKind
  timeZone: string
}) {
  const points = evenings.filter((e) => e.rate !== null)
  if (!points.length) return null
  const y = (rate: number) => PAD.top + (1 - rate) * (H - PAD.top - PAD.bottom)
  const at = (day: string) => new Date(zonedDayStartMs(day, timeZone) + 12 * 3_600_000)
  const label = EXERCISE_TEXTS.chartLabel(kind)
  return (
    <div data-exercise-chart className="grid gap-2">
      <ChartSlot height={H}>
        {(width) => {
          const x = (i: number) =>
            points.length === 1
              ? (width + PAD.left - PAD.right) / 2
              : PAD.left + (i / (points.length - 1)) * (width - PAD.left - PAD.right)
          const band = [
            ...points.map((p, i) => `${x(i)},${y(p.high ?? p.rate!)}`),
            ...points.map((p, i) => `${x(i)},${y(p.low ?? p.rate!)}`).reverse(),
          ].join(" ")
          return (
            <ChartSvg width={width} height={H} label={label}>
              {TICKS.map((tick) => (
                <g key={tick}>
                  <line
                    x1={PAD.left}
                    x2={width - PAD.right}
                    y1={y(tick)}
                    y2={y(tick)}
                    stroke="var(--border)"
                  />
                  <text x={PAD.left - 6} y={y(tick) + 4} textAnchor="end">
                    {percentText(tick)}
                  </text>
                </g>
              ))}
              {points.length > 1 && <polygon points={band} fill="var(--accent-wash)" />}
              {points.length > 1 && (
                <polyline
                  points={points.map((p, i) => `${x(i)},${y(p.rate!)}`).join(" ")}
                  fill="none"
                  stroke="var(--primary)"
                  strokeWidth={2}
                />
              )}
              {points.map((p, i) => (
                <circle
                  key={p.entryId}
                  cx={x(i)}
                  cy={y(p.rate!)}
                  r={i === points.length - 1 ? 5.5 : 4.5}
                  fill="var(--primary)"
                  stroke="var(--card)"
                  strokeWidth={1.5}
                />
              ))}
              <text x={PAD.left} y={H - 4}>
                {formatMonthShort(at(points[0].day), timeZone)}
              </text>
              {points.length > 1 && (
                <text x={width - PAD.right} y={H - 4} textAnchor="end">
                  {formatMonthShort(at(points[points.length - 1].day), timeZone)}
                </text>
              )}
            </ChartSvg>
          )
        }}
      </ChartSlot>
      <ValuesTable
        caption={label}
        columns={[...EXERCISE_TEXTS.chartColumns]}
        rows={points.map((p) => [
          formatShortDate(at(p.day), timeZone),
          `${percentText(p.rate!)} (${EXERCISE_TEXTS.countOf(p.count, p.n)})`,
          p.low !== null && p.high !== null
            ? EXERCISE_TEXTS.chartRange(percentText(p.low), percentText(p.high))
            : "–",
        ])}
      />
    </div>
  )
}
