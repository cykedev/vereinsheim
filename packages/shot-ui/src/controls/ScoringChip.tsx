"use client"

import type { Scoring } from "@vereinsheim/shot-core/metrics"

import { SwitchChip } from "./SwitchChip"

const NAME: Readonly<Record<Scoring, string>> = { decimal: "Zehntel", rings: "ganze Ringe" }
/** die Wertung beim Namen, im Tooltip */
export const SCORING_TITLE: Readonly<Record<Scoring, string>> = {
  decimal: "Zehntel",
  rings: "Ganze Ringe",
}
/** die Wertung kurz, wie die Spalten der Liste („Ganze“, „Zehntel“): was der Chip neben einer Zahl zeigt */
export const SCORING_SHORT: Readonly<Record<Scoring, string>> = {
  decimal: "Zehntel",
  rings: "Ganze",
}
const other = (scoring: Scoring): Scoring => (scoring === "rings" ? "decimal" : "rings")

export interface ScoringChipProps {
  scoring: Scoring
  /**
   * was der Chip zeigt, je Wertung. Neben einer Zahl kurz wie die Spalten der Liste (Vorgabe: „Ganze“, „Zehntel“), in
   * einer Filterzeile mit dem Bezug: „Ø in ganzen Ringen“ (Liste), „In Zehnteln“ (Fortschritt)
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
 * Wertung als Wechsel-Chip in Worten (`SwitchChip`), neutral umrandet. Er steht in einer Filterzeile (mit Bezug: „Ø in
 * ganzen Ringen“) und neben einer Zahl (kurz: „Ganze“, „Zehntel“). Eine beschriftete Auswahl „Ganze Ringe | Zehntel“
 * bräche am Telefon in eine dritte Zeile um.
 *
 * Der Name sagt Zustand und Wirkung voll („Wertung: ganze Ringe, auf Zehntel umstellen“). Ob die gezeigte Wertung die
 * amtliche ist, sagen Name und Tooltip; ist es die andere, nennt der Name sie in der Wirkung.
 */
export function ScoringChip({
  scoring,
  texts = SCORING_SHORT,
  label = "Wertung",
  official,
  onChange,
  className,
}: ScoringChipProps) {
  const amtlich = official === scoring ? ", amtlich" : ""
  const next = other(scoring)
  const nextAmtlich = official === next ? " (amtlich)" : ""
  return (
    <SwitchChip
      label={`${label}: ${NAME[scoring]}${amtlich}, auf ${NAME[next]}${nextAmtlich} umstellen`}
      title={`${SCORING_TITLE[scoring]}${amtlich}`}
      onClick={() => onChange(next)}
      data={{ "data-scoring-chip": "", "data-scoring": scoring }}
      className={className}
    >
      {texts[scoring]}
    </SwitchChip>
  )
}
