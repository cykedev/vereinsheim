"use client"

import type { TargetImage } from "@vereinsheim/shot-core/targets"

import type { CardEntryInfo } from "@/lib/entered/queries"
import type { CardEvidenceInfo } from "@/lib/evidence/queries"
import type { ShotChoice } from "@/lib/excluded-shots/rules"
import type { CardFetchInfo } from "@/lib/fetch-card/queries"
import type { PartLine } from "@/lib/part-line"
import type { Share } from "@/lib/share-actions"

import { CardCounts } from "./CardCounts"
import { CardDiscipline } from "./CardDiscipline"
import { CardEntry } from "./CardEntry"
import { CardEvidence } from "./CardEvidence"
import { CardFetch } from "./CardFetch"
import { CardPlace } from "./CardPlace"
import { CardPrintout } from "./CardPrintout"
import { CardShotsOut } from "./CardShotsOut"
import { DeleteCard } from "./DeleteCard"
import { PartLineRow } from "./PartLineRow"
import { ShareCard } from "./ShareCard"

/**
 * Kasten „Diese Scheibe“ am Ende der Seite einer Scheibe, nur für den Besitzer: Eintrag (eingetragene Scheiben), Ausdruck
 * (mit ID oder PDF), der Auftrag an die Anlage (solange es etwas zu sagen gibt), Ort (jede Scheibe ohne Brücke), Belege
 * (jede Scheibe), Disziplin, Schüsse (gemessene Scheiben: fremde herausnehmen, SF-12), Mitzählen (ob die Scheibe
 * zählt), Teilen und Löschen als Zeilen, fachlich vor destruktiv.
 * Am Ende statt oben (Ausnahme zu conventions §2): Der Kopf der Seite ist voll, die Aktionen braucht man selten, und
 * jede Zeile zeigt, was gerade gilt.
 */
export function CardActions({
  cardId,
  when,
  timeZone,
  discipline,
  fetch,
  entry,
  evidence = [],
  shots = null,
  excluded = false,
  share,
  onShareChange,
  back,
  lines = [],
}: {
  cardId: string
  /** Tag und Uhrzeit der Scheibe wie in Listen, für die Rückfragen */
  when: string
  timeZone: string
  discipline: Omit<Parameters<typeof CardDiscipline>[0], "cardId" | "when">
  /** Ausdruck und Holen (`cardFetchInfo`); null ohne */
  fetch: CardFetchInfo | null
  /** Eintrag und Ort (`cardEntryInfo`); null bei Scheiben der Anlage */
  entry?: CardEntryInfo | null
  /** die Belege in der Folge des Anhängens (`cardEvidenceList`) */
  evidence?: readonly CardEvidenceInfo[]
  /** die Schüsse zum Herausnehmen (`cardShotChoices`) mit dem Scheibenbild; null ohne gemessene Schüsse */
  shots?: { choices: readonly ShotChoice[]; target: TargetImage } | null
  /** die Scheibe zählt nicht (vom Schützen gesetzt) */
  excluded?: boolean
  share: Share | null
  onShareChange: (share: Share | null) => void
  /** der Rückweg nach dem Löschen */
  back: string
  /** Zeilen anderer Teile (das Tagebuch), ganz oben als erste fachliche Zeilen */
  lines?: readonly PartLine[]
}) {
  return (
    <section
      data-card-actions
      aria-labelledby="card-actions-title"
      className="rounded-2xl border border-border bg-card p-4"
    >
      <h2 id="card-actions-title" className="mb-3 text-[15px] font-semibold">
        Diese Scheibe
      </h2>
      <div className="grid divide-y divide-border">
        {lines.map((line) => (
          <PartLineRow key={line.key} line={line} />
        ))}
        {entry?.entered && (
          <CardEntry cardId={cardId} from={entry.entered.from} editable={entry.entered.editable} />
        )}
        {fetch && (fetch.hex || fetch.printouts.length > 0) && (
          <CardPrintout hex={fetch.hex} printouts={fetch.printouts} timeZone={timeZone} />
        )}
        {fetch?.request && <CardFetch request={fetch.request} when={when} />}
        {entry && <CardPlace cardId={cardId} place={entry.place} places={entry.places} />}
        <CardEvidence cardId={cardId} when={when} evidence={evidence} timeZone={timeZone} />
        <CardDiscipline cardId={cardId} when={when} {...discipline} />
        {shots && shots.choices.length > 0 && (
          <CardShotsOut
            cardId={cardId}
            when={when}
            timeZone={timeZone}
            target={shots.target}
            choices={shots.choices}
          />
        )}
        <CardCounts cardId={cardId} when={when} excluded={excluded} />
        <ShareCard
          cardId={cardId}
          when={when}
          share={share}
          onChange={onShareChange}
          timeZone={timeZone}
        />
        <DeleteCard cardId={cardId} when={when} back={back} shared={share !== null} />
      </div>
    </section>
  )
}
