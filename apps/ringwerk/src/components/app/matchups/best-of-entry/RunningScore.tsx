import { Trophy } from "lucide-react"

/** der Pokal vor dem Sieger, sobald das Match entschieden ist: Farbe nie allein */
const WON = <Trophy role="img" aria-label="Sieg" className="size-3.5 shrink-0" />

interface Props {
  homeId: string
  awayId: string
  homeName: string
  awayName: string
  homeWins: number
  awayWins: number
  winnerId: string | null
}

// Laufender Spielstand; der Sieger mit Pokal, fett und grün, sobald das Match entschieden ist.
export function RunningScore({
  homeId,
  awayId,
  homeName,
  awayName,
  homeWins,
  awayWins,
  winnerId,
}: Props) {
  return (
    <div className="flex items-center gap-2 rounded-md bg-muted/30 px-3 py-2">
      <span
        className={`flex min-w-0 flex-1 items-center gap-1.5 text-sm ${winnerId === homeId ? "font-semibold text-success" : "font-medium"}`}
      >
        {winnerId === homeId && WON}
        <span className="truncate">{homeName}</span>
      </span>
      <span className="shrink-0 text-lg font-bold tabular-nums">
        {homeWins} : {awayWins}
      </span>
      <span
        className={`flex min-w-0 flex-1 items-center justify-end gap-1.5 text-sm ${winnerId === awayId ? "font-semibold text-success" : "font-medium"}`}
      >
        {winnerId === awayId && WON}
        <span className="truncate">{awayName}</span>
      </span>
    </div>
  )
}
