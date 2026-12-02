// Scheiben mit Revisionen und Projektion (ADR-031). Eine Revision ist ein Satz Schüsse; eine neue entsteht nur bei einer
// Korrektur der Wertung (SF-67). Mit jeder Änderung an den Schüssen entsteht die Projektion neu (shot-core
// `cardProjection`), damit Liste, Fortschritt und Start ohne Schüsse auskommen.

import { createHash } from "node:crypto"

import { canonicalize } from "@vereinsheim/ingest-contract/canonical"
import type { PeriodCard } from "@vereinsheim/shot-core/analysis"
import { plannedShotsOf } from "@vereinsheim/shot-core/discipline"
import {
  asOnPrintout,
  FLAG_OVER_TARGET,
  FLAG_SUSPICIOUS,
  type CardFlag,
  type CardSums,
  type MetricShot,
} from "@vereinsheim/shot-core/metrics"
import { cardMarks, cardProjection, projectionVersion } from "@vereinsheim/shot-core/projection"
import { TARGETS, type TargetId } from "@vereinsheim/shot-core/targets"

import {
  Prisma,
  type CardKind,
  type CardOrigin,
  type CardState,
  type Scoring,
} from "@/generated/prisma/client"

import type { Db } from "../db"
import {
  baseShotFlags,
  DERIVED_SHOT_FLAGS,
  detailFlags,
  isComplete,
  MAPPING_FLAGS,
  revisionCounts,
  verifyShots,
} from "../ingest/card-checks"
import { standScoringOf } from "../scoring"
import { lockCard } from "./purge"
import { VISIBLE_CARD } from "./visible"

type Tx = Prisma.TransactionClient

/** ein Schuss, wie der Adapter ihn aus den Rohdaten oder dem Ausdruck liest */
export interface ShotInput {
  /** Abgabefolge über die ganze Scheibe (SF-30) */
  seq: number
  /** 0 = Probe */
  stellung: number
  treffer: number
  series: number | null
  xUm: number | null
  yUm: number | null
  ring: number | null
  decimalTenths: number | null
  /** Abstand zur Mitte in 0,1 µm (`Teiler001`) */
  distanceTenthsUm: number | null
  /** null: unbekannt (eingetragen ohne Lage) */
  innerTen: boolean | null
  /** Anzeigeart am Monitor, nie die amtliche Wertung (SF-74) */
  displayMode: number | null
  firedAtMs: number | null
  flags: readonly string[]
}

export interface CardInput {
  sourceId: number | null
  scheibenId: number | null
  /**
   * Zyklus der ScheibenID (SF-77): Meyton zählt sie als Millisekunden-Zähler, der nach etwa 49,7 Tagen wiederkehrt.
   * Standard 0; meldet `writeRevision` einen `CardIdentityConflictError`, nimmt der Adapter den nächsten.
   */
  cycle?: number
  /**
   * Block der ScheibenID im Zyklus: Jeder Neustart der Probe und der Übergang zur Wertung beginnt einen neuen (SF-03,
   * SF-72, [[adr-027]]); das Einlesen entscheidet darüber. Standard 0
   */
  block?: number
  /** nur beim Anlegen; die Zuordnung ändert eine Revision nicht */
  ownerId?: string | null
  /** nur beim Anlegen: der Besitz wartet auf die Bestätigung der ersten Scheibe; fehlt: nicht */
  ownerPending?: boolean
  /** fehlt: nicht anfassen; null: leeren (Drei-Wege-Semantik, conventions §9) */
  sportpassId?: bigint | null
  disciplineId: number
  /**
   * `Discipline.version`, mit der der Adapter gerechnet hat; fehlt (`seed:own`, PDF): -1, dann rechnet
   * `refreshStaleDisciplineCards` die Scheibe einmal mit der Zuordnung nach
   */
  disciplineVersion?: number
  stand: string | null
  startedAtMs: number
  endedAtMs: number | null
  kind: CardKind
  /** die Rangliste der SSMDB2 (`Ranking`); fehlt: nicht anfassen (`seed:own`, PDF) */
  rankingId?: number | null
  state: CardState
  complete: boolean
  /** nur Kennungen aus `CARD_FLAGS`: Die Oberfläche benennt jede */
  flags: readonly CardFlag[]
  origin: CardOrigin
  /** zuletzt bewegtes Lebenszeichen (Adapter); fehlt: nicht anfassen */
  lifesignAtMs?: number | null
  /** Versatz der Uhr des Stands (Adapter, SF-73); fehlt: nicht anfassen */
  clockOffsetMs?: number | null
}

/**
 * Merkmale, die an der Scheibe bleiben, auch wenn ein späterer Stand sie nicht mehr zeigt: eine Korrektur bleibt eine
 * Korrektur, und eine Uhr, die einmal falsch ging, kann es wieder (SF-21, SF-73).
 */
export const STICKY_FLAGS: readonly CardFlag[] = ["korrigiert", "uhr-abweichung"]
/** eine neue Revision nach der ersten: die Standaufsicht hat korrigiert (SF-21) */
export const FLAG_CORRECTED = "korrigiert" satisfies CardFlag

export interface RevisionInput {
  /** die Scheibe; ohne `cardId` über Quelle, ScheibenID und Zyklus gefunden oder neu angelegt */
  card: CardInput
  cardId?: string
  shots: readonly ShotInput[]
  reason: string
  rawSnapshotId?: bigint | null
  /** Folgenummer des Snapshots (SF-26): eine, die nicht über der zuletzt geschriebenen liegt, ändert nichts */
  sequence?: bigint | number
}

/**
 * `created`: neue Revision (eine Korrektur der Wertung oder die erste); `updated`: dieselbe Revision mit neuen oder
 * weggefallenen Schüssen (offener Durchgang); `unchanged`: dieselben
 * Schüsse, nur die Merkmale der Scheibe aktualisiert; `stale`: ein älterer Snapshot, nichts geändert.
 */
export type RevisionChange = "created" | "updated" | "unchanged" | "stale"

export interface RevisionResult {
  cardId: string
  revisionId: bigint
  number: number
  change: RevisionChange
  added: number
  removed: number
}

/** eine ScheibenID, die schon zu einer anderen Scheibe gehört (SF-77): der Adapter nimmt den nächsten Zyklus */
export class CardIdentityConflictError extends Error {
  constructor(
    readonly cardId: string,
    readonly cycle: number
  ) {
    super(`Scheibe ${cardId}: dieselbe ScheibenID im Zyklus ${cycle}, aber eine andere Scheibe`)
    this.name = "CardIdentityConflictError"
  }
}

/** so weit auseinander kann der Beginn derselben Scheibe nicht liegen; die ID kehrt erst nach 49,7 Tagen wieder */
const RECURRENCE_MIN_MS = 7 * 86_400_000

const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex")

/** derselbe Schuss über Revisionen hinweg: Zeit mit Millisekunden und Lage */
export function shotFingerprint(shot: Pick<ShotInput, "firedAtMs" | "xUm" | "yUm">): string {
  return [shot.firedAtMs, shot.xUm, shot.yUm].map((v) => v ?? "-").join(":")
}

/** der Schuss für den Fachkern */
export function toMetricShot(shot: ShotInput): MetricShot {
  return {
    seq: shot.seq,
    xUm: shot.xUm,
    yUm: shot.yUm,
    decimalTenths: shot.decimalTenths,
    ring: shot.ring,
    innerTen: shot.innerTen,
    distanceUm: shot.distanceTenthsUm === null ? null : shot.distanceTenthsUm / 10,
    firedAtMs: shot.firedAtMs,
    kind: shot.stellung === 0 ? "probe" : "match",
    series: shot.series,
    flags: [...shot.flags],
  }
}

