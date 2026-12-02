// Folgen jeder Aktion in Alltagsworten: „Kein Knopf ohne Folge“. Eine Quelle für Dialoge und Tests; die Komponenten
// erfinden keine Texte. Ohne Pronomen für Personen: Spiegel kennt Namen, kein Geschlecht. Reine Funktionen.
//
// Der Wortlaut folgt den Schreibregeln ([[conventions]] §10): erst sagen, was vorher war, ein Gedanke pro Satz, keine
// Semikolons, die Wörter des Users statt der des Codes (Sportpassnummer, zurückweisen, wieder zulassen, Spiegel holt).
// Ein Test hält die alten Wörter fern (`consequences.test.ts`, „Schreibregeln“).

import { forbiddenWords } from "@vereinsheim/lib/wording"
import type { Decision } from "@vereinsheim/ui/design2/decision-dialog"

import { schuesse, timeSpan } from "../excluded-shots/texts"

/**
 * Was in keinem sichtbaren Text stehen darf: die Grundregel (`@vereinsheim/lib/wording`: Semikolon, drei Punkte) und
 * die alten Wörter des Codes, auch „Rangliste“ (in der Oberfläche „Liste“). Die Tests der Dialoge, Erklärungen,
 * Zustände und der Übersicht prüfen dagegen.
 */
export const OLD_WORDS = forbiddenWords(
  /SportpassI[Dd]|Sportpass-ID|\bMeldung|\bAblage|[Kk]oppe?l|Rückstau|[Nn]achlad|[Nn]achgelad|Grabstein|[Ss]perre|[Rr]angliste/
)

export type { Decision }

const scheiben = (n: number) => (n === 1 ? "1 Scheibe" : `${n} Scheiben`)

/** Tag und Uhrzeit wie in Listen („Di 13.10.2026 · 19:12“) im Satz: „Di 13.10.2026 um 19:12“ */
const spoken = (evening: string) => evening.replace(" · ", " um ")

export function consentConfirm({
  who,
  sportpassId,
  returned = false,
  accountActive = true,
  historyOpen = true,
  notMine = 0,
}: {
  who: string
  sportpassId: string
  /** nach „Nicht meine“ bei der jüngsten Scheibe zurück beim Admin */
  returned?: boolean
  /** ein deaktiviertes Konto bekommt nichts, auch bestätigt */
  accountActive?: boolean
  /** die älteren Scheiben sind noch nicht geholt: Nach dem Bestätigen holt Spiegel sie */
  historyOpen?: boolean
  /** Scheiben unter der Nummer, als „nicht meine“ zurückgewiesen */
  notMine?: number
}): Decision {
  return {
    title: `Sportpassnummer von ${who} bestätigen?`,
    about: returned
      ? `${who} hat die jüngste Scheibe unter der Sportpassnummer ${sportpassId} als „nicht meine“ zurückgewiesen. Spiegel hat die wartenden Scheiben gelöscht und die Nummer wieder dir zur Prüfung gegeben.`
      : `${who} hat die Sportpassnummer ${sportpassId} eingetragen und möchte die eigenen Scheiben automatisch in Spiegel bekommen.`,
    check: returned
      ? `Gehört ${sportpassId} wirklich zu ${who}? Vielleicht hat jemand am Stand einen fremden Namen gewählt. Wenn die Nummer nicht passt: ablehnen.`
      : `Gehört ${sportpassId} in der Meyton-Schützenverwaltung zu ${who}? Wenn nicht: ablehnen.`,
    happens: [
      // bei deaktiviertem Konto zuerst das, sonst widerspräche der erste Satz dem letzten
      ...(accountActive
        ? [
            "Spiegel holt ab jetzt jede Scheibe, die unter dieser Nummer geschossen wird. Läuft die Brücke gerade, dauert das wenige Minuten.",
          ]
        : [
            `Das Konto von ${who} ist deaktiviert. Solange das so bleibt, holt Spiegel nichts. Danach holt Spiegel jede Scheibe, die unter dieser Nummer geschossen wird.`,
          ]),
      // das Holen älterer Scheiben: nur, solange es noch offen ist (nach „nicht meine“ oft schon erledigt, nach dem
      // Wiederzulassen wieder offen)
      ...(historyOpen
        ? [
            "Auch ältere Scheiben unter dieser Nummer holt Spiegel, soweit die Meyton-Anlage sie noch hat. Das passiert, sobald die Anlage an ist.",
          ]
        : []),
      `${who} bestätigt die jüngste Scheibe einmal in der App unter „Offen“. Erst danach erscheinen alle im Konto.`,
    ],
    notHappening: [
      `Du siehst die Schüsse von ${who} nicht.`,
      "Scheiben mit verdeckter Wertung (etwa beim Königsschießen) holt Spiegel nie.",
      `Was ${who} gelöscht hat, kommt nicht wieder.`,
      ...(notMine
        ? [
            `${notMine === 1 ? "Die 1 zurückgewiesene Scheibe („nicht meine“) kommt" : `Die ${notMine} zurückgewiesenen Scheiben („nicht meine“) kommen`} nicht wieder, außer du lässt sie wieder zu.`,
          ]
        : []),
    ],
    undo: `Jederzeit mit „Entfernen“. Scheiben, die schon da sind, bleiben bei ${who}.`,
    confirmLabel: "Nummer bestätigen",
    destructive: false,
  }
}

/** ablehnen gibt es nur für offene Zustimmungen: Es wurde noch nichts geholt */
export function consentReject({
  who,
  sportpassId,
}: {
  who: string
  sportpassId: string
}): Decision {
  return {
    title: `Sportpassnummer von ${who} ablehnen?`,
    about: `${who} hat die Sportpassnummer ${sportpassId} eingetragen.`,
    happens: [
      "Spiegel holt unter dieser Nummer keine Scheiben.",
      `${who} sieht im Profil „abgelehnt“. Danach kann ${who} die Zeile entfernen und die Nummer neu eintragen.`,
    ],
    notHappening: ["Es wird nichts gelöscht."],
    undo: `Trägt ${who} die Nummer neu ein, kannst du sie bestätigen.`,
    confirmLabel: "Ablehnen",
    destructive: true,
  }
}

