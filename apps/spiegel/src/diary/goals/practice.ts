// Welche Scheibe eines Eintrags womit geübt ist. Rein: Die Wahl je Scheibe steht in `DiaryCardPractice`, die Vorgabe
// des Abends in `DiaryEntry.practiceGoalId`. „Geübt“ ist nur eine Markierung für „Beim Üben“; jedes Ziel misst
// weiter alle Scheiben.

/**
 * je Scheibe des Eintrags (in zeitlicher Folge) das geübte Ziel; null heißt nichts geübt. Es gilt die eigene Wahl,
 * sonst die der vorigen Scheibe, die kein Einschießen ist, sonst die Vorgabe des Abends. Einschießen ohne eigene Wahl
 * ist nichts geübt und reicht nichts weiter. Ein Ziel, das nicht gilt (Papierkorb, andere Disziplin, ohne Messung), ist
 * nichts geübt und reicht so weiter.
 */
export function practiceOf(
  cards: readonly { id: string; warmup: boolean }[],
  rows: ReadonlyMap<string, string | null>,
  entryDefault: string | null,
  valid: ReadonlySet<string>
): Map<string, string | null> {
  const out = new Map<string, string | null>()
  const checked = (goalId: string | null) => (goalId !== null && valid.has(goalId) ? goalId : null)
  let carried = checked(entryDefault)
  for (const card of cards) {
    if (rows.has(card.id)) {
      const chosen = checked(rows.get(card.id) ?? null)
      out.set(card.id, chosen)
      if (!card.warmup) carried = chosen
      continue
    }
    out.set(card.id, card.warmup ? null : carried)
  }
  return out
}