/**
 * die Schüsse ohne die herausgenommenen (SF-12, `Card.excludedShots`): `kept` bleibt auf der Scheibe, `out` fällt weg.
 * Erkannt am Fingerabdruck, nicht an der Nummer: Nach einer Löschung rücken die Nummern nach (SF-22).
 */
export function withoutExcluded(
  shots: readonly ShotInput[],
  excluded: readonly string[]
): { kept: ShotInput[]; out: ShotInput[] } {
  const set = new Set(excluded)
  const kept: ShotInput[] = []
  const out: ShotInput[] = []
  for (const shot of shots) (set.has(shotFingerprint(shot)) ? out : kept).push(shot)
  return { kept, out }
}

/** so weit darf eine Schusszeit von der des letzten Schusses liegen, sonst ist sie ein Sprung der Uhr (SF-30) */
const CLOCK_JUMP_MS = 86_400_000

/**
 * die Schusszeiten, aus denen der Adapter Beginn und Ende rechnet: in Abgabefolge, ohne die, die mehr als einen Tag neben
 * der des letzten Schusses liegen (Sprung der Uhr, SF-30)
 */
function plausibleTimes(shots: readonly Pick<ShotInput, "firedAtMs" | "seq">[]): number[] {
  const times = [...shots]
    .sort((a, b) => a.seq - b.seq)
    .map((shot) => shot.firedAtMs)
    .filter((t): t is number => t !== null && Number.isFinite(t))
  const last = times.at(-1)
  return last === undefined ? [] : times.filter((t) => Math.abs(t - last) <= CLOCK_JUMP_MS)
}

/**
 * Beginn und Ende einer Scheibe, wenn statt `base` nur noch `kept` auf ihr steht: um so viel verschoben, wie der erste
 * und der letzte Schuss sich verschieben. So bleibt der Ausgleich der Uhr, den der Adapter eingerechnet hat (SF-73).
 * Wie der Adapter zählen nur plausible Zeiten (`plausibleTimes`): Ein Schuss mit falscher Uhr verschiebt nichts.
 * Ohne Zeiten auf einer Seite bleibt die Spanne.
 */
export function shiftedSpan<T extends { startedAtMs: number; endedAtMs: number | null }>(
  span: T,
  base: readonly Pick<ShotInput, "firedAtMs" | "seq">[],
  kept: readonly Pick<ShotInput, "firedAtMs" | "seq">[]
): T {
  const before = plausibleTimes(base)
  const after = plausibleTimes(kept)
  if (!before.length || !after.length) return span
  return {
    ...span,
    startedAtMs: span.startedAtMs + Math.min(...after) - Math.min(...before),
    endedAtMs:
      span.endedAtMs === null ? null : span.endedAtMs + Math.max(...after) - Math.max(...before),
  }
}

const shotKey = (shot: Pick<ShotInput, "stellung" | "treffer">) =>
  `${shot.stellung}:${shot.treffer}`
const shotContent = (shot: ShotInput) => canonicalize({ ...shot, flags: [...shot.flags].sort() })

/**
 * Derselbe Wertungsschuss, auch wenn die Anzeigeart anders ist: Schaltet der Schütze am Monitor um, schreibt
 * Meyton `Wertung` und `Text` neu, Werte und Lage bleiben (SF-74); das ist keine Korrektur, nur eine Änderung der
 * aktuellen Revision. Ebenso `verdaechtig`: Das ist Spiegels Gegenprobe, nicht Meytons Wertung (SF-15, SF-67), und
 * kippt etwa, wenn spätere Schüsse oder eine neue Zuordnung der Disziplin das Scheibenbild bestätigen oder verwerfen.
 */
function sameScoring(a: ShotInput | undefined, b: ShotInput): boolean {
  if (!a) return false
  const scoring = (shot: ShotInput) =>
    shotContent({
      ...shot,
      displayMode: null,
      flags: shot.flags.filter((flag) => flag !== FLAG_SUSPICIOUS),
    })
  return scoring(a) === scoring(b)
}

/** Inhalt einer Revision: die Schüsse nach Stellung und Treffer, unabhängig von der Folge der Eingabe */
function contentHash(shots: readonly ShotInput[]): string {
  const sorted = [...shots].sort((a, b) => a.stellung - b.stellung || a.treffer - b.treffer)
  return sha256(`[${sorted.map(shotContent).join(",")}]`)
}

/**
 * Inhalt einer Revision ohne Brücke (`writeEnteredCard`): die Schüsse wie `contentHash` und die Angaben ohne
 * Einzelschüsse; gleiche Angaben, keine neue Revision
 */
export function detailsHash(shots: readonly ShotInput[], sums: CardSums | undefined): string {
  return sha256(
    canonicalize({
      shots: [...shots]
        .sort((a, b) => a.stellung - b.stellung || a.treffer - b.treffer)
        .map((shot) => ({ ...shot, flags: [...shot.flags].sort() })),
      series: sums?.series ?? [],
      total: sums?.total ?? null,
      center: sums?.center ?? null,
    })
  )
}

function assertUniqueShots(shots: readonly ShotInput[]): void {
  if (new Set(shots.map(shotKey)).size !== shots.length)
    throw new RangeError("Schüsse mit doppelter Stellung und Treffer")
}

export type ShotChange =
  | { kind: "same" }
  /** dieselbe Revision: Schüsse dazu oder weggefallen, ohne dass sich eine Wertungszeile ändert */
  | { kind: "update"; add: ShotInput[]; remove: ShotInput[] }
  /** ein Wertungsschuss geändert oder weg: neue Revision (SF-67) */
  | { kind: "correction" }

/**
 * Was der neue Stand gegenüber der aktuellen Revision ist. Eine Korrektur ist nur eine geänderte oder fehlende
 * Wertungszeile (SF-67). Löscht Meyton die Probe (erster Wertungsschuss SF-03, Neustart SF-72), beginnt ein neuer Block
 * und damit eine neue Scheibe; darüber entscheidet das Einlesen vorher (`startsNewBlock`, [[adr-027]]).
 */
export function shotChange(current: readonly ShotInput[], next: readonly ShotInput[]): ShotChange {
  assertUniqueShots(next)
  const nextByKey = new Map(next.map((shot) => [shotKey(shot), shot]))
  const currentByKey = new Map(current.map((shot) => [shotKey(shot), shot]))
  const differs = (a: ShotInput | undefined, b: ShotInput) =>
    !a || shotContent(a) !== shotContent(b)
  if (
    current.some((shot) => shot.stellung !== 0 && !sameScoring(nextByKey.get(shotKey(shot)), shot))
  )
    return { kind: "correction" }
  const add = next.filter((shot) => differs(currentByKey.get(shotKey(shot)), shot))
  const remove = current.filter((shot) => differs(nextByKey.get(shotKey(shot)), shot))
  return add.length || remove.length ? { kind: "update", add, remove } : { kind: "same" }
}

/** die Zeilen der Schüsse einer Revision (auch für `writeEnteredCard`) */
export function shotRows(revisionId: bigint, cardId: string, shots: readonly ShotInput[]) {
  return shots.map((shot) => ({
    revisionId,
    cardId,
    seq: shot.seq,
    stellung: shot.stellung,
    treffer: shot.treffer,
    series: shot.series,
    xUm: shot.xUm,
    yUm: shot.yUm,
    ring: shot.ring,
    decimalTenths: shot.decimalTenths,
    distanceTenthsUm: shot.distanceTenthsUm,
    innerTen: shot.innerTen,
    displayMode: shot.displayMode,
    firedAt: shot.firedAtMs === null ? null : new Date(shot.firedAtMs),
    flags: [...shot.flags],
    fingerprint: shotFingerprint(shot),
  }))
}

/**
 * Merkmale, die jeder Stand neu setzt, auch die Wertung wie am Stand aus den Schüssen; die Kennung (Quelle, ScheibenID,
 * Zyklus), der Besitzer, die gewählte Wertung und die gewählte Art nicht
 */