export function consentRemove({
  who,
  sportpassId,
}: {
  who: string
  sportpassId: string
}): Decision {
  return {
    title: `Sportpassnummer von ${who} entfernen?`,
    about: `Die Sportpassnummer ${sportpassId} wird vom Konto von ${who} getrennt.`,
    happens: [
      "Ab sofort holt Spiegel unter dieser Nummer nichts mehr.",
      "Die Nummer ist wieder frei. Jedes Konto kann sie neu eintragen.",
    ],
    notHappening: [
      `Scheiben, die schon da sind, bleiben bei ${who}. Löschen kann sie nur ${who} selbst.`,
    ],
    undo: `${who} trägt die Nummer im Profil neu ein, und du bestätigst sie.`,
    confirmLabel: "Entfernen",
    destructive: true,
  }
}

export function bridgeRevoke({ device }: { device: string }): Decision {
  return {
    title: `Brücke „${device}“ trennen?`,
    about: `Das Gerät „${device}“ schickt Scheiben an Spiegel.`,
    happens: ["Ab sofort nimmt Spiegel von diesem Gerät nichts mehr an."],
    notHappening: ["Es wird keine Scheibe gelöscht.", "Andere Brücken laufen weiter."],
    undo: "Nicht möglich. Um das Gerät wieder zu nutzen, verbinde es mit einem neuen Code.",
    confirmLabel: "Trennen",
    destructive: true,
  }
}

/** eine getrennte Brücke entfernen */
export function bridgeRemove({ device }: { device: string }): Decision {
  return {
    title: `Getrennte Brücke „${device}“ entfernen?`,
    about: `Das Gerät „${device}“ ist getrennt und schickt nichts mehr.`,
    // nicht „aus dieser Liste“: Auf der Seite heißen auch die Listen aus Meyton so
    happens: ["Es steht dann nicht mehr unter „Brücke im Schützenhaus“."],
    notHappening: [
      "Es wird keine Scheibe gelöscht.",
      "Was das Gerät geschickt hat, bleibt in Spiegel.",
    ],
    undo: "Nicht möglich. Das Gerät lässt sich mit einem neuen Code wieder verbinden.",
    confirmLabel: "Entfernen",
    destructive: true,
  }
}

export type RankingChoice = "training" | "competition" | "open"

const RANKING_WORDS: Record<RankingChoice, { title: string; label: string }> = {
  competition: { title: "als Wettkampf zählen", label: "Als Wettkampf zählen" },
  training: { title: "als Training zählen", label: "Als Training zählen" },
  open: { title: "nicht festlegen", label: "Nicht festlegen" },
}

/**
 * was mit den Scheiben der Liste geschieht, als Ende des Satzes „Diese Scheiben … “. Die Wertung hängt nicht an der Art
 * (sie kommt von der Disziplin), deshalb sagt der Dialog dazu nichts.
 */
const RANKING_HAPPENS: Record<RankingChoice, string> = {
  competition: "zählen als Wettkampf, in den Scheiben und im Fortschritt.",
  training: "zählen als Training, in den Scheiben und im Fortschritt.",
  open: "zählen dann so, wie Meyton sie vermerkt. Meist ist das Training.",
}

export function rankingKind({
  ranking,
  cards,
  kind,
}: {
  ranking: string
  /** Scheiben in Spiegel in dieser Liste (nicht gelöscht) */
  cards: number
  kind: RankingChoice
}): Decision {
  const counts = RANKING_HAPPENS[kind]
  return {
    title: `„${ranking}“ ${RANKING_WORDS[kind].title}?`,
    about: cards
      ? `In Spiegel ${cards === 1 ? "gehört" : "gehören"} ${scheiben(cards)} zur Liste „${ranking}“.`
      : `Noch keine Scheibe in Spiegel gehört zur Liste „${ranking}“.`,
    happens: [
      `${cards ? (cards === 1 ? "Diese Scheibe" : `Diese ${cards} Scheiben`) : "Ihre Scheiben"} und alle neuen dieser Liste ${counts}`,
    ],
    notHappening: [
      "Hat ein Schütze eine Scheibe selbst umgestellt, bleibt es dabei.",
      "Eine Scheibe nur mit Probeschüssen behält ihre Art.",
      "An den Schüssen ändert sich nichts.",
    ],
    undo: "Jederzeit hier wieder umstellen.",
    confirmLabel: RANKING_WORDS[kind].label,
    destructive: false,
  }
}

/** was am Konto geändert wird; nur diese Felder haben Folgen, Name und E-Mail nicht */
export interface AccountChanges {
  role?: "ADMIN" | "USER"
  active?: boolean
  password?: boolean
}

/** was ein Formular gegenüber dem gespeicherten Konto ändert; nur Rolle, Status und Passwort zählen */
export function accountChangesOf(
  saved: { role: "ADMIN" | "USER"; isActive: boolean },
  form: { role: "ADMIN" | "USER"; active: boolean; password: string }
): AccountChanges {
  return {
    ...(form.role !== saved.role ? { role: form.role } : {}),
    ...(form.active !== saved.isActive ? { active: form.active } : {}),
    ...(form.password !== "" ? { password: true } : {}),
  }
}

