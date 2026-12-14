import { cn } from "@vereinsheim/lib/utils"
import { Trophy } from "lucide-react"
import { missingReason } from "@/lib/help/missing"
import type { PlayoffMatchItem } from "@/lib/playoffs/types"
import { SLOT_H, SLOT_W, WINNER_STYLE, type SlotPreview } from "./constants"

export function BracketSlot({
  match,
  preview,
}: {
  match?: PlayoffMatchItem
  preview?: SlotPreview
}) {
  if (!match) {
    const hasPreview = preview?.nameA || preview?.nameB
    return (
      <div
        style={{ height: SLOT_H, width: SLOT_W }}
        className={cn(
          "rounded-xl border border-dashed border-line-strong",
          hasPreview && "bg-card/50"
        )}
      >
        {hasPreview ? (
          <div className="flex h-full flex-col divide-y divide-border/50">
            {([preview.nameA, preview.nameB] as const).map((name, i) => (
              <div key={i} className="flex flex-1 items-center px-2.5">
                {/* der Strich ist Teil des Baums, den der Abgleich (`tools/pruefen-ringwerk`, BRACKET) Zeichen für
                    Zeichen liest; der Grund steht deshalb nur im Tooltip */}
                <span
                  title={name ? undefined : missingReason("notYetKnown")}
                  className="min-w-0 truncate text-xs text-muted-foreground italic"
                >
                  {name ?? "—"}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Ausstehend
          </div>
        )}
      </div>
    )
  }

  const nameA = `${match.participantA.firstName} ${match.participantA.lastName}`
  const nameB = `${match.participantB.firstName} ${match.participantB.lastName}`
  const winnerId =
    match.winsA > match.winsB
      ? match.participantA.id
      : match.winsB > match.winsA
        ? match.participantB.id
        : null

  return (
    <div
      style={{ height: SLOT_H, width: SLOT_W }}
      className={cn(
        "overflow-hidden rounded-xl border border-line-strong bg-card shadow-sm",
        match.status === "COMPLETED" && "border-border"
      )}
    >
      <div className="flex h-full flex-col divide-y divide-border">
        {(
          [
            { name: nameA, wins: match.winsA, id: match.participantA.id },
            { name: nameB, wins: match.winsB, id: match.participantB.id },
          ] as const
        ).map(({ name, wins, id }) => {
          const isWinner = winnerId === id
          // Pokal und „Sieg“ erst, wenn das Match entschieden ist; wer nur führt, steht in voller Schrift
          const won = isWinner && match.status === "COMPLETED"
          const style = WINNER_STYLE[match.round]
          return (
            <div
              key={id}
              className={cn(
                "flex flex-1 items-center justify-between gap-1 px-2.5",
                isWinner && style?.row
              )}
            >
              {/* der Sieger in voller Schrift, fett und mit Pokal in der Farbe der Runde: Silber allein läge in hell fast
                  auf dem Grau des Verlierers */}
              <span
                className={cn(
                  "flex min-w-0 items-center gap-1 text-xs",
                  won
                    ? "font-semibold text-foreground"
                    : isWinner
                      ? "font-medium text-foreground"
                      : "font-medium text-muted-foreground"
                )}
              >
                {won && (
                  <Trophy
                    role="img"
                    aria-label="Sieg"
                    className={cn("size-3 shrink-0", style?.text)}
                  />
                )}
                <span className="truncate">{name}</span>
              </span>
              <span
                className={cn(
                  "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold tabular-nums",
                  isWinner ? style?.badge : "text-muted-foreground"
                )}
              >
                {wins}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
