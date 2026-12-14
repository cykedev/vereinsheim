/** Legende der Ringfarben: je ein Punkt in der Farbe von 10, 9, 8 und 7 und weniger, mit der Zahl daneben */
export function ScoreLegend() {
  const steps = [
    ["10", "bg-score-10"],
    ["9", "bg-score-9"],
    ["8", "bg-score-8"],
    ["≤ 7", "bg-score-7"],
  ] as const
  return (
    <div
      data-score-legend
      role="group"
      aria-label="Farben der Ringe"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground tabular-nums"
    >
      {steps.map(([label, color]) => (
        <span key={label} className="inline-flex items-center gap-1">
          <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${color}`} />
          {label}
        </span>
      ))}
    </div>
  )
}