/** Konto ändern: nur bei Rolle, Status oder Passwort ein Entscheid, sonst null */
export function accountChange({
  who,
  changes,
}: {
  who: string
  changes: AccountChanges
}): Decision | null {
  const { role, active, password } = changes
  if (role === undefined && active === undefined && !password) return null
  const happens: string[] = []
  const notHappening: string[] = []
  if (role === "ADMIN")
    happens.push(
      `${who} kann dann Konten, Sportpassnummern und die Brücke verwalten. Fremde Schüsse sieht auch ein Admin nie.`
    )
  if (role === "USER") happens.push(`${who} kommt nicht mehr in den Admin-Bereich.`)
  if (active === false) {
    happens.push(
      `${who} kann sich nicht mehr anmelden.`,
      `Spiegel holt keine Scheiben mehr für ${who}.`
    )
    notHappening.push("Scheiben und Sportpassnummern bleiben. Es wird nichts gelöscht.")
  }
  if (active === true)
    happens.push(`${who} kann sich wieder anmelden. Bestätigte Sportpassnummern gelten wieder.`)
  if (password)
    happens.push(
      `${who} wird abgemeldet. Bei der nächsten Anmeldung muss ${who} das neue Passwort durch ein eigenes ersetzen. Vorher ist nichts zu sehen.`
    )
  // Rolle und Deaktivieren beenden die Sitzungen (ein deaktiviertes Konto hat keine); das neue Passwort sagt es selbst
  else if (role !== undefined || active === false) happens.push(`${who} wird abgemeldet.`)
  return {
    title: `Konto von ${who} ändern?`,
    about: `Du änderst bei ${who}: ${[
      role !== undefined ? "Rolle" : null,
      active !== undefined ? "Status" : null,
      password ? "Passwort" : null,
    ]
      .filter(Boolean)
      .join(", ")}.`,
    ...(password ? { check: "Gib das neue Passwort persönlich weiter, nicht per Mail." } : {}),
    happens,
    notHappening,
    undo: [
      active === false ? "Das Konto wieder aktivieren." : null,
      active === true ? "Das Konto wieder deaktivieren." : null,
      role !== undefined ? "Die Rolle hier zurückstellen." : null,
      password
        ? "Das alte Passwort lässt sich nicht zurückholen. Du kannst jederzeit ein neues setzen."
        : null,
    ]
      .filter(Boolean)
      .join(" "),
    confirmLabel: "Speichern",
    destructive: active === false,
  }
}

export function ownConsentRevoke({
  sportpassId,
  status = "active",
}: {
  sportpassId: string
  /** nur eine aktive hat schon Scheiben gebracht */
  status?: "requested" | "active" | "returned"
}): Decision {
  return {
    title: `Zustimmung für ${sportpassId} widerrufen?`,
    about:
      status === "active"
        ? `Scheiben mit der Sportpassnummer ${sportpassId} kommen bisher von selbst in dein Konto.`
        : status === "requested"
          ? `Du hast für die Sportpassnummer ${sportpassId} zugestimmt. Ein Admin hat die Nummer noch nicht geprüft.`
          : `Ein Admin prüft die Sportpassnummer ${sportpassId} gerade noch einmal.`,
    happens: ["Ab sofort kommen keine neuen Scheiben mehr unter dieser Nummer."],
    notHappening: ["Scheiben, die schon da sind, bleiben, bis du sie löschst."],
    undo: "Neu zustimmen. Ein Admin prüft die Nummer dann noch einmal.",
    confirmLabel: "Widerrufen",
    destructive: true,
  }
}

export function ownRejectionRemove(): Decision {
  return {
    title: "Abgelehnte Nummer entfernen?",
    about: "Ein Admin hat diese Sportpassnummer abgelehnt.",
    happens: ["Die Zeile verschwindet. Danach kannst du die Nummer neu eintragen."],
    notHappening: ["Scheiben kommen erst, wenn ein Admin die neu eingetragene Nummer bestätigt."],
    undo: "Nicht nötig.",
    confirmLabel: "Entfernen",
    destructive: false,
  }
}

export function notMine({
  evening,
  more,
  sportpassId,
}: {
  evening: string
  more: number
  /** null: die Scheibe trug keine Sportpassnummer; dann geht keine Zustimmung zurück */
  sportpassId: string | null
}): Decision {
  const several = more > 0
  const under = sportpassId ? `unter deiner Sportpassnummer ${sportpassId}` : "ohne Sportpassnummer"
  return {
    title: "Nicht deine Scheibe?",
    about: `Die Scheibe vom ${spoken(evening)} kam ${under}.${several ? ` Mit ihr ${more === 1 ? "wartet 1 weitere" : `warten ${more} weitere`}.` : ""}`,
    happens: [
      several
        ? `Spiegel löscht diese Scheibe und ${more === 1 ? "die weitere" : `die ${more} weiteren`}. Sie kommen nicht von selbst wieder.`
        : "Spiegel löscht diese Scheibe. Sie kommt nicht von selbst wieder.",
      ...(sportpassId
        ? [
            "Ein Admin prüft deine Sportpassnummer noch einmal. Bis dahin kommen keine Scheiben unter dieser Nummer.",
          ]
        : []),
    ],
    notHappening: ["Deine anderen Scheiben bleiben."],
    // ohne Nummer gibt es nichts, was ein Admin wieder zulassen könnte
    undo: sportpassId
      ? "Ein Admin kann sie wieder zulassen, solange die Nummer in deinem Profil steht. Sag dem Admin dann Bescheid."
      : "Nicht möglich.",
    confirmLabel: "Nicht meine",
    destructive: true,
  }
}

