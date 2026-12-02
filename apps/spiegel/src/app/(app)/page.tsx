import { StartScreen } from "@/components/start/StartScreen"
import { requireSession } from "@/lib/auth-helpers"
import { db } from "@/lib/db"
import { pendingFirstCards, waitingForDiscipline } from "@/lib/db/reads"
import { openItems, pendingItems } from "@/lib/open"
import { startPageData } from "@/lib/overview"
import { startLines } from "@/parts/lines"
import { startParts } from "@/parts/start"
import { pageContext } from "@/lib/page-context"

// Start: der letzte Abend, die Ziele (aus dem Tagebuch über `@/parts/start`), „Dein Muster“ und die Form, nur aus den
// eigenen Scheiben. Gerechnet auf dem Server aus den Projektionen (ADR-031); an den Browser gehen das Modell, die Sätze
// des Musters und die Lagen der Scheiben des Abends.
export default async function StartRoute() {
  const session = await requireSession()
  const context = await pageContext(session.user.id)
  const [{ model, marks, families, pattern }, pending, waiting, parts] = await Promise.all([
    startPageData(db, session.user.id, context),
    pendingFirstCards(db, session.user.id),
    waitingForDiscipline(db, session.user.id),
    startParts(db, session.user.id, context.timeZone),
  ])
  const open = openItems(pendingItems(pending, context.timeZone))
  const lines = await startLines(db, {
    ownerId: session.user.id,
    blocks: model.blocks.map((block) => ({
      day: block.day,
      familySlug: block.family,
      cardIds: [...block.rows].sort((a, b) => a.startedAtMs - b.startedAtMs).map((row) => row.id),
    })),
    timeZone: context.timeZone,
  })
  return (
    <StartScreen
      model={model}
      marks={marks}
      families={families}
      context={context}
      open={open}
      waiting={waiting}
      lines={lines}
      goals={parts.goals}
      pattern={pattern}
    />
  )
}