function cardFeatures(card: CardInput, shots: readonly ShotInput[], familyId: number | null) {
  return {
    disciplineId: card.disciplineId,
    disciplineVersion: card.disciplineVersion ?? -1,
    familyId,
    stand: card.stand,
    startedAt: new Date(card.startedAtMs),
    endedAt: card.endedAtMs === null ? null : new Date(card.endedAtMs),
    kind: card.kind,
    state: card.state,
    complete: card.complete,
    standScoring: standScoringOf(shots),
    flags: [...card.flags],
    ...(card.sportpassId === undefined ? {} : { sportpassId: card.sportpassId }),
    ...(card.rankingId === undefined ? {} : { rankingId: card.rankingId }),
    ...(card.lifesignAtMs === undefined
      ? {}
      : { lifesignAt: card.lifesignAtMs === null ? null : new Date(card.lifesignAtMs) }),
    ...(card.clockOffsetMs === undefined ? {} : { clockOffsetMs: card.clockOffsetMs }),
  }
}

/** die Merkmale des neuen Stands, dazu die dauerhaften der Scheibe und `korrigiert` bei einer Korrektur */
function withSticky(
  flags: readonly string[],
  existing: readonly string[],
  corrected: boolean
): string[] {
  const out = new Set(flags)
  // gespeichert sind Texte: was nicht dauerhaft ist, fällt hier weg
  for (const flag of existing) if ((STICKY_FLAGS as readonly string[]).includes(flag)) out.add(flag)
  if (corrected) out.add(FLAG_CORRECTED)
  return [...out]
}

const EXISTING_SELECT = {
  id: true,
  disciplineId: true,
  standDisciplineId: true,
  flags: true,
  sourceId: true,
  scheibenId: true,
  cycle: true,
  block: true,
  origin: true,
  startedAt: true,
  lastSequence: true,
  excludedShots: true,
  currentRevision: { select: { id: true, number: true, contentHash: true } },
} satisfies Prisma.CardSelect

async function findCard(tx: Tx, input: RevisionInput, cycle: number, block: number) {
  if (input.cardId)
    return tx.card.findUniqueOrThrow({ where: { id: input.cardId }, select: EXISTING_SELECT })
  const { sourceId, scheibenId } = input.card
  if (sourceId === null || scheibenId === null) return null
  return tx.card.findUnique({
    where: { sourceId_scheibenId_cycle_block: { sourceId, scheibenId, cycle, block } },
    select: EXISTING_SELECT,
  })
}

/**
 * Den Stand einer Scheibe schreiben, in einer Transaktion:
 * - gesperrt über dasselbe Advisory-Lock wie die Ablage der Rohdaten (Quelle, ScheibenID), dann die Familie der
 *   Disziplin (`FOR SHARE`, gegen `setDisciplineFamily`) und die Zeile der Scheibe;
 * - ein Snapshot mit nicht größerer Folgenummer als der zuletzt geschriebene ändert nichts (SF-26);
 * - gleiche Schüsse: nur die Merkmale; Schüsse dazu: dieselbe Revision; eine Korrektur der Wertung: eine neue, die
 *   vorige bleibt. Jede Änderung an den Schüssen rechnet die Projektion neu;
 * - hat der Schütze eine andere Disziplin gewählt, bleibt sie: Der Stand schreibt seine nur als Disziplin am Stand, und
 *   die Merkmale rechnet `recomputeDisciplineCard` mit der gewählten neu. Bringt der Stand die gewählte, fällt die Wahl weg;
 * - nur Rohdaten und Ausdrucke: eingetragene Scheiben schreibt `writeEnteredCard`.
 */