/** eine eigene Scheibe in den Papierkorb */
export function cardDelete({
  evening,
  shared = false,
}: {
  evening: string
  /** die Scheibe ist geteilt: Löschen beendet das Teilen */
  shared?: boolean
}): Decision {
  return {
    title: "Scheibe löschen?",
    about: `Du löschst die Scheibe vom ${spoken(evening)}.`,
    happens: [
      "Sie liegt 30 Tage im Papierkorb (im Profil). So lange zählt sie nirgends mit, auch nicht in Rekorden und Verläufen.",
      "Danach löscht Spiegel sie endgültig, mit allen Schüssen. Sie kommt nicht von selbst wieder.",
      ...(shared
        ? ["Der geteilte Link geht nicht mehr. Auch nach dem Wiederherstellen bleibt er aus."]
        : []),
    ],
    notHappening: ["Deine anderen Scheiben bleiben.", "An der Meyton-Anlage ändert sich nichts."],
    undo: "30 Tage lang im Papierkorb wiederherstellen.",
    confirmLabel: "Löschen",
    destructive: true,
  }
}

/** eine eigene Scheibe per Link teilen: wer den Link hat, sieht diese eine Scheibe ohne Anmeldung */
export function cardShare({ evening }: { evening: string }): Decision {
  return {
    title: "Scheibe teilen?",
    about: `Du teilst die Scheibe vom ${spoken(evening)}.`,
    check: "Den Link bekommt nur, wem du ihn schickst. Wer ihn hat, kann ihn weitergeben.",
    happens: [
      "Spiegel erstellt einen Link zu dieser einen Scheibe.",
      "Wer den Link öffnet, sieht die Scheibe mit allen Schüssen und Zahlen. Eine Anmeldung braucht es dafür nicht.",
    ],
    notHappening: [
      "Dein Name und deine Sportpassnummer stehen nicht dabei.",
      "Deine anderen Scheiben bleiben privat.",
      "Wer den Link öffnet, kann nichts ändern und nichts löschen.",
    ],
    undo: "Hier auf der Seite der Scheibe jederzeit „Teilen beenden“. Danach geht der Link nicht mehr.",
    confirmLabel: "Link erstellen",
    destructive: false,
  }
}

/** eine Scheibe aus allen Zahlen nehmen: Sie bleibt in der Liste, auf ihrer Seite und im Tagebuch */
export function cardExclude({ evening }: { evening: string }): Decision {
  return {
    title: "Nicht mitzählen?",
    about: `Die Scheibe vom ${spoken(evening)} soll nicht mehr mitzählen.`,
    check:
      "Das passt für Scheiben, bei denen es nicht auf das Ergebnis ankam, etwa ein Techniktraining.",
    happens: [
      "Die Scheibe fehlt im Fortschritt, beim Vergleichen von Zeiträumen und in der Form auf Start.",
      "Sie hält keinen Rekord und zählt für kein Ziel und nicht in der Auswertung des Tagebuchs.",
    ],
    notHappening: [
      "Die Scheibe bleibt in der Liste, leise und mit „zählt nicht“.",
      "Ihre Seite zeigt weiter alle Schüsse und die ganze Analyse.",
      "Der Eintrag im Tagebuch bleibt.",
    ],
    undo: "Hier auf der Seite der Scheibe jederzeit „Wieder mitzählen“.",
    confirmLabel: "Nicht mitzählen",
    destructive: false,
  }
}

/** eine Scheibe, die nicht zählt, wieder in die Zahlen nehmen */
export function cardInclude({ evening }: { evening: string }): Decision {
  return {
    title: "Wieder mitzählen?",
    about: `Die Scheibe vom ${spoken(evening)} zählt gerade nicht.`,
    happens: [
      "Die Scheibe zählt wieder im Fortschritt, beim Vergleichen, für Rekorde, Ziele und die Auswertung des Tagebuchs.",
    ],
    notHappening: ["An der Scheibe selbst ändert sich nichts."],
    undo: "Hier auf der Seite der Scheibe jederzeit „Nicht mitzählen“.",
    confirmLabel: "Wieder mitzählen",
    destructive: false,
  }
}

/** ein Schuss im Satz der Rückfrage: Nummer wie auf der Seite, Uhrzeit wie „20:58“ */
export interface ShotRef {
  number: number
  time: string | null
}

/** „Schuss 41“, „Schuss 41 und 42“, „Schuss 3, 41 und 42“, dazu die Zeit („beide von 20:58 Uhr“) */
function shotsPhrase(shots: readonly ShotRef[]): string {
  const sorted = [...shots].sort((a, b) => a.number - b.number)
  const numbers = sorted.map((shot) => String(shot.number))
  const list =
    numbers.length === 1
      ? numbers[0]
      : `${numbers.slice(0, -1).join(", ")} und ${numbers[numbers.length - 1]}`
  const span = timeSpan(sorted.map((shot) => shot.time))
  if (!span) return `Schuss ${list}`
  const same = sorted.every((shot) => shot.time === sorted[0].time)
  const lead = sorted.length === 1 || !same ? "" : sorted.length === 2 ? "beide " : "alle "
  return `Schuss ${list}${sorted.length === 1 ? " " : ", "}${lead}${span}`
}

/**
 * Schüsse einer gemessenen Scheibe herausnehmen oder wieder aufnehmen (SF-12): `shown` zeigt die Scheibe gerade, `all`
 * hat sie samt den bisher herausgenommenen. `out` nimmt der Schütze neu heraus, `back` wieder auf.
 */
