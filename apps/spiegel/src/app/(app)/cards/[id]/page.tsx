import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"

import { TARGETS } from "@vereinsheim/shot-core/targets"
import { contextCardIds, neighbours } from "@vereinsheim/shot-ui/nav/context"
import { routeFromUrl } from "@vereinsheim/shot-ui/nav/routes"

import { CardScreen } from "@/components/card/CardScreen"
import { requireSession } from "@/lib/auth-helpers"
import { db } from "@/lib/db"
import {
  cardWithShots,
  disciplineOptions,
  ownCardShare,
  ownCardState,
  ownerCards,
  previousInFamily,
} from "@/lib/db/reads"
import { cardEntryInfo } from "@/lib/entered/queries"
import { cardEvidenceList } from "@/lib/evidence/queries"
import { cardShotChoices } from "@/lib/excluded-shots/queries"
import { cardFetchInfo } from "@/lib/fetch-card/queries"
import { pageContext } from "@/lib/page-context"
import { listable, withFamily } from "@/lib/pages"
import { searchOf } from "@/lib/search"
import { targetDisplay } from "@/lib/target-display"
import { cardLines } from "@/parts/lines"

export const metadata: Metadata = { title: "Scheibe" }

// Seite einer Scheibe: nur die eigene; Rückweg und Blättern im Kontext der Herkunft (Liste, Start, Fortschritt), dazu
// der Link zum Teilen, die Disziplinen, die der Schütze wählen kann, Ausdruck und Holen und die Schüsse zum Herausnehmen
export default async function CardRoutePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const session = await requireSession()
  const { id } = await params
  const ownerId = session.user.id
  const card = await cardWithShots(db, { cardId: id, ownerId })
  if (!card?.targetId) {
    // eine eigene im Papierkorb (alte Adresse, Zurück nach dem Löschen): dorthin statt 404
    if (!card && (await ownCardState(db, { cardId: id, ownerId })) === "trash")
      redirect("/profile/trash")
    notFound()
  }

  const route = routeFromUrl(`/cards/${encodeURIComponent(id)}`, searchOf(await searchParams), "")
  if (route.page !== "card") notFound()
  const context = await pageContext(ownerId)
  // die Scheibe davor in derselben Familie, für den Weg auf die Seite Vergleichen
  const previous = card.family
    ? await previousInFamily(db, {
        ownerId,
        family: card.family.slug,
        startedAtMs: card.startedAtMs,
        id: card.id,
      })
    : null
  // der Kontext zum Blättern aus den Projektionen der eigenen Scheiben (ohne Schüsse), nur mit Herkunft
  const ids =
    route.origin === null
      ? null
      : contextCardIds(route, {
          cards: withFamily(listable(await ownerCards(db, { ownerId }))),
          nowMs: context.nowMs,
          timeZone: context.timeZone,
          named: context.named,
        })
  return (
    <CardScreen
      card={card}
      target={TARGETS[card.targetId]}
      route={route}
      own={{
        near: ids ? neighbours(ids, id) : null,
        paging: ids !== null,
        share: await ownCardShare(db, { cardId: id, ownerId }),
        previous,
        disciplines: await disciplineOptions(db, { cardId: id, ownerId }),
        fetch: await cardFetchInfo(db, { cardId: id, ownerId }),
        entry: await cardEntryInfo(db, { cardId: id, ownerId, timeZone: context.timeZone }),
        evidence: await cardEvidenceList(db, { cardId: id, ownerId }),
        shotChoices: await cardShotChoices(db, { cardId: id, ownerId }),
        lines: await cardLines(db, { ownerId, cardId: id, timeZone: context.timeZone }),
      }}
      path={`/cards/${encodeURIComponent(id)}`}
      context={context}
      display={await targetDisplay()}
      // je Scheibe neu eingehängt: Blättern bleibt in derselben Route, und Reiter, Wahl und Lineal gehören zur Scheibe
      key={card.id}
    />
  )
}
