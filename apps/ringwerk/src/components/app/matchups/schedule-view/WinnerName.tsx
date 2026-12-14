import { Trophy } from "lucide-react"

/**
 * der Name eines Teilnehmers in einer Paarung; der Sieger mit Pokal und fett, damit er auch ohne die grüne Tönung der
 * Zelle zu erkennen ist (Farbe nie allein). Der Pokal sagt „Sieg“ für Screenreader, ohne Text in der Zeile
 */
export function WinnerName({ name, winner }: { name: string; winner: boolean }) {
  if (!winner) return <span className="font-medium">{name}</span>
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold">
      <Trophy role="img" aria-label="Sieg" className="size-3.5 shrink-0 text-success" />
      {name}
    </span>
  )
}