export function cardShotsOut({
  evening,
  shown,
  all,
  out,
  back,
}: {
  evening: string
  shown: number
  all: number
  out: readonly ShotRef[]
  back: readonly ShotRef[]
}): Decision {
  const after = shown - out.length + back.length
  const has =
    shown === all
      ? `Die Scheibe vom ${spoken(evening)} hat ${schuesse(shown)}.`
      : `Die Scheibe vom ${spoken(evening)} zeigt ${shown} von ${all} Schüssen.`
  const takes = out.length ? `Du nimmst ${out.length} heraus: ${shotsPhrase(out)}.` : null
  const returns = back.length ? `Du nimmst ${back.length} wieder auf: ${shotsPhrase(back)}.` : null
  const about = [has, takes, returns].filter(Boolean).join(" ")
  const check =
    "Nimm nur Schüsse heraus, die nicht von dir sind. Etwa wenn nach dir jemand auf deinem Stand geschossen hat."

  if (back.length === 0) {
    const one = out.length === 1
    const them = one ? "dieser Schuss" : `die ${out.length}`
    return {
      title: `${schuesse(out.length)} herausnehmen?`,
      about,
      check,
      happens: [
        `Die Scheibe zeigt ${schuesse(after)}. Ergebnis, Serien und alle Zahlen rechnet Spiegel ohne ${one ? "diesen Schuss" : `die ${out.length}`} neu.`,
        `Im Fortschritt, bei Rekorden und Zielen ${one ? "zählt" : "zählen"} ${them} nicht.`,
        `Kommt die Scheibe noch einmal von der Anlage, ${one ? "bleibt" : "bleiben"} ${them} draußen.`,
      ],
      notHappening: [
        `Gelöscht wird nichts. Spiegel merkt sich nur, dass ${them} nicht ${one ? "dazugehört" : "dazugehören"}.`,
        `${one ? "Der Schuss landet" : `Die ${out.length} Schüsse landen`} bei niemandem sonst.`,
      ],
      undo: "In „Diese Scheibe“ bei „Schüsse“ nimmst du sie wieder auf.",
      confirmLabel: "Herausnehmen",
      destructive: true,
    }
  }
  if (out.length === 0) {
    const still = all - after
    return {
      title: `${schuesse(back.length)} wieder aufnehmen?`,
      about,
      happens: [
        `Die Scheibe zeigt dann wieder ${schuesse(after)}. Ergebnis, Serien und alle Zahlen rechnet Spiegel mit ${back.length === 1 ? "ihm" : "ihnen"} neu.`,
        `Im Fortschritt, bei Rekorden und Zielen ${back.length === 1 ? "zählt er" : "zählen sie"} wieder.`,
      ],
      notHappening: [
        still > 0
          ? `${still === 1 ? "Der andere herausgenommene Schuss bleibt" : `Die anderen ${still} herausgenommenen Schüsse bleiben`} draußen.`
          : "An der Meyton-Anlage ändert sich nichts.",
      ],
      undo: "In „Diese Scheibe“ bei „Schüsse“ nimmst du sie wieder heraus.",
      confirmLabel: "Wieder aufnehmen",
      destructive: false,
    }
  }
  return {
    title: "Herausgenommene Schüsse ändern?",
    about,
    check,
    happens: [
      `Die Scheibe zeigt dann ${schuesse(after)}. Ergebnis, Serien und alle Zahlen rechnet Spiegel neu.`,
      "Kommt die Scheibe noch einmal von der Anlage, bleiben die herausgenommenen draußen.",
    ],
    notHappening: [
      "Gelöscht wird nichts. Spiegel merkt sich nur, welche Schüsse nicht dazugehören.",
    ],
    undo: "In „Diese Scheibe“ bei „Schüsse“ jederzeit wieder ändern.",
    confirmLabel: "Ändern",
    destructive: true,
  }
}

/** das Teilen einer Scheibe beenden: der Link geht sofort nicht mehr */
export function cardShareStop({ evening }: { evening: string }): Decision {
  return {
    title: "Teilen beenden?",
    about: `Die Scheibe vom ${spoken(evening)} ist geteilt.`,
    happens: [
      "Der Link geht sofort nicht mehr. Wer ihn öffnet, sieht einen Hinweis statt der Scheibe.",
    ],
    notHappening: ["Die Scheibe bleibt in Spiegel, wie sie ist."],
    undo: "Neu teilen geht jederzeit. Das gibt einen neuen Link. Der alte bleibt aus.",
    confirmLabel: "Teilen beenden",
    destructive: true,
  }
}

/** eine Scheibe im Papierkorb sofort endgültig löschen; Spiegel merkt sich nur, dass es sie gab */
export function cardPurgeNow({ evening }: { evening: string }): Decision {
  return {
    title: "Endgültig löschen?",
    about: `Die Scheibe vom ${spoken(evening)} liegt im Papierkorb.`,
    happens: [
      "Spiegel löscht sie sofort, mit allen Schüssen.",
      "Spiegel merkt sich nur, dass es sie gab. So holt Spiegel sie nicht von selbst wieder.",
    ],
    notHappening: ["An der Meyton-Anlage ändert sich nichts."],
    undo: "Nicht möglich.",
    confirmLabel: "Endgültig löschen",
    destructive: true,
  }
}

/**
 * Die Disziplin einer eigenen Scheibe umstellen (Seite der Scheibe): auf eine andere mit demselben Scheibenbild oder
 * zurück auf die Disziplin vom Stand (`back`). `family`: die Familie der neuen, wenn die Scheibe damit in eine andere
 * kommt; `scoring`: die Wertung der neuen, wenn sie sich damit ändert (keine eigene gewählt)
 */
