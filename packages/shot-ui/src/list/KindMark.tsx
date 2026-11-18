import { Trophy } from "lucide-react"

import { EXCLUDED_WORD } from "../period/excluded"
import type { CardKind } from "../period/model"

/** voller Name der Art, für Screenreader, Titel und Namen von Links */
export const KIND_TEXT: Readonly<Record<CardKind, string>> = {
  training: "Training",
  competition: "Wettkampf",
  probe: "Training nur Probe",
  "competition-probe": "Wettkampf nur Probe",
}

/**
 * Wörter unter oder statt der Art mit weichen Trennstellen: Die Spalte „Art“ bleibt am Telefon so schmal wie mit
 * „Probe“, sonst läuft die Tabelle bei 360 px in ihrer Karte über
 */
const NARROW_WORDS: Readonly<Record<string, string>> = {
  Einschießen: "Ein\u00adschie\u00adßen",
  "vom Ausdruck": "vom Aus\u00addruck",
  eingetragen: "ein\u00adge\u00adtra\u00adgen",
}

/** ein Wort für die Spalte „Art“, mit Trennstellen, wo es sie braucht */
export const narrowWord = (word: string) => NARROW_WORDS[word] ?? word

/**
 * Art einer Scheibe in einer Zeile der Listen: Wettkampf als goldener Pokal (wie der Kreis der Art), Training ohne
 * Zeichen (das Übliche), nur aus Probe dahinter das Wort „Probe“, auch beim Wettkampf; Einschießen (immer nur Probe)
 * statt „Probe“ das Wort „Einschießen“, mit Trennstellen, damit die Spalte nicht breiter wird als mit „Probe“. Eine
 * Scheibe, die nicht zählt, trägt in jeder Art statt dieser Wörter „zählt nicht“ (der stärkere Grund). Den vollen Namen
 * hört der Screenreader.
 */
export function KindMark({
  kind,
  warmup = false,
  excluded = false,
}: {
  kind: CardKind
  warmup?: boolean
  excluded?: boolean
}) {
  const competition = kind === "competition" || kind === "competition-probe"
  const probe = kind === "probe" || kind === "competition-probe"
  const name = `${KIND_TEXT[kind]}${excluded ? `, ${EXCLUDED_WORD}` : warmup ? ", Einschießen" : ""}`
  const word = excluded ? (
    <span data-excluded-word>{EXCLUDED_WORD}</span>
  ) : probe && warmup ? (
    <span data-warmup-word>{narrowWord("Einschießen")}</span>
  ) : probe ? (
    "Probe"
  ) : null
  // der Name als Tooltip am sichtbaren Zeichen, das Screenreader übergehen: sie hören ihn einmal
  return (
    <span data-kind={kind}>
      {(competition || word) && (
        <span aria-hidden="true" title={name}>
          {competition && <Trophy className="inline size-4 align-[-3px] text-gold" />}
          {competition && word && " "}
          {word}
        </span>
      )}
      <span className="sr-only">{name}</span>
    </span>
  )
}