export async function writeRevision(db: Db, input: RevisionInput): Promise<RevisionResult> {
  if (input.card.origin === "manual" || input.card.origin === "treffsicher")
    throw new RangeError("eingetragene Scheiben schreibt writeEnteredCard")
  assertUniqueShots(input.shots)
  const sequence = input.sequence === undefined ? null : BigInt(input.sequence)
  const { sourceId, scheibenId } = input.card
  const cycle = input.card.cycle ?? 0
  const block = input.card.block ?? 0

  return db.$transaction(async (tx) => {
    if (sourceId !== null && scheibenId !== null)
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${sourceId}::int, ${scheibenId}::int)`
    // eine Scheibe ohne Quelle sperrt erst ihre Zeile: Ihre Revision und Herkunft gelten erst danach
    if (input.cardId)
      await tx.$queryRaw`SELECT id FROM "Card" WHERE id = ${input.cardId} FOR UPDATE`
    const existing = await findCard(tx, input, cycle, block)
    // herausgenommene Schüsse (SF-12) kommen mit keinem Stand zurück: weg, bevor Prüfsumme, Änderung, Merkmale und
    // Projektion sie sehen; Beginn und Ende rücken auf die übrigen
    const { kept, out } = withoutExcluded(input.shots, existing?.excludedShots ?? [])
    const given: CardInput = out.length ? shiftedSpan(input.card, input.shots, kept) : input.card
    // die Wahl gilt, solange der Stand die Disziplin bringt, gegen die sie getroffen wurde; bringt er eine andere (auch
    // die gewählte), gilt wieder seine: Die Wahl war nur für dasselbe Scheibenbild geprüft
    const chosen =
      existing?.standDisciplineId != null && existing.standDisciplineId === input.card.disciplineId
        ? existing.disciplineId
        : null
    const disciplineId = chosen ?? input.card.disciplineId
    const [discipline] = await tx.$queryRaw<{ familyId: number | null; targetId: string | null }[]>`
      SELECT "familyId", "targetId" FROM "Discipline" WHERE id = ${disciplineId} FOR SHARE`
    if (!discipline) throw new RangeError(`Disziplin ${disciplineId} fehlt`)
    const card: CardInput =
      chosen === null ? given : { ...given, disciplineId, disciplineVersion: -1 }
    const result = await writeCard(tx, { ...input, card, shots: kept }, existing, {
      sequence,
      cycle,
      block,
      targetId: discipline.targetId,
      features: {
        ...cardFeatures(card, kept, discipline.familyId),
        ...(existing
          ? { standDisciplineId: chosen === null ? null : input.card.disciplineId }
          : {}),
      },
    })
    // ohne die herausgenommenen stimmen die Merkmale des Adapters (Schusszahl, Vollständigkeit) nicht mehr
    if ((chosen !== null || out.length > 0) && result.change !== "stale")
      await recomputeDisciplineCard(tx, result.cardId)
    return result
  })
}

export type ExclusionResult =
  | { kind: "saved"; out: number; back: number }
  | { kind: "unchanged" }
  | { kind: "missing" }
  | { kind: "notMeasured" }
  | { kind: "unknownShot" }
  | { kind: "noneLeft" }

/**
 * die herausgenommenen Schüsse einer Scheibe, wie sie im Rohstand ihrer aktuellen Revision stehen (`excludedFromRaw` in
 * `excluded-shots/raw.ts`): mit den Nummern, die Meyton ihnen jetzt gibt; einen dort gelöschten gibt es nicht mehr
 */
export interface ExcludedInRaw {
  rawSnapshotId: bigint
  shots: readonly ShotInput[]
}

/** je Fingerabdruck die jüngste gespeicherte Zeile einer Scheibe, für herausgenommene Schüsse ohne Rohstand */
export async function latestShotRows(
  db: Tx | Db,
  cardId: string,
  fingerprints: readonly string[]
): Promise<Map<string, ShotInput>> {
  const rows = fingerprints.length
    ? await db.shot.findMany({
        where: { cardId, fingerprint: { in: [...fingerprints] } },
        orderBy: { id: "desc" },
      })
    : []
  const latest = new Map<string, ShotInput>()
  for (const row of rows)
    if (!latest.has(row.fingerprint)) latest.set(row.fingerprint, shotFromRow(row))
  return latest
}

/**
 * Schüsse einer eigenen Scheibe herausnehmen oder wieder aufnehmen (SF-12): `out` ist die ganze neue Menge der
 * herausgenommenen, die die Seite zeigt (Fingerabdrücke). Nur gemessene Scheiben der Anlage. Unter derselben Sperre wie
 * `writeRevision`:
 * - bekannt sind die Schüsse der aktuellen Revision und die bisher herausgenommenen: aus dem Rohstand (`raw`, mit den
 *   Nummern von Meyton, nach einer Löschung nachgerückt, SF-22), sonst die jüngste gespeicherte Zeile. Ein unbekannter
 *   Fingerabdruck oder ein neuerer Rohstand heißt, die Scheibe hat sich geändert (`unknownShot`);
 * - wählbar sind die Schüsse, die die Seite zeigt (Probe neben Wertung nicht, wie `asOnPrintout`); herausgenommene, die
 *   sie nicht zeigt oder die es nicht mehr gibt, bleiben draußen. Von den gezeigten bleibt mindestens einer
 *   (`noneLeft`), dieselbe Menge ändert nichts (`unchanged`);
 * - sonst eine neue Revision mit den übrigen Schüssen (Grund `excluded`), die vorige bleibt; Beginn, Ende und die Wertung
 *   am Stand rücken mit, Merkmale und Projektion rechnet `recomputeDisciplineCard` neu. Die Rohdaten bleiben, wie sie
 *   sind ([[adr-031]]).
 */
export async function writeShotExclusion(
  db: Db,
  {
    cardId,
    ownerId,
    out,
    raw = null,
  }: { cardId: string; ownerId: string; out: readonly string[]; raw?: ExcludedInRaw | null }
): Promise<ExclusionResult> {
  return db.$transaction(async (tx): Promise<ExclusionResult> => {
    const owned = await tx.card.findFirst({
      where: { id: cardId, ownerId, ...VISIBLE_CARD },
      select: { id: true },
    })
    if (!owned || !(await lockCard(tx, cardId))) return { kind: "missing" }
    const card = await tx.card.findUniqueOrThrow({
      where: { id: cardId },
      select: {
        origin: true,
        sourceId: true,
        excludedShots: true,
        startedAt: true,
        endedAt: true,
        currentRevision: { select: { id: true, number: true, rawSnapshotId: true } },
        discipline: { select: { targetId: true } },
      },
    })
    if (card.origin !== "raw" || card.sourceId === null || !card.currentRevision)
      return { kind: "notMeasured" }
    const revision = card.currentRevision
    // ein neuerer Stand kam nach dem Lesen des Rohstands: die Nummern könnten nicht mehr stimmen
    if (raw && raw.rawSnapshotId !== revision.rawSnapshotId) return { kind: "unknownShot" }
    const current = (
      await tx.shot.findMany({ where: { revisionId: revision.id }, orderBy: { seq: "asc" } })
    ).map(shotFromRow)
    const earlier = raw
      ? new Map(raw.shots.map((shot) => [shotFingerprint(shot), shot] as const))
      : await latestShotRows(tx, cardId, card.excludedShots)
    const known = new Map<string, ShotInput>(current.map((shot) => [shotFingerprint(shot), shot]))
    for (const fingerprint of card.excludedShots) {
      const shot = earlier.get(fingerprint)
      if (shot && !known.has(fingerprint)) known.set(fingerprint, shot)
    }
    // was die Seite zeigt: neben Wertung nur die Wertung, sonst alle (wie `asOnPrintout`)
    const shown = new Set(
      asOnPrintout(
        [...known].map(([fingerprint, shot]) => ({ ...toMetricShot(shot), fingerprint }))
      ).map((shot) => shot.fingerprint)
    )
    // was die Seite nicht zeigt, bleibt, wie es ist; auch ein Fingerabdruck, den es nicht mehr gibt, bleibt in der Liste und
    // hält den Schuss draußen, falls er wiederkommt
    const before = [...card.excludedShots].sort()
    const asked = [...new Set(out)]
    if (asked.some((fingerprint) => !shown.has(fingerprint))) return { kind: "unknownShot" }
    if ([...shown].every((fingerprint) => asked.includes(fingerprint))) return { kind: "noneLeft" }
    const next = [
      ...new Set([...asked, ...before.filter((fingerprint) => !shown.has(fingerprint))]),
    ].sort()
    if (before.length === next.length && before.every((value, i) => value === next[i]))
      return { kind: "unchanged" }
    const { kept } = withoutExcluded([...known.values()], next)
    kept.sort((a, b) => a.seq - b.seq)
    const set = new Set(before)
    const taken = next.filter((fingerprint) => !set.has(fingerprint)).length
    const returned = before.filter((fingerprint) => !next.includes(fingerprint)).length
    // eine gespeicherte Zeile, deren Nummer inzwischen ein anderer Schuss trägt (SF-22, nur ohne Rohstand)
    if (new Set(kept.map(shotKey)).size !== kept.length) return { kind: "unknownShot" }

    const span = shiftedSpan(
      { startedAtMs: card.startedAt.getTime(), endedAtMs: card.endedAt?.getTime() ?? null },
      current,
      kept
    )
    await tx.card.update({
      where: { id: cardId },
      data: {
        excludedShots: next,
        startedAt: new Date(span.startedAtMs),
        endedAt: span.endedAtMs === null ? null : new Date(span.endedAtMs),
        // wie `cardFeatures`: die häufigste Anzeigeart der übrigen Wertungsschüsse
        standScoring: standScoringOf(kept),
      },
    })
    const targetId = card.discipline.targetId
    await newRevision(
      tx,
      cardId,
      revision.number + 1,
      { shots: kept, reason: "excluded", rawSnapshotId: revision.rawSnapshotId },
      contentHash(kept),
      targetId !== null && Object.hasOwn(TARGETS, targetId) ? targetId : null
    )
    await recomputeDisciplineCard(tx, cardId)
    return { kind: "saved", out: taken, back: returned }
  })
}

/**
 * der Stand in der Transaktion von `writeRevision` mit den Merkmalen aus `features`; bei einer gewählten Disziplin rechnet
 * `recomputeDisciplineCard` sie danach neu
 */
async function writeCard(
  tx: Tx,
  input: RevisionInput,
  existing: Prisma.CardGetPayload<{ select: typeof EXISTING_SELECT }> | null,
  {
    sequence,
    cycle,
    block,
    targetId,
    features,
  }: {
    sequence: bigint | null
    cycle: number
    block: number
    /** das Scheibenbild der Disziplin, mit der die Scheibe rechnet: für den Ringverlust der Projektion */
    targetId: string | null
    features: ReturnType<typeof cardFeatures> & { standDisciplineId?: number | null }
  }
): Promise<RevisionResult> {
  const hash = contentHash(input.shots)
  const { sourceId, scheibenId } = input.card
  if (!existing) {
    const { id: cardId } = await tx.card.create({
      data: {
        ...features,
        sourceId,
        scheibenId,
        cycle,
        block,
        origin: input.card.origin,
        ownerId: input.card.ownerId ?? null,
        ownerPending: input.card.ownerPending ?? false,
        lastSequence: sequence,
      },
      select: { id: true },
    })
    return newRevision(tx, cardId, 1, input, hash, targetId)
  }

  const cardId = existing.id
  // eine Scheibe ohne Quelle bekommt ihre Rohdaten: nur eine vom Ausdruck, eingetragene nie
  if (existing.sourceId === null && sourceId === null)
    throw new RangeError(`Scheibe ${cardId} ohne Brücke: Angaben schreibt writeEnteredCard`)
  const upgrade = existing.sourceId === null && sourceId !== null
  if (upgrade && existing.origin !== "pdf")
    throw new RangeError(`Scheibe ${cardId} ist eingetragen und bekommt keine Rohdaten`)
  await tx.$queryRaw`SELECT id FROM "Card" WHERE id = ${cardId} FOR UPDATE`
  const current = existing.currentRevision
  if (
    current &&
    sequence !== null &&
    existing.lastSequence !== null &&
    sequence <= existing.lastSequence
  )
    return {
      cardId,
      revisionId: current.id,
      number: current.number,
      change: "stale",
      added: 0,
      removed: 0,
    }

  const stored = current
    ? await tx.shot.findMany({ where: { revisionId: current.id }, orderBy: { seq: "asc" } })
    : []
  if (
    !input.cardId &&
    Math.abs(existing.startedAt.getTime() - input.card.startedAtMs) > RECURRENCE_MIN_MS
  ) {
    // dieselbe ScheibenID, aber ein Beginn Wochen entfernt: nur dieselbe Scheibe, wenn ein Schuss wiederkehrt
    const known = new Set(stored.map((row) => row.fingerprint))
    if (!input.shots.some((shot) => known.has(shotFingerprint(shot))))
      throw new CardIdentityConflictError(cardId, cycle)
  }
  // die Angaben des Ausdrucks bleiben in ihrer Revision ([[adr-031]]): Rohdaten sind eine neue, keine Korrektur
  const change =
    !upgrade && current && current.contentHash !== hash
      ? shotChange(stored.map(shotFromRow), input.shots)
      : null
  await tx.card.update({
    where: { id: cardId },
    data: {
      ...features,
      flags: withSticky(features.flags, existing.flags, change?.kind === "correction"),
      ...identityUpdate(existing, input.card, cycle, block),
      ...(sequence === null ? {} : { lastSequence: sequence }),
    },
  })

  if (upgrade || !current)
    return newRevision(tx, cardId, current ? current.number + 1 : 1, input, hash, targetId)
  if (!change)
    return {
      cardId,
      revisionId: current.id,
      number: current.number,
      change: "unchanged",
      added: 0,
      removed: 0,
    }
  if (change.kind === "same") {
    // derselbe Inhalt unter einer älteren Prüfsumme (etwa nachgerechnete Merkmale): keine neue Revision
    await tx.cardRevision.update({ where: { id: current.id }, data: { contentHash: hash } })
    return {
      cardId,
      revisionId: current.id,
      number: current.number,
      change: "unchanged",
      added: 0,
      removed: 0,
    }
  }
  if (change.kind !== "update")
    return newRevision(tx, cardId, current.number + 1, input, hash, targetId)

  const idOf = new Map(stored.map((row) => [shotKey(row), row.id]))
  await tx.shot.deleteMany({
    where: { id: { in: change.remove.map((shot) => idOf.get(shotKey(shot))!) } },
  })
  await tx.shot.createMany({ data: shotRows(current.id, cardId, change.add) })
  await tx.cardRevision.update({
    where: { id: current.id },
    data: {
      contentHash: hash,
      ...(input.rawSnapshotId ? { rawSnapshotId: input.rawSnapshotId } : {}),
    },
  })
  await saveProjection(tx, cardId, current.id, input.shots.map(toMetricShot), targetId)
  return {
    cardId,
    revisionId: current.id,
    number: current.number,
    change: "updated",
    added: change.add.length,
    removed: change.remove.length,
  }
}

/**
 * Die Kennung ändert ein Stand nicht; nur eine Scheibe aus dem PDF bekommt beim ersten Snapshot ihre Rohdaten (Herkunft
 * dann „raw“, der Ort ist dann die Anlage). Eine andere Kennung als die vorhandene ist ein Fehler, kein stilles Umhängen.
 */
function identityUpdate(
  existing: {
    id: string
    sourceId: number | null
    scheibenId: number | null
    cycle: number
    block: number
    origin: CardOrigin
  },
  card: CardInput,
  cycle: number,
  block: number
) {
  if (card.sourceId === null || card.scheibenId === null) return {}
  if (existing.sourceId === null)
    return {
      sourceId: card.sourceId,
      scheibenId: card.scheibenId,
      cycle,
      block,
      origin: "raw" as const,
      place: null,
    }
  if (
    existing.sourceId !== card.sourceId ||
    existing.scheibenId !== card.scheibenId ||
    existing.cycle !== cycle ||
    existing.block !== block
  )
    throw new RangeError(
      `Scheibe ${existing.id}: andere Quelle, ScheibenID, anderer Zyklus oder Block`
    )
  return {}
}

async function newRevision(
  tx: Tx,
  cardId: string,
  number: number,
  input: Pick<RevisionInput, "shots" | "reason" | "rawSnapshotId">,
  hash: string,
  targetId: string | null
): Promise<RevisionResult> {
  const revision = await tx.cardRevision.create({
    data: {
      cardId,
      number,
      contentHash: hash,
      rawSnapshotId: input.rawSnapshotId ?? null,
      reason: input.reason,
    },
    select: { id: true },
  })
  await tx.shot.createMany({ data: shotRows(revision.id, cardId, input.shots) })
  await tx.card.update({ where: { id: cardId }, data: { currentRevisionId: revision.id } })
  await saveProjection(tx, cardId, revision.id, input.shots.map(toMetricShot), targetId)
  return {
    cardId,
    revisionId: revision.id,
    number,
    change: "created",
    added: input.shots.length,
    removed: 0,
  }
}

/**
 * die Angaben einer Revision ohne oder neben Einzelschüssen (Serien-Summen, Gesamtergebnis, Trefferlage,
 * [[adr-033]]); undefined ohne sie: Scheiben der Brücke rechnen nur aus ihren Schüssen
 */
export async function revisionSums(tx: Tx | Db, revisionId: bigint): Promise<CardSums | undefined> {
  const revision = await tx.cardRevision.findUnique({
    where: { id: revisionId },
    select: SUMS_SELECT,
  })
  return revision ? toCardSums(revision) : undefined
}

/** was eine Revision an Angaben ohne Einzelschüsse trägt; für `toCardSums` */
export const SUMS_SELECT = {
  totalRings: true,
  totalDecimalTenths: true,
  totalShots: true,
  centerXUm: true,
  centerYUm: true,
  centerShots: true,
  seriesSums: {
    orderBy: { series: "asc" },
    select: { series: true, shots: true, rings: true, decimalTenths: true },
  },
} satisfies Prisma.CardRevisionSelect

/** die Angaben einer gelesenen Revision (`SUMS_SELECT`) als `CardSums`; undefined ohne sie */
export function toCardSums(
  revision: Prisma.CardRevisionGetPayload<{ select: typeof SUMS_SELECT }>
): CardSums | undefined {
  const { seriesSums, totalShots, centerShots, centerXUm, centerYUm } = revision
  if (!seriesSums.length && totalShots === null && centerShots === null) return undefined
  return {
    series: seriesSums,
    total:
      totalShots === null
        ? null
        : {
            shots: totalShots,
            rings: revision.totalRings,
            decimalTenths: revision.totalDecimalTenths,
          },
    // die Datenbank hält Lage und Schusszahl der Trefferlage zusammen (CHECK)
    center:
      centerShots === null || centerXUm === null || centerYUm === null
        ? null
        : { xUm: centerXUm, yUm: centerYUm, shots: centerShots },
  }
}

/**
 * die Projektion einer Revision speichern; sie hängt an den Schüssen und den Angaben der Revision, der Ringverlust
 * dazu am Scheibenbild der Disziplin (`targetId`; ohne bekanntes Scheibenbild keiner)
 */
export async function saveProjection(
  tx: Tx,
  cardId: string,
  revisionId: bigint,
  shots: readonly MetricShot[],
  targetId: string | null,
  sums?: CardSums
): Promise<void> {
  // Merkmale der Scheibe gehen nicht ein (sie stehen in der Zeile der Scheibe); der Fachkern braucht nur die Angaben
  const card: PeriodCard = {
    id: cardId,
    startedAtMs: 0,
    kind: "training",
    complete: true,
    shots,
    ...(sums ? { sums } : {}),
  }
  const target =
    targetId !== null && Object.hasOwn(TARGETS, targetId) ? TARGETS[targetId as TargetId] : null
  const projection = cardProjection(card, target)
  const data = {
    revisionId,
    version: projection.version,
    probeOnly: projection.probeOnly,
    suspicious: projection.suspicious,
    printedShots: projection.printedShots,
    values: projection.values,
    records: projection.records as unknown as Prisma.InputJsonObject,
    // die Lagen für die kleinen Scheiben der Übersichten, gelesen nur für die gezeigten Scheiben (`cardMarks` in reads)
    marks: cardMarks(shots) as unknown as Prisma.InputJsonArray,
    detail: projection.detail as unknown as Prisma.InputJsonObject,
    series: projection.series as unknown as Prisma.InputJsonArray,
    ringLoss: projection.ringLoss
      ? (projection.ringLoss as unknown as Prisma.InputJsonObject)
      : Prisma.DbNull,
    shotValues: projection.shotValues
      ? (projection.shotValues as unknown as Prisma.InputJsonObject)
      : Prisma.DbNull,
    computedAt: new Date(),
  }
  await tx.cardProjection.upsert({
    where: { cardId },
    create: { cardId, ...data },
    update: data,
  })
}

/**
 * Projektionen neu rechnen, die veraltet sind (andere `version`, weil eine Kennzahl oder die Rechnung dahinter sich
 * geändert hat), zu einer früheren Revision gehören oder fehlen; je Scheibe in einer Transaktion unter der Sperre ihrer
 * Zeile, wie `writeRevision`, damit ein gleichzeitiger neuer Stand nicht von einer alten Projektion überschrieben wird.
 * In Stapeln; wahlweise nur eine Quelle. Gibt die Zahl der neu gerechneten zurück.
 */
export async function refreshProjections(
  db: Db,
  {
    limit = 200,
    sourceId,
    cardIds,
    exclude = [],
    onFailure,
  }: {
    limit?: number
    sourceId?: number
    /** nur diese Scheiben (eingetragene haben keine Quelle; Tests) */
    cardIds?: readonly string[]
    /** Scheiben, die hier nicht noch einmal versucht werden (sie sind in diesem Lauf schon gescheitert) */
    exclude?: readonly string[]
    /** mit: eine scheiternde Scheibe wird gemeldet und übergangen; ohne: der Fehler bricht ab */
    onFailure?: (cardId: string, error: unknown) => void
  } = {}
): Promise<number> {
  const version = projectionVersion()
  const onlyCards =
    cardIds === undefined ? Prisma.empty : Prisma.sql`AND c.id = ANY(${[...cardIds]})`
  const onlySource =
    sourceId === undefined ? Prisma.empty : Prisma.sql`AND c."sourceId" = ${sourceId}`
  const notExcluded = exclude.length ? Prisma.sql`AND c.id <> ALL(${[...exclude]})` : Prisma.empty
  const stale = await db.$queryRaw<{ id: string }[]>`
    SELECT c.id FROM "Card" c LEFT JOIN "CardProjection" p ON p."cardId" = c.id
     WHERE c."currentRevisionId" IS NOT NULL
       AND (p."cardId" IS NULL OR p.version <> ${version} OR p."revisionId" <> c."currentRevisionId")
       ${onlySource}
       ${onlyCards}
       ${notExcluded}
     ORDER BY c.id
     LIMIT ${limit}`
  let done = 0
  for (const { id } of stale) {
    try {
      await db.$transaction(async (tx) => {
        const [card] = await tx.$queryRaw<
          { currentRevisionId: bigint | null; targetId: string | null }[]
        >`
          SELECT c."currentRevisionId", d."targetId"
            FROM "Card" c JOIN "Discipline" d ON d.id = c."disciplineId"
           WHERE c.id = ${id}
             FOR UPDATE OF c`
        if (!card?.currentRevisionId) return
        const shots = await tx.shot.findMany({
          where: { revisionId: card.currentRevisionId },
          orderBy: { seq: "asc" },
        })
        await saveProjection(
          tx,
          id,
          card.currentRevisionId,
          shots.map(shotFromRow).map(toMetricShot),
          card.targetId,
          await revisionSums(tx, card.currentRevisionId)
        )
      })
      done++
    } catch (error) {
      if (!onFailure) throw error
      onFailure(id, error)
    }
  }
  return done
}

/** so viele Stapel höchstens: Schutz vor einer Schleife, falls eine Projektion veraltet bliebe */
const MAX_REFRESH_ROUNDS = 10_000

/**
 * Alle veralteten Projektionen nachrechnen, in Stapeln von `refreshProjections`, bis ein Stapel nicht mehr voll ist; eine
 * Scheibe, an der die Rechnung scheitert, wird gemeldet und in diesem Lauf nicht noch einmal versucht. Der
 * Server ruft das beim Start (`instrumentation-node.ts`), damit eine neue `projectionVersion` (neue Kennzahl, neue Form
 * der Projektion) ohne Zutun in den Übersichten ankommt. Gibt die Zahl der neu gerechneten zurück.
 */
export async function refreshStaleProjections(
  db: Db,
  {
    batch = 200,
    sourceId,
    onFailure = (cardId: string, error: unknown) =>
      console.error(`Projektion der Scheibe ${cardId} nicht gerechnet:`, error),
  }: {
    batch?: number
    sourceId?: number
    /** eine Scheibe, an der die Rechnung scheitert: gemeldet, übergangen, beim nächsten Start wieder versucht */
    onFailure?: (cardId: string, error: unknown) => void
  } = {}
): Promise<number> {
  // eine scheiternde Scheibe stünde in jedem Stapel wieder vorn (nach Id) und hielte alle nach ihr auf
  const failed = new Set<string>()
  let total = 0
  for (let round = 0; round < MAX_REFRESH_ROUNDS; round++) {
    let failures = 0
    const done = await refreshProjections(db, {
      limit: batch,
      sourceId,
      exclude: [...failed],
      onFailure: (cardId, error) => {
        failed.add(cardId)
        failures++
        onFailure(cardId, error)
      },
    })
    total += done
    if (done + failures < batch) break
  }
  return total
}

/**
 * Alle Scheiben mit veralteter Zuordnung ihrer Disziplin nachrechnen, in Stapeln von `refreshDisciplineCards`, wie
 * `refreshStaleProjections`. Der Server ruft das nach dem Speichern einer Zuordnung, beim Start und stündlich: Ein Stand,
 * der nach einem Lauf noch mit der alten Version geschrieben wurde, wartet so höchstens eine Stunde.
 */
export async function refreshStaleDisciplineCards(
  db: Db,
  {
    batch = 200,
    sourceId,
    onFailure = (cardId: string, error: unknown) =>
      console.error(
        `Scheibe ${cardId} nicht nachgerechnet:`,
        error instanceof Error ? error.name : "unbekannter Fehler"
      ),
  }: {
    batch?: number
    sourceId?: number
    onFailure?: (cardId: string, error: unknown) => void
  } = {}
): Promise<number> {
  const failed = new Set<string>()
  let total = 0
  for (let round = 0; round < MAX_REFRESH_ROUNDS; round++) {
    let failures = 0
    const done = await refreshDisciplineCards(db, {
      limit: batch,
      sourceId,
      exclude: [...failed],
      onFailure: (cardId, error) => {
        failed.add(cardId)
        failures++
        onFailure(cardId, error)
      },
    })
    total += done
    if (done + failures < batch) break
  }
  return total
}

/** die Schüsse der aktuellen Revision einer Scheibe in Abgabefolge; leer ohne Revision (auch ohne Scheibe) */
export async function currentShotsOf(db: Db, cardId: string): Promise<ShotInput[]> {
  const card = await db.card.findUnique({
    where: { id: cardId },
    select: { currentRevisionId: true },
  })
  if (!card?.currentRevisionId) return []
  const rows = await db.shot.findMany({
    where: { revisionId: card.currentRevisionId },
    orderBy: { seq: "asc" },
  })
  return rows.map(shotFromRow)
}

/** ein gespeicherter Schuss als Eingabe */
export function shotFromRow(row: {
  seq: number
  stellung: number
  treffer: number
  series: number | null
  xUm: number | null
  yUm: number | null
  ring: number | null
  decimalTenths: number | null
  distanceTenthsUm: number | null
  innerTen: boolean | null
  displayMode: number | null
  firedAt: Date | null
  flags: string[]
}): ShotInput {
  return {
    seq: row.seq,
    stellung: row.stellung,
    treffer: row.treffer,
    series: row.series,
    xUm: row.xUm,
    yUm: row.yUm,
    ring: row.ring,
    decimalTenths: row.decimalTenths,
    distanceTenthsUm: row.distanceTenthsUm,
    innerTen: row.innerTen,
    displayMode: row.displayMode,
    firedAtMs: row.firedAt === null ? null : row.firedAt.getTime(),
    flags: row.flags,
  }
}

/**
 * Familie einer Disziplin umhängen (Admin): Die Scheiben führen die Familie für den Index der Übersichten mit, deshalb
 * ziehen sie in derselben Transaktion mit.
 */
export async function setDisciplineFamily(
  db: Db,
  disciplineId: number,
  familyId: number | null
): Promise<number> {
  return db.$transaction((tx) => moveDisciplineFamily(tx, disciplineId, familyId))
}

/** die Familie einer Disziplin und ihrer Scheiben in einer laufenden Transaktion umhängen (Admin) */
export async function moveDisciplineFamily(
  tx: Tx,
  disciplineId: number,
  familyId: number | null
): Promise<number> {
  await tx.discipline.update({ where: { id: disciplineId }, data: { familyId } })
  const { count } = await tx.card.updateMany({ where: { disciplineId }, data: { familyId } })
  return count
}

/**
 * Scheiben, deren Merkmale mit einer älteren Zuordnung ihrer Disziplin gerechnet sind (`Card.disciplineVersion`), aus
 * den gespeicherten Schüssen neu rechnen: Gegenprobe je Schuss, Merkmale der Disziplin, `complete`, Projektion. Je
 * Scheibe unter der Sperre ihrer Zeile; Rohdaten werden nicht neu gedeutet. Gibt die Zahl der neu gerechneten zurück.
 */
export async function refreshDisciplineCards(
  db: Db,
  {
    limit = 200,
    sourceId,
    cardIds,
    exclude = [],
    onFailure,
  }: {
    limit?: number
    sourceId?: number
    /** nur diese Scheiben (eingetragene haben keine Quelle; Tests) */
    cardIds?: readonly string[]
    /** Scheiben, die hier nicht noch einmal versucht werden (sie sind in diesem Lauf schon gescheitert) */
    exclude?: readonly string[]
    /** mit: eine scheiternde Scheibe wird gemeldet und übergangen; ohne: der Fehler bricht ab */
    onFailure?: (cardId: string, error: unknown) => void
  } = {}
): Promise<number> {
  const onlySource =
    sourceId === undefined ? Prisma.empty : Prisma.sql`AND c."sourceId" = ${sourceId}`
  const onlyCards =
    cardIds === undefined ? Prisma.empty : Prisma.sql`AND c.id = ANY(${[...cardIds]})`
  const notExcluded = exclude.length ? Prisma.sql`AND c.id <> ALL(${[...exclude]})` : Prisma.empty
  const stale = await db.$queryRaw<{ id: string }[]>`
    SELECT c.id FROM "Card" c JOIN "Discipline" d ON d.id = c."disciplineId"
     WHERE c."disciplineVersion" <> d.version
       ${onlySource}
       ${onlyCards}
       ${notExcluded}
     ORDER BY c.id
     LIMIT ${limit}`
  let done = 0
  for (const { id } of stale) {
    try {
      await db.$transaction((tx) => recomputeDisciplineCard(tx, id))
      done++
    } catch (error) {
      if (!onFailure) throw error
      onFailure(id, error)
    }
  }
  return done
}

/** eine Scheibe mit der aktuellen Zuordnung ihrer Disziplin neu rechnen (`refreshDisciplineCards`) */
async function recomputeDisciplineCard(tx: Tx, cardId: string): Promise<void> {
  // dieselbe Sperre wie `writeRevision` (Quelle, ScheibenID), vor der Zeile: Ein Stand, der gleichzeitig geschrieben
  // wird, liest die Prüfsumme danach und hält die nachgerechnete nicht für eine Korrektur
  const [key] = await tx.$queryRaw<{ sourceId: number | null; scheibenId: number | null }[]>`
    SELECT "sourceId", "scheibenId" FROM "Card" WHERE id = ${cardId}`
  if (key?.sourceId != null && key.scheibenId != null)
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${key.sourceId}::int, ${key.scheibenId}::int)`
  const [row] = await tx.$queryRaw<
    {
      currentRevisionId: bigint | null
      state: CardState
      flags: string[]
      origin: CardOrigin
      targetId: string | null
      plannedShots: number | null
      meytonId: number | null
      version: number
    }[]
  >`
    SELECT c."currentRevisionId", c.state, c.flags, c.origin, d."targetId", d."plannedShots", d."meytonId",
           d.version
      FROM "Card" c JOIN "Discipline" d ON d.id = c."disciplineId"
     WHERE c.id = ${cardId}
       FOR UPDATE OF c`
  if (!row) return
  const revisionId = row.currentRevisionId
  if (!revisionId) {
    await tx.card.update({ where: { id: cardId }, data: { disciplineVersion: row.version } })
    await reapplyPrintouts(tx, cardId, row.origin, key?.sourceId ?? null)
    return
  }
  const targetId =
    row.targetId !== null && Object.hasOwn(TARGETS, row.targetId)
      ? (row.targetId as TargetId)
      : null
  const rows = await tx.shot.findMany({ where: { revisionId }, orderBy: { seq: "asc" } })
  const shots = rows.map(shotFromRow)
  // die Merkmale je Schuss neu aus den Werten; was nicht aus den Werten kommt, bleibt
  const checkables = shots.map((shot) => ({
    ...shot,
    flags: baseShotFlags({ ...shot, overTarget: shot.flags.includes(FLAG_OVER_TARGET) }),
  }))
  const { suspicious, targetMismatch } = verifyShots(targetId, checkables)
  const next = shots.map((shot, i) => ({
    ...shot,
    flags: [
      ...shot.flags.filter((flag) => !DERIVED_SHOT_FLAGS.includes(flag)),
      ...checkables[i].flags,
      ...(suspicious[i] ? [FLAG_SUSPICIOUS] : []),
    ],
  }))
  const sameFlags = (a: readonly string[], b: readonly string[]) =>
    [...a].sort().join("|") === [...b].sort().join("|")
  const changed = next.flatMap((shot, i) => (sameFlags(shot.flags, shots[i].flags) ? [] : [i]))
  for (const i of changed)
    await tx.shot.update({ where: { id: rows[i].id }, data: { flags: [...next[i].flags] } })
  const sums = await revisionSums(tx, revisionId)
  // eine Revision ohne Brücke hält ihre Angaben in der Prüfsumme (`writeEnteredCard` vergleicht mit ihr)
  if (changed.length)
    await tx.cardRevision.update({
      where: { id: revisionId },
      data: { contentHash: row.origin === "raw" ? contentHash(next) : detailsHash(next, sums) },
    })

  const counts = revisionCounts(shots, sums)
  const flags = [
    ...detailFlags({
      origin: row.origin,
      ...counts,
      plannedShots: plannedShotsOf(row.meytonId, row.plannedShots),
      targetId,
      targetMismatch,
    }),
    ...row.flags.filter((flag) => !(MAPPING_FLAGS as readonly string[]).includes(flag)),
  ]
  await tx.card.update({
    where: { id: cardId },
    data: {
      flags,
      complete: isComplete(row.state, flags) && counts.valued,
      disciplineVersion: row.version,
    },
  })
  await saveProjection(tx, cardId, revisionId, next.map(toMetricShot), targetId, sums)
  await reapplyPrintouts(tx, cardId, row.origin, key?.sourceId ?? null)
}

/**
 * Eine Scheibe vom Ausdruck ohne Brücke nimmt nach einer anderen Disziplin (oder deren Scheibenbild, Schusszahl) die
 * gespeicherten Lesungen ihrer Ausdrucke neu an: Eine Lesung, die zur alten nicht passte, passt vielleicht jetzt.
 */
async function reapplyPrintouts(
  tx: Tx,
  cardId: string,
  origin: CardOrigin,
  sourceId: number | null
): Promise<void> {
  if (origin !== "pdf" || sourceId !== null) return
  // erst hier geladen: `printouts/apply` schreibt über `entered`, das auf diesem Modul aufbaut
  const { applyPrintoutValues } = await import("../printouts/apply")
  await applyPrintoutValues(tx, cardId)
}

/**
 * Die gewählte Wertung einer Scheibe setzen (Seite der Scheibe): nur die eigene, nicht gelöschte; false, wenn es sie für
 * den Schützen nicht gibt
 */
export async function chooseCardScoring(
  db: Db,
  query: { cardId: string; ownerId: string; scoring: Scoring }
): Promise<boolean> {
  const { count } = await db.card.updateMany({
    where: { id: query.cardId, ownerId: query.ownerId, ...VISIBLE_CARD },
    data: { scoringChoice: query.scoring },
  })
  return count === 1
}

/**
 * Die Wertung einer Familie für die Schnitte des Schützen speichern: nur eine Familie, in der er eigene, nicht gelöschte
 * Scheiben hat; false sonst
 */
export async function saveFamilyScoring(
  db: Db,
  query: { familySlug: string; ownerId: string; scoring: Scoring }
): Promise<boolean> {
  const family = await db.family.findFirst({
    where: { slug: query.familySlug, cards: { some: { ownerId: query.ownerId, ...VISIBLE_CARD } } },
    select: { id: true },
  })
  if (!family) return false
  await db.familyScoring.upsert({
    where: { userId_familyId: { userId: query.ownerId, familyId: family.id } },
    create: { userId: query.ownerId, familyId: family.id, scoring: query.scoring },
    update: { scoring: query.scoring },
  })
  return true
}

/**
 * Die gewählte Art einer Scheibe setzen (Seite der Scheibe): nur die eigene, nicht gelöschte, auch eine nur aus Probe.
 * `missing`, wenn es sie für den Schützen nicht gibt
 */
export async function chooseCardKind(
  db: Db,
  query: { cardId: string; ownerId: string; kind: CardKind }
): Promise<"saved" | "missing"> {
  // Prüfen und Schreiben in einem Befehl
  const { count } = await db.card.updateMany({
    where: { id: query.cardId, ownerId: query.ownerId, ...VISIBLE_CARD },
    data: { kindChoice: query.kind },
  })
  return count === 1 ? "saved" : "missing"
}

/** eine Disziplin, die der Schütze für eine Scheibe wählen kann (`disciplineOptions` in reads) */
export interface DisciplineOption {
  id: number
  name: string
  /** Anzeige der Familie; null ohne */
  family: string | null
  /** die Disziplin am Stand (aus Meyton) */
  stand: boolean
  /** die, mit der die Scheibe gerade zählt */
  current: boolean
  /** die Wertung, in der die Scheibe mit ihr zählt (`cardScoring`): eine eigene Wahl bleibt, sonst die der Disziplin */
  scoring: Scoring
}

/** was für die Wahl der Disziplin an der Scheibe hängt: ihre und die vom Stand, mit Anlage und Scheibenbild */
export const CHOICE_SELECT = {
  disciplineId: true,
  standDisciplineId: true,
  discipline: { select: { siteId: true, targetId: true } },
  standDiscipline: { select: { siteId: true, targetId: true } },
} satisfies Prisma.CardSelect

/**
 * Wählbar sind an der Anlage der Disziplin vom Stand: die aktuelle, die vom Stand (zurück), solange der Admin sie nicht
 * ignoriert (sonst verschwände die Scheibe), und die eingeordneten Disziplinen mit Familie und demselben Scheibenbild,
 * nicht ignoriert. Die Werte bleiben, wie Meyton sie gemessen hat: Ein anderes Scheibenbild zeigte die Treffer auf Ringen,
 * mit denen Meyton nicht gewertet hat. Ohne Scheibenbild am Stand nur zurück.
 */
export function choiceWhere(card: Prisma.CardGetPayload<{ select: typeof CHOICE_SELECT }>) {
  const standId = card.standDisciplineId ?? card.disciplineId
  const stand = card.standDiscipline ?? card.discipline
  return {
    standId,
    where: {
      siteId: stand.siteId,
      OR: [
        { id: card.disciplineId },
        { id: standId, ignoredAt: null },
        ...(stand.targetId === null
          ? []
          : [
              {
                targetId: stand.targetId,
                ignoredAt: null,
                confirmedAt: { not: null },
                familyId: { not: null },
              },
            ]),
      ],
    } satisfies Prisma.DisciplineWhereInput,
  }
}

/**
 * Die Disziplin einer eigenen, sichtbaren Scheibe wählen (Seite der Scheibe): Die Familie zieht mit, Merkmale und
 * Projektion rechnet `recomputeDisciplineCard` mit der gewählten neu; die vom Stand bleibt vermerkt, bis der Schütze
 * sie wieder wählt. Unter derselben Sperre wie `writeRevision` (Quelle, ScheibenID, dann die Zeile), die gewählte
 * Disziplin `FOR SHARE` vor der Prüfung (gegen ein gleichzeitiges Umordnen durch den Admin). `missing`, wenn es die
 * Scheibe für ihn nicht gibt; `notAllowed` für eine Disziplin außerhalb von `choiceWhere`.
 */
export async function chooseCardDiscipline(
  db: Db,
  query: { cardId: string; ownerId: string; disciplineId: number }
): Promise<"saved" | "missing" | "notAllowed"> {
  return db.$transaction(async (tx) => {
    if (!(await lockCard(tx, query.cardId))) return "missing"
    const card = await tx.card.findFirst({
      where: { id: query.cardId, ownerId: query.ownerId, ...VISIBLE_CARD },
      select: CHOICE_SELECT,
    })
    if (!card) return "missing"
    if (query.disciplineId === card.disciplineId) return "saved"
    const [discipline] = await tx.$queryRaw<{ familyId: number | null }[]>`
      SELECT "familyId" FROM "Discipline" WHERE id = ${query.disciplineId} FOR SHARE`
    if (!discipline) return "notAllowed"
    const choice = choiceWhere(card)
    const allowed = await tx.discipline.findFirst({
      where: { AND: [choice.where, { id: query.disciplineId }] },
      select: { id: true },
    })
    if (!allowed) return "notAllowed"
    await tx.card.update({
      where: { id: query.cardId },
      data: {
        disciplineId: query.disciplineId,
        standDisciplineId: query.disciplineId === choice.standId ? null : choice.standId,
        familyId: discipline.familyId,
        disciplineVersion: -1,
      },
    })
    await recomputeDisciplineCard(tx, query.cardId)
    return "saved"
  })
}