export function cardDiscipline({
  evening,
  from,
  to,
  stand,
  back,
  family,
  scoring,
}: {
  evening: string
  /** die Disziplin, mit der die Scheibe gerade zählt */
  from: string
  to: string
  /** die Disziplin, die am Stand in Meyton gewählt war */
  stand: string
  back: boolean
  family: string | null
  scoring: "decimal" | "rings" | null
}): Decision {
  return {
    title: back ? "Disziplin vom Stand nehmen?" : "Disziplin ändern?",
    about: back
      ? `Die Scheibe vom ${spoken(evening)} zählt als ${from}. Du stellst sie zurück auf ${to}, wie am Stand gewählt.`
      : `Die Scheibe vom ${spoken(evening)} zählt als ${from}. Du stellst sie auf ${to}.`,
    ...(back ? {} : { check: "Wähle die Disziplin, die du wirklich geschossen hast." }),
    happens: [
      ...(family
        ? [
            `Die Scheibe zählt dann bei ${family}. Das gilt in der Liste, im Fortschritt und bei den Rekorden.`,
          ]
        : []),
      ...(scoring
        ? [`Die Wertung der Scheibe ist dann ${scoring === "decimal" ? "Zehntel" : "ganze Ringe"}.`]
        : []),
      `Spiegel prüft die Schusszahl mit ${to}.`,
      back
        ? "Kommt die Scheibe später noch einmal aus Meyton, gilt die Disziplin vom Stand."
        : `Kommt die Scheibe später noch einmal aus Meyton, bleibt es bei ${to}.`,
    ],
    notHappening: [
      "Die Werte der Schüsse bleiben, wie Meyton sie gemessen hat.",
      "An der Meyton-Anlage ändert sich nichts.",
    ],
    undo: back
      ? "Jederzeit hier wieder ändern."
      : `Jederzeit hier wieder ändern, auch zurück auf ${stand} vom Stand.`,
    confirmLabel: back ? "Zurückstellen" : "Ändern",
    destructive: false,
  }
}

/**
 * „Nicht mehr holen“: Spiegel wartet auf die Werte einer Scheibe von der Anlage. `card`: Der Auftrag hängt an einer Scheibe
 * vom Ausdruck (an der Scheibe); ohne Scheibe ist es ein älterer Auftrag auf „Scheibe holen“.
 */
export function cardFetchStop({
  id,
  when,
  card,
}: {
  id: string
  when: string
  card: boolean
}): Decision {
  return {
    title: "Nicht mehr holen?",
    about: `Spiegel wartet auf die Werte der Scheibe vom ${spoken(when)} (ID ${id}).`,
    happens: ["Spiegel holt diese Scheibe nicht mehr von der Anlage."],
    notHappening: [
      card ? "Die Scheibe bleibt in Spiegel, mit ihrem Ausdruck." : "Deine Scheiben bleiben.",
      "An der Meyton-Anlage ändert sich nichts.",
    ],
    undo: "Unter „Scheibe holen“ dieselbe Scheibe noch einmal holen.",
    confirmLabel: "Nicht mehr holen",
    destructive: true,
  }
}

/** den Hinweis eines beendeten Auftrags an der Scheibe entfernen; `state` ist sein Zustand in Worten */
export function cardFetchDismiss({
  id,
  when,
  state,
}: {
  id: string
  when: string
  state: string
}): Decision {
  return {
    title: "Hinweis entfernen?",
    about: `Spiegel hat die Werte der Scheibe vom ${spoken(when)} (ID ${id}) nicht bekommen: ${state}.`,
    happens: ["Der Hinweis verschwindet von dieser Seite."],
    notHappening: [
      "Die Scheibe bleibt in Spiegel, mit ihrem Ausdruck.",
      "An der Meyton-Anlage ändert sich nichts.",
    ],
    undo: "Unter „Scheibe holen“ dieselbe Scheibe noch einmal holen.",
    confirmLabel: "Entfernen",
    destructive: false,
  }
}

/**
 * Zurückgewiesene Scheiben („nicht meine“) einer Sportpassnummer wieder zulassen: Die Scheiben dürfen
 * wiederkommen und warten in „Offen“. `consentActive`: Die Nummer ist bestätigt; sonst kommen sie erst, wenn sie es
 * wieder ist. Neutral formuliert: Zurückgewiesen haben kann auch ein früheres Konto mit dieser Nummer.
 */
export function notMineLift({
  who,
  sportpassId,
  cards,
  consentActive,
}: {
  who: string
  sportpassId: string
  cards: number
  consentActive: boolean
}): Decision {
  return {
    title: "Zurückgewiesene Scheiben wieder zulassen?",
    about: `Unter der Sportpassnummer ${sportpassId} ${cards === 1 ? "wurde" : "wurden"} ${scheiben(cards)} als „nicht meine“ zurückgewiesen. Spiegel hat sie deshalb gelöscht und nimmt sie nicht mehr an.`,
    check: `Mach das nur, wenn ${who} dir sagt: Das waren doch meine Scheiben.`,
    happens: [
      ...(consentActive
        ? [
            `Spiegel holt ${cards === 1 ? "die Scheibe" : `die ${cards} Scheiben`} noch einmal aus der Meyton-Anlage. Das passiert, sobald die Anlage an ist.`,
            `Hat die Anlage sie inzwischen gelöscht, ${cards === 1 ? "kommt sie" : "kommen sie"} nicht mehr.`,
          ]
        : [
            `${cards === 1 ? "Die Scheibe kommt" : "Die Scheiben kommen"} erst, wenn du die Sportpassnummer wieder bestätigt hast.`,
          ]),
      `${who} muss sie in der App unter „Offen“ bestätigen. Bis dahin landen auch neue Scheiben von ${who} zuerst dort.`,
    ],
    notHappening: [`Du siehst die Schüsse von ${who} nicht.`],
    undo: `${who} kann sie unter „Offen“ wieder als „nicht meine“ zurückweisen.`,
    confirmLabel: "Wieder zulassen",
    destructive: false,
  }
}

/** die Zuordnung einer Disziplin, wie der Admin sie speichert */
export interface DisciplineMapping {
  targetId: string | null
  familyId: number | null
  officialScoring: "decimal" | "rings" | null
  /** null: aus der DisziplinID, 0: keine feste Zahl, sonst die Zahl */
  plannedShots: number | null
  confirmed: boolean
}

/** ändern Scheibenbild oder Schusszahl die Merkmale der vorhandenen Scheiben: dann rechnet Spiegel sie nach */
export const disciplineRecalculates = (before: DisciplineMapping, after: DisciplineMapping) =>
  before.targetId !== after.targetId || before.plannedShots !== after.plannedShots

