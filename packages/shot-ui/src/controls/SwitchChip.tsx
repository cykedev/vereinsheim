"use client"

import { cn } from "@vereinsheim/lib/utils"
import { ArrowRightLeft } from "lucide-react"
import type { ReactNode } from "react"

/** die Klassen eines Wechsel-Chips, an einer Stelle für Wertung und Art */
export const SWITCH_CHIP =
  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] leading-tight font-semibold whitespace-nowrap text-foreground focus-visible:outline-2 focus-visible:outline-ring [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"

/** neutral umrandet, oder golden getönt für das Hervorgehobene (ein Wettkampf); der Text bleibt in seiner Farbe */
const TONES = {
  neutral: "border-line-strong bg-card hover:bg-accent-wash",
  gold: "border-gold-line bg-gold-wash",
} as const

export interface SwitchChipProps {
  /** Name für Screenreader: Zustand und Wirkung („Art: Training, auf Wettkampf umstellen“) */
  label: string
  /** Tooltip: der Zustand in Worten */
  title: string
  tone?: keyof typeof TONES
  onClick: () => void
  className?: string
  children: ReactNode
  /** Daten-Attribute zum Finden in Tests und Skriptprüfung */
  data?: Readonly<Record<`data-${string}`, string>>
}

/**
 * Ein Wechsel-Chip: so groß wie der Chip „Filter“, in Worten, mit ⇄ davor, ein Tippen stellt auf das andere. Neutral
 * umrandet, damit er sich vom blauen Chip unterscheidet, der ein Blatt öffnet. Er bricht nie um.
 */
export function SwitchChip({
  label,
  title,
  tone = "neutral",
  onClick,
  className,
  children,
  data,
}: SwitchChipProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={title}
      onClick={onClick}
      {...data}
      className={cn(SWITCH_CHIP, TONES[tone], className)}
    >
      <ArrowRightLeft aria-hidden="true" />
      {children}
    </button>
  )
}
