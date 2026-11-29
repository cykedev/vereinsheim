"use client"

import { cn } from "@vereinsheim/lib/utils"
import type { Scoring } from "@vereinsheim/shot-core/metrics"
import { ArrowRightLeft } from "lucide-react"

const NAME: Readonly<Record<Scoring, string>> = { decimal: "Zehntel", rings: "ganze Ringe" }
/** die Wertung beim Namen, wie der Chip sie neben einer Zahl zeigt */
export const SCORING_TITLE: Readonly<Record<Scoring, string>> = {
  decimal: "Zehntel",
  rings: "Ganze Ringe",
}
const other = (scoring: Scoring): Scoring => (scoring === "rings" ? "decimal" : "rings")

export interface ScoringChipProps {
  scoring: Scoring
  /**
   * was der Chip zeigt, je Wertung. Neben einer Zahl der Name der Wertung (Vorgabe: „Ganze Ringe“, „Zehntel“), in einer
   * Filterzeile mit dem Bezug: „Ø in ganzen Ringen“ (Liste), „In Zehnteln“ (Fortschritt)
   */
  texts?: Readonly<Record<Scoring, string>>
  /** Name der Wahl vor Zustand und Wirkung; „Wertung“, wo nicht nur ein Teil der Seite umgestellt wird */
  label?: string
  /** amtliche Wertung der Scheibe, wenn bekannt: Name und Tooltip nennen sie so, als Zustand oder als Wirkung */
  official?: Scoring
  onChange: (scoring: Scoring) => void
  className?: string
}

/**
 * Wertung als Wechsel-Chip in Worten: so groß wie der Chip „Filter“, ein Tippen stellt um. Neutral umrandet mit ⇄,
 * damit er sich vom blauen Chip unterscheidet, der ein Blatt öffnet. Er steht in einer Filterzeile (mit Bezug: „Ø in
 * ganzen Ringen“) und neben einer Zahl (der Name der Wertung: „Ganze Ringe“). Eine beschriftete Auswahl „Ganze Ringe |
 * Zehntel“ bräche am Telefon in eine dritte Zeile um.
 *
 * Der Name sagt Zustand und Wirkung („Wertung: ganze Ringe, auf Zehntel umstellen“). Ob die gezeigte Wertung die
 * amtliche ist, sagen Name und Tooltip; ist es die andere, nennt der Name sie in der Wirkung.
 */
export function ScoringChip({
  scoring,
  texts = SCORING_TITLE,
  label = "Wertung",
  official,
  onChange,
  className,
}: ScoringChipProps) {
  const amtlich = official === scoring ? ", amtlich" : ""
  const next = other(scoring)
  const nextAmtlich = official === next ? " (amtlich)" : ""
  return (
    <button
      type="button"
      aria-label={`${label}: ${NAME[scoring]}${amtlich}, auf ${NAME[next]}${nextAmtlich} umstellen`}
      title={`${SCORING_TITLE[scoring]}${amtlich}`}
      onClick={() => onChange(next)}
      data-scoring-chip=""
      data-scoring={scoring}
      className={cn(
        "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-strong bg-card px-3 py-1.5 text-[13px] leading-tight font-semibold whitespace-nowrap text-foreground hover:bg-accent-wash focus-visible:outline-2 focus-visible:outline-ring [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
        className
      )}
    >
      <ArrowRightLeft aria-hidden="true" />
      {texts[scoring]}
    </button>
  )
}