const disciplineCards = (cards: number) =>
  cards === 0
    ? "In Spiegel gibt es noch keine Scheibe dieser Disziplin."
    : cards === 1
      ? "In Spiegel gibt es eine Scheibe dieser Disziplin."
      : `In Spiegel gibt es ${cards} Scheiben dieser Disziplin.`

const visibleWith = (m: DisciplineMapping) => m.targetId !== null && m.familyId !== null

export function disciplineChange({
  name,
  cards,
  before,
  after,
  targetLabel,
  familyName,
  plannedShotsFromId,
  series,
}: {
  name: string
  /** Scheiben in Spiegel in dieser Disziplin (nicht gelöscht) */
  cards: number
  before: DisciplineMapping
  after: DisciplineMapping
  /** Name des gewählten Scheibenbilds; null bei eigener Scheibe */
  targetLabel: string | null
  /** Name der gewählten Familie; null ohne */
  familyName: string | null
  /** Schusszahl aus der DisziplinID; null, wenn sie keine nennt */
  plannedShotsFromId: number | null
  /** Schüsse je Serie für Einträge von Hand (`seriesShotsOf`) vorher und nachher, null ohne Serien; fehlt: unverändert */
  series?: { before: number | null; after: number | null }
}): Decision {
  const happens: string[] = []
  const targetChanged = before.targetId !== after.targetId
  const familyChanged = before.familyId !== after.familyId
  if ((targetChanged || familyChanged) && !visibleWith(after))
    happens.push(
      visibleWith(before)
        ? "Spiegel zeigt die Scheiben dieser Disziplin nicht mehr in Start, Scheiben und Fortschritt."
        : `Spiegel zeigt die Scheiben dieser Disziplin noch nicht in Start, Scheiben und Fortschritt. Dazu braucht sie ${
            after.targetId === null && after.familyId === null
              ? "eine Scheibe und eine Familie"
              : after.targetId === null
                ? "eine Scheibe"
                : "eine Familie"
          }.`
    )
  else {
    if (targetChanged)
      happens.push(
        `Spiegel zeichnet die Scheiben als ${targetLabel} und prüft den Wert jedes Schusses nach.`
      )
    if (familyChanged) happens.push(`Die Scheiben stehen dann in der Familie „${familyName}“.`)
  }
  if (before.officialScoring !== after.officialScoring)
    happens.push(
      after.officialScoring
        ? `Die Scheiben dieser Disziplin zählen dann in ${after.officialScoring === "rings" ? "ganzen Ringen" : "Zehnteln"}.`
        : "Die Scheiben dieser Disziplin zählen dann so, wie am Stand angezeigt."
    )
  if (before.plannedShots !== after.plannedShots) {
    const shots = after.plannedShots === null ? plannedShotsFromId : after.plannedShots || null
    happens.push(
      shots
        ? `Eine Scheibe ist dann mit ${shots} Schüssen vollständig.`
        : "Eine Scheibe ist dann vollständig, sobald sie fertig ist."
    )
  }
  if (series && series.before !== series.after)
    happens.push(
      series.after
        ? `Neue Einträge von Hand haben dann Serien zu ${series.after} Schuss.`
        : "Neue Einträge von Hand haben dann keine Serien."
    )
  if (!happens.length)
    happens.push(
      "Spiegel übernimmt den Vorschlag. Die Disziplin steht danach nicht mehr unter „Neu“."
    )
  if (disciplineRecalculates(before, after))
    happens.push("Spiegel rechnet die vorhandenen Scheiben in den nächsten Minuten neu.")
  happens.push("Neue Scheiben dieser Disziplin kommen gleich so an.")
  return {
    title: `„${name}“ so einordnen?`,
    about: disciplineCards(cards),
    happens,
    notHappening: [
      "An den Schüssen und an den Werten aus Meyton ändert sich nichts.",
      "Hat ein Schütze eine Scheibe selbst auf Zehntel oder ganze Ringe gestellt, bleibt es dabei.",
      "Hat ein Schütze für eine Familie Zehntel oder ganze Ringe gewählt, bleibt es dabei.",
    ],
    undo: "Jederzeit hier wieder umstellen.",
    confirmLabel: "So einordnen",
    destructive: false,
  }
}

/** eine Disziplin ohne Meyton anlegen ([[adr-033]]): für Scheiben, die nicht von der Anlage kommen */
export function disciplineCreate({
  name,
  familyName,
  targetLabel,
  plannedShots,
}: {
  name: string
  familyName: string
  /** Name des Scheibenbilds */
  targetLabel: string
  /** Schusszahl; null ohne feste */
  plannedShots: number | null
}): Decision {
  return {
    title: `„${name}“ anlegen?`,
    about: "Die Disziplin kommt nicht von Meyton.",
    happens: [
      "Schützen können sie wählen, wenn sie eine Scheibe von Hand eintragen oder holen.",
      `Sie steht in der Familie „${familyName}“ und wird als ${targetLabel} gezeichnet.`,
      plannedShots
        ? `Eine Scheibe ist mit ${plannedShots} Schüssen vollständig.`
        : "Eine Scheibe ist vollständig, sobald sie fertig ist.",
    ],
    notHappening: ["Scheiben der Anlage ordnet Spiegel ihr nicht zu."],
    undo: "Unter der Disziplin auf „Ignorieren“ tippen. Dann ist sie nicht mehr wählbar.",
    confirmLabel: "Anlegen",
    destructive: false,
  }
}

