"use client"

import type { PeriodCard } from "@vereinsheim/shot-core/analysis"

import { SwitchChip } from "./SwitchChip"

type Kind = PeriodCard["kind"]

const NAME: Readonly<Record<Kind, string>> = { training: "Training", competition: "Wettkampf" }

export interface KindChipProps {
  kind: Kind
  onChange: (kind: Kind) => void
  className?: string
}

/**
 * Art der Scheibe als Wechsel-Chip in Worten, gebaut wie der Chip der Wertung: „Training“ neutral, „Wettkampf“ golden
 * getönt; ein Tippen stellt auf die andere. Auf jeder eigenen Scheibe, auch nur aus Probe.
 */
export function KindChip({ kind, onChange, className }: KindChipProps) {
  const next: Kind = kind === "competition" ? "training" : "competition"
  return (
    <SwitchChip
      label={`Art: ${NAME[kind]}, auf ${NAME[next]} umstellen`}
      title={NAME[kind]}
      tone={kind === "competition" ? "gold" : "neutral"}
      onClick={() => onChange(next)}
      data={{ "data-kind-chip": "", "data-kind": kind }}
      className={className}
    >
      {NAME[kind]}
    </SwitchChip>
  )
}
