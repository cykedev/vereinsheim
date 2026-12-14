"use client"

import type { ComparePicture as Picture } from "@vereinsheim/shot-core/analysis"
import type { Point } from "@vereinsheim/shot-core/geometry"
import type { TargetImage } from "@vereinsheim/shot-core/targets"
import { cn } from "@vereinsheim/lib/utils"

import { useState, type SVGProps } from "react"

import { caliberRadius, screenSizes, targetView, unitsPerPixel } from "../geometry"
import { DensityOutlines } from "../period/DensityOutlines"
import type { ViewBox } from "../types"
import { MpiMark } from "../target/MpiMark"
import { TargetBoard } from "../target/TargetBoard"
import { CornerButton, ZOOM_ICON } from "../target/TargetControls"
import { useAnimatedViewBox, useElementWidth } from "../target/useAnimatedViewBox"

const HAIR = { vectorEffect: "non-scaling-stroke" } as const
/** Raster der Punkte: 10 µm (`comparePicture`) */
const POINT_MM = 0.01
/** Saum unter Linien und Buchstaben, damit sie auf Papier, Spiegel und Ringen stehen */
const EDGE = "var(--shot-edge)"

export const SIDE_COLORS = { a: "var(--compare-a)", b: "var(--compare-b)" } as const

type Side = keyof typeof SIDE_COLORS

/**
 * die Form einer Seite, damit A und B auch ohne Farbe zu trennen sind: A rund, B eckig. So stehen sie in der Legende, im
 * Kopf der Tabelle, als Ring um die Mitte und als Punkte im Verlauf
 */
export const SIDE_SHAPES = { a: "rounded-full", b: "rounded-[2px]" } as const

/** das Zeichen einer Seite vor ihrem Namen: ein Punkt (A) oder ein Quadrat (B) in ihrer Farbe */
export function SideMark({ side, color }: { side: Side; color: string }) {
  return (
    <span
      aria-hidden="true"
      data-side-mark={side}
      className={cn("size-2.5 shrink-0", SIDE_SHAPES[side])}
      style={{ background: color }}
    />
  )
}

/** ein Ring um (x | y) mit Radius r: rund für A, eckig für B */
function SideRing({
  side,
  x,
  y,
  r,
  ...paint
}: { side: Side; x: number; y: number; r: number } & SVGProps<SVGElement>) {
  return side === "a" ? (
    <circle cx={x} cy={y} r={r} fill="none" {...(paint as SVGProps<SVGCircleElement>)} {...HAIR} />
  ) : (
    <rect
      x={x - r}
      y={y - r}
      width={2 * r}
      height={2 * r}
      rx={r * 0.2}
      fill="none"
      {...(paint as SVGProps<SVGRectElement>)}
      {...HAIR}
    />
  )
}

/** die Mitte einer Seite: das Zeichen des Schwerpunkts mit einem Ring in der Farbe und Form der Seite */
function Center({ at, side, radius }: { at: Point; side: Side; radius: number }) {
  const x = at.xUm / 1000
  const y = -at.yUm / 1000
  // das Quadrat etwas kleiner, damit es so groß wirkt wie der Kreis
  const r = radius * (side === "a" ? 1.3 : 1.2)
  return (
    <g data-compare-center={side}>
      <MpiMark x={x} y={y} radius={radius} />
      <SideRing side={side} x={x} y={y} r={r} stroke={EDGE} strokeWidth={5} />
      <SideRing side={side} x={x} y={y} r={r} stroke={SIDE_COLORS[side]} strokeWidth={3} />
    </g>
  )
}

/**
 * der Ausschnitt um die Gruppe beider Seiten wie auf der Seite einer Scheibe (`groupView`): Kreis plus halbes Kaliber,
 * um 30 % erweitert, mindestens fünf halbe Kaliber; ohne Gruppe die ganze Scheibe
 */
export function focusView(target: TargetImage, focus: Picture["focus"]): ViewBox {
  if (!focus) return targetView(target)
  const calR = caliberRadius(target)
  const half = Math.max((focus.radiusUm / 1000 + calR) * 1.3, calR * 5)
  return { x: focus.xUm / 1000 - half, y: -focus.yUm / 1000 - half, w: 2 * half }
}