export function disciplineIgnore({ name, cards }: { name: string; cards: number }): Decision {
  return {
    title: `„${name}“ ignorieren?`,
    about: disciplineCards(cards),
    happens: [
      "Spiegel zeigt die Scheiben dieser Disziplin nirgends mehr. Auch die Schützen sehen sie nicht.",
      "Neue Scheiben dieser Disziplin kommen weiter an. Sie bleiben unsichtbar.",
      "Die Disziplin steht danach unter „Ignoriert“.",
    ],
    notHappening: ["Keine Scheibe wird gelöscht.", "An den Schüssen ändert sich nichts."],
    undo: "Unter „Ignoriert“ auf „Wieder zeigen“ tippen. Dann sind alle Scheiben wieder da.",
    confirmLabel: "Ignorieren",
    destructive: false,
  }
}

export function disciplineShow({
  name,
  cards,
  visible,
}: {
  name: string
  cards: number
  /** Scheibenbild und Familie sind gesetzt */
  visible: boolean
}): Decision {
  return {
    title: `„${name}“ wieder zeigen?`,
    about: disciplineCards(cards),
    happens: [
      visible
        ? "Spiegel zeigt die Scheiben dieser Disziplin wieder in Start, Scheiben und Fortschritt."
        : "Die Disziplin steht danach wieder unter „Neu“. Ihre Scheiben erscheinen, sobald Scheibe und Familie eingestellt sind.",
    ],
    notHappening: ["An den Schüssen ändert sich nichts."],
    undo: "Jederzeit wieder ignorieren.",
    confirmLabel: "Wieder zeigen",
    destructive: false,
  }
}

export function familyRemove({ name }: { name: string }): Decision {
  return {
    title: `Familie „${name}“ entfernen?`,
    about: "Zu dieser Familie gehört keine Disziplin und keine Scheibe.",
    happens: [
      "Die Familie verschwindet aus der Auswahl.",
      "Hat ein Schütze für diese Familie Zehntel oder ganze Ringe gewählt, fällt diese Wahl weg.",
    ],
    notHappening: ["Keine Scheibe ändert sich."],
    undo: "Eine neue Familie mit demselben Namen anlegen. Die Wahl der Schützen kommt nicht zurück.",
    confirmLabel: "Entfernen",
    destructive: true,
  }
}

/** Eingaben im Formular „Ergebnis eintragen“ verwerfen, bevor sie gespeichert sind */
export function enteredDiscard(): Decision {
  return {
    title: "Eingaben verwerfen?",
    about: "Du hast Werte eingetragen, aber nicht gespeichert.",
    happens: ["Spiegel vergisst diese Eingaben."],
    notHappening: ["Keine gespeicherte Scheibe ändert sich."],
    undo: "Nicht rückgängig zu machen. Die Werte noch einmal eintragen.",
    confirmLabel: "Verwerfen",
    destructive: true,
  }
}

/** einen Beleg (Foto oder PDF) einer eigenen Scheibe entfernen; `others` sind die Belege, die an ihr bleiben */
export function evidenceRemove({
  when,
  name,
  kind,
  others,
}: {
  /** Tag und Uhrzeit der Scheibe wie in Listen */
  when: string
  /** der Name der Datei; null bei Belegen ohne Namen */
  name: string | null
  kind: "photo" | "pdf"
  others: number
}): Decision {
  const what = name ? `„${name}“` : kind === "pdf" ? "ein PDF" : "ein Foto"
  return {
    title: "Beleg entfernen?",
    about: `An der Scheibe vom ${spoken(when)} hängt ${what}.`,
    happens: ["Spiegel entfernt diese eine Datei von der Scheibe."],
    notHappening: [
      ...(others === 1
        ? ["Der andere Beleg bleibt."]
        : others > 1
          ? [`Die anderen ${others} Belege bleiben.`]
          : []),
      "Die Werte der Scheibe bleiben, wie sie sind.",
    ],
    undo: "Die Datei wieder anhängen, solange du sie noch hast.",
    confirmLabel: "Entfernen",
    destructive: true,
  }
}

/** das eigene Konto löschen, mit beiden Teilen (Scheiben und Tagebuch, [[adr-033]]); bestätigt mit dem Passwort */
export function accountDelete({ email }: { email: string }): Decision {
  return {
    title: "Konto löschen?",
    about: `Du löschst dein Konto ${email}.`,
    check: "Lade vorher deine Daten herunter, wenn du sie behalten willst.",
    happens: [
      "Spiegel löscht sofort alle deine Scheiben, mit Schüssen, Ausdrucken und Belegen.",
      "Spiegel löscht dein Tagebuch mit allen Einträgen.",
      "Deine Sportpassnummer ist danach mit keinem Konto mehr verbunden. Spiegel holt keine Scheiben mehr von der Anlage.",
      "Du wirst abgemeldet. Mit dieser E-Mail kannst du dich nicht mehr anmelden.",
    ],
    notHappening: [
      "An der Meyton-Anlage ändert sich nichts.",
      "Die Sicherungen auf dem Server behalten die Daten noch bis zu 14 Tage. Danach sind sie auch dort weg.",
    ],
    undo: "Das lässt sich nicht rückgängig machen. Ein neues Konto legt der Admin an.",
    confirmLabel: "Konto endgültig löschen",
    destructive: true,
  }
}

/** Texte rund um „Konto löschen“ im Kasten „Deine Daten“ (Profil) */
export const ACCOUNT_TEXTS = {
  title: "Deine Daten",
  download: "Herunterladen",
  downloadText:
    "Alle Scheiben und das Tagebuch in einer Datei (JSON). Ausdrucke und Belege als PDF oder Foto sind nicht darin.",
  delete: "Konto löschen",
  deleteText: "Löscht dein Konto mit allen Scheiben und dem Tagebuch.",
  password: "Dein Passwort",
  wrongPassword: "Das Passwort stimmt nicht.",
  lastAdminTitle: "Konto löschen geht gerade nicht",
  lastAdmin:
    "Dieses Konto ist das einzige mit der Rolle Admin. Erst ein zweites Admin-Konto anlegen. Dann geht es.",
  failed: "Das geht gerade nicht. Lade die Seite neu.",
} as const
