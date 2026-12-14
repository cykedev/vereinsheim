import type { ReactElement } from "react"
import { Path, Svg } from "@react-pdf/renderer"

// Zeichen, die im PDF neben einer Farbe stehen, damit sie auch ohne Farbe trägt (Farbe nie allein, conventions §4):
// Pokal vor dem Sieger, ✓ vor erreichten Mindestserien. Als Zeichnung, weil Helvetica im PDF kein ✓ hat; die Pfade
// sind die der Symbole von lucide wie am Bildschirm. Ohne Text: Der Text des PDFs bleibt gleich.

const TROPHY = [
  "M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2",
  "M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2",
  "M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3",
  "M4 22h16",
  "M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z",
  "M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3",
]
const CHECK = ["M20 6 9 17l-5-5"]

function Mark({
  paths,
  color,
  size,
  strokeWidth,
  offset = 0,
}: {
  paths: readonly string[]
  color: string
  size: number
  strokeWidth: number
  /** Abstand nach oben, damit das Zeichen mitten in der ersten Zeile steht, wenn der Text daneben umbricht */
  offset?: number
}): ReactElement {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={{ marginTop: offset }}>
      {paths.map((d) => (
        <Path
          key={d}
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  )
}

/** der Pokal vor dem Namen eines Siegers */
export function TrophyMark({
  color,
  size = 8,
  offset,
}: {
  color: string
  size?: number
  offset?: number
}): ReactElement {
  return <Mark paths={TROPHY} color={color} size={size} strokeWidth={2.5} offset={offset} />
}

/** das ✓ vor erreichten Mindestserien */
export function CheckMark({ color, size = 8 }: { color: string; size?: number }): ReactElement {
  return <Mark paths={CHECK} color={color} size={size} strokeWidth={3} />
}
