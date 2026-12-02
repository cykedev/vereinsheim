"use client"

import { cn } from "@vereinsheim/lib/utils"
import { ArrowRightLeft } from "lucide-react"
import type { ReactNode } from "react"

/** die Klassen eines Wechsel-Chips, an einer Stelle für Wertung und Art */
export const SWITCH_CHIP =
  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] leading-tight font-semibold whitespace-nowrap text-foreground focus-visible:outline-2 focus-visible:outline-ring [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"

/**
 * die Klassen eines Chips, der ein Blatt öffnet (der Chip „Filter“): blau umrandet und getönt, damit er sich vom
 * neutralen Wechsel-Chip unterscheidet
 */
export const SHEET_CHIP =
  "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary bg-accent-wash px-3 py-1.5 text-[13px] leading-tight font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-ring"

/**
 * ein Knopf zur Wahl in einem Blatt (Disziplin einer Scheibe, „geübt“): die aktuelle im Akzent wie der gewählte Knopf
 * eines Umschalters (`Segmented`) und mit Häkchen rechts (`aria-current`), damit sie sich vom Überfahren unterscheidet.
 * Knöpfe statt Radios: Pfeiltasten in einer Radiogruppe wählten sofort, die Liste ließe sich mit der Tastatur nicht
 * durchgehen
 */
export const SHEET_OPTION =
  "group flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left text-[14px] hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring aria-[current=true]:bg-primary aria-[current=true]:text-primary-foreground aria-[current=true]:hover:bg-primary"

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