/**
 * die Namen der Seiten, je mit dem Zeichen ihrer Farbe und Form (`SideMark`): unter dem Bild und über dem Verlauf (`colors` wie dort, Vorgabe die
 * Farben des Bilds)
 */
export function SideLegend({
  a,
  b,
  colors = SIDE_COLORS,
}: {
  a: string
  b: string
  colors?: { a: string; b: string }
}) {
  const sides = [
    ["a", a],
    ["b", b],
  ] as const
  return (
    <div data-side-legend className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-foreground-2">
      {sides.map(([side, name]) => (
        <span key={side} className="inline-flex items-center gap-1.5">
          <SideMark side={side} color={colors[side]} />
          {name}
        </span>
      ))}
    </div>
  )
}

/**
 * Das Bild zweier Seiten auf der Scheibe, wie die Seite einer Scheibe sie zeichnet (`TargetBoard`: Flächen unten, Ringe
 * und Ringzahlen über den Seiten). Je Seite ein Umriss oder Punkte (`comparePicture`), B zuerst, A darüber: Ein Umriss
 * ist die Fläche mit 9 von 10 Schüssen gestrichelt und die mit der Hälfte durchgezogen, bei A getönt; Punkte sind jeder
 * Schuss in Kalibergröße in der Farbe seiner Seite. Darüber die beiden Mitten mit einem Ring in der Farbe ihrer Seite. Das Bild öffnet auf
 * der Gruppe beider Seiten; die Lupe oben links zeigt die ganze Scheibe und zurück, wie auf der Seite einer Scheibe.
 */
export function ComparePicture({
  picture,
  target,
  label,
  className,
}: {
  picture: Picture
  target: TargetImage
  /** der Satz als Name des Bilds */
  label: string
  className?: string
}) {
  const [width, measure] = useElementWidth()
  const [group, setGroup] = useState(true)
  const view = useAnimatedViewBox(group ? focusView(target, picture.focus) : targetView(target))
  const sizes = screenSizes(target, unitsPerPixel(view, width))
  const calR = caliberRadius(target)
  const sides = ["b", "a"] as const
  return (
    <div className={cn("relative", className)}>
      <svg
        ref={measure}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.w}`}
        role="img"
        aria-label={`Bild beider Seiten: ${label}`}
        data-compare-picture={picture.style}
        className="block aspect-square h-auto w-full rounded-xl border border-border select-none"
      >
        <TargetBoard target={target} view={view} ringLabel={sizes.ringLabel} part="fills" />
        {sides.map((side) => {
          const own = picture[side]
          if (own.kind === "dots")
            return own.points.map(([x, y], i) => (
              <circle
                key={`${side}${i}`}
                data-compare-shot={side}
                cx={x * POINT_MM}
                cy={-y * POINT_MM}
                r={calR}
                fill={SIDE_COLORS[side]}
                fillOpacity={0.85}
                stroke={EDGE}
                strokeWidth={1}
                {...HAIR}
              />
            ))
          return (
            <DensityOutlines
              key={side}
              grid={own.grid}
              halfUm={picture.halfUm}
              color={SIDE_COLORS[side]}
              name={side}
              tint={side === "a"}
            />
          )
        })}
        <TargetBoard target={target} view={view} ringLabel={sizes.ringLabel} part="lines" />
        {sides.map((side) => {
          const center = picture[side].center
          return center ? (
            <Center key={side} at={center} side={side} radius={sizes.mpiRadius} />
          ) : null
        })}
      </svg>
      {/* ohne Schuss gibt es keine Gruppe, auf die das Bild zoomen könnte */}
      {picture.focus && (
        <div className="pointer-events-none absolute top-2 left-2">
          <CornerButton label="Auf Gruppe zoomen" pressed={group} onPress={() => setGroup(!group)}>
            {ZOOM_ICON}
          </CornerButton>
        </div>
      )}
    </div>
  )
}
