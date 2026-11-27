// Korpus der Ausdrucke: liest jedes PDF der genannten Ordner (rekursiv) mit dem Leser der Werte und schreibt je Datei
// unter ihrem sha256, was er gelesen hat (Seiten, Layout, Ergebnis, Schüsse, weggelassene Teile, Prüfungen). Mit
// `--compare` zählt es die Übergänge gegen einen früheren Lauf. So lässt sich eine Änderung am Leser an allen
// Ausdrucken messen, die lokal liegen ([[meyton-printout]]).
//
// Im Prozess gelesen, nicht im Kindprozess: nur für Dateien, die lokal liegen. Ausgabe und Bericht nennen nur Zahlen und
// Prüfsummen, keine Namen, IDs oder Daten (ADR-029). Berichte gehören nach `reports/printout-corpus/` (gitignored).
//
// Mit `--truth` gleicht es die Werte jedes Ausdrucks mit den Rohdaten der Brücke in der lokalen Dev-Datenbank ab: Scheiben
// aller Konten mit derselben ScheibenID am Abend der Druckzeit (`truthOf`). Nur gegen die lokale Dev-Datenbank (`--force`
// für eine andere lokale).
//
//   pnpm --filter spiegel printout-corpus <ordner…> --out <datei.json> [--compare <alt.json>] [--truth]

import "dotenv/config"

import { createHash } from "node:crypto"
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"

import { zonedWallTimeMs } from "@vereinsheim/lib/format"
import { MeytonPdfError } from "@vereinsheim/meyton-pdf/errors"
import { readPrintout } from "@vereinsheim/meyton-pdf/printout"
import { printoutReading } from "@vereinsheim/meyton-pdf/reading"
import { readPrintoutValues } from "@vereinsheim/meyton-pdf/values"
import { eveningDay } from "@vereinsheim/shot-ui/period/calendar"

import { createPrismaClient, type Db } from "../src/lib/db"
import { DEV_DATABASE_URL } from "../test/dev-database"
import { assertDevDatabase } from "./dev-guard"

import {
  compareCorpora,
  summarizeCorpus,
  truthOf,
  type Corpus,
  type CorpusEntry,
  type TruthCard,
  type TruthShot,
} from "./printout-corpus/report"

const CALL =
  "Aufruf: pnpm --filter spiegel printout-corpus <ordner…> --out <datei.json> [--compare <alt.json>] [--truth]"

// Aufrufe über pnpm laufen im Ordner der App; Pfade gelten wie getippt vom Root des Repos aus.
const ROOT = process.env.INIT_CWD ?? process.cwd()

function argsOf(argv: readonly string[]) {
  const valueOf = (flag: string) => {
    const at = argv.indexOf(flag)
    return at === -1 ? null : (argv[at + 1] ?? null)
  }
  const flagged = new Set(
    ["--out", "--compare"].map((f) => argv.indexOf(f) + 1).filter((i) => i > 0)
  )
  const folders = argv.filter((a, i) => !a.startsWith("--") && !flagged.has(i))
  const out = valueOf("--out")
  if (folders.length === 0 || out === null) throw new Error(CALL)
  const compare = valueOf("--compare")
  return {
    folders: folders.map((f) => resolve(ROOT, f)),
    out: resolve(ROOT, out),
    compare: compare === null ? null : resolve(ROOT, compare),
    truth: argv.includes("--truth"),
    force: argv.includes("--force"),
  }
}

function pdfsIn(folder: string): string[] {
  const found: string[] = []
  for (const name of readdirSync(folder)) {
    const path = join(folder, name)
    if (statSync(path).isDirectory()) found.push(...pdfsIn(path))
    else if (name.toLowerCase().endsWith(".pdf")) found.push(path)
  }
  return found
}

/** ein Feld als Liste, gleich ob der Leser es schon kennt */
function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

/** Ergebnisse der Prüfungen als `{ id: outcome }`, gleich ob der Leser sie schon meldet */
function checksOf(value: unknown): Record<string, string> {
  const checks: Record<string, string> = {}
  for (const item of listOf(value)) {
    if (item !== null && typeof item === "object" && "id" in item && "outcome" in item)
      checks[String(item.id)] = String(item.outcome)
  }
  return checks
}

/** was der Abgleich mit den Rohdaten von einer Datei braucht; null, wenn es nichts abzugleichen gibt */
interface TruthInput {
  scheibenId: number
  /** Druckzeit; ohne Zeitzone als Wanduhr in `local` */
  printed: { epochMs: number | null; local: string }
  probe: boolean
  shots: TruthShot[]
}

const PROBE_MODES = new Set(["Probe", "Vorbereitung/Probe"])

async function entryOf(
  bytes: Uint8Array
): Promise<{ entry: CorpusEntry; truth: TruthInput | null }> {
  try {
    const [printout, values] = await Promise.all([readPrintout(bytes), readPrintoutValues(bytes)])
    const mode = values.mode?.trim() ?? null
    const truth: TruthInput | null =
      printout.id.kind === "found" &&
      printout.createdAt !== null &&
      values.shots.length > 0 &&
      (mode === "Wertung" || (mode !== null && PROBE_MODES.has(mode)))
        ? {
            scheibenId: printout.id.value,
            printed: { epochMs: printout.createdAt.epochMs, local: printout.createdAt.local },
            probe: mode !== "Wertung",
            shots: values.shots.map((shot) => ({
              decimalTenths: shot.value,
              innerTen: shot.innerTen,
            })),
          }
        : null
    return { entry: readingEntry(printout, values), truth }
  } catch (error) {
    return {
      truth: null,
      entry: {
        pages: null,
        layout: null,
        kind: "failed",
        problem: error instanceof MeytonPdfError ? error.code : "error",
        shots: null,
        dropped: [],
        checks: {},
      },
    }
  }
}

/** die Lesung einer Datei als Eintrag (rein, ohne pdf.js) */
function readingEntry(
  printout: Awaited<ReturnType<typeof readPrintout>>,
  values: Awaited<ReturnType<typeof readPrintoutValues>>
): CorpusEntry {
  const result = printoutReading(values, { producer: printout.producer })
  if (result.kind === "ok") {
    const reading = result.reading as unknown as Record<string, unknown>
    return {
      pages: printout.pages,
      layout: result.reading.layout,
      kind: "ok",
      problem: null,
      shots: result.reading.shots.length,
      dropped: listOf(reading.dropped).map(String),
      checks: checksOf(reading.checks),
    }
  }
  const rejected = result as unknown as Record<string, unknown>
  return {
    pages: printout.pages,
    layout: result.layout,
    kind: "rejected",
    problem: result.problem,
    shots: values.shots.length,
    dropped: [],
    checks: checksOf(rejected.checks),
  }
}

/** Schüsse der Scheiben der Brücke je ScheibenID, mit dem Abend ihres Beginns */
async function bridgeCards(db: Db, scheibenIds: number[]) {
  const site = await db.site.findFirst({ orderBy: { id: "asc" }, select: { timeZone: true } })
  if (!site) throw new Error("keine Anlage in der Datenbank")
  const cards = await db.card.findMany({
    where: { origin: "raw", scheibenId: { in: scheibenIds } },
    select: {
      scheibenId: true,
      startedAt: true,
      currentRevision: {
        select: {
          shots: {
            orderBy: [{ stellung: "asc" }, { treffer: "asc" }],
            select: { stellung: true, decimalTenths: true, innerTen: true },
          },
        },
      },
    },
  })
  const byKey = new Map<string, TruthCard[]>()
  for (const card of cards) {
    const shots = card.currentRevision?.shots ?? []
    const pick = (probe: boolean) =>
      shots
        .filter((s) => (s.stellung === 0) === probe && s.decimalTenths !== null)
        .map((s) => ({ decimalTenths: s.decimalTenths!, innerTen: s.innerTen === true }))
    const key = `${card.scheibenId}|${eveningDay(card.startedAt.getTime(), site.timeZone)}`
    byKey.set(key, [...(byKey.get(key) ?? []), { probe: pick(true), scored: pick(false) }])
  }
  return { byKey, timeZone: site.timeZone }
}

async function main() {
  const { folders, out, compare, truth, force } = argsOf(process.argv.slice(2))
  const corpus: Corpus = {}
  const inputs = new Map<string, TruthInput | null>()
  for (const folder of folders) {
    for (const path of pdfsIn(folder)) {
      const bytes = new Uint8Array(readFileSync(path))
      const sha = createHash("sha256").update(bytes).digest("hex")
      if (corpus[sha] !== undefined) continue
      const read = await entryOf(bytes)
      corpus[sha] = read.entry
      inputs.set(sha, read.truth)
    }
  }
  if (truth) {
    const url = process.env.DATABASE_URL ?? DEV_DATABASE_URL
    assertDevDatabase(url, force)
    const db = createPrismaClient(url)
    try {
      const ids = [...new Set([...inputs.values()].flatMap((i) => (i ? [i.scheibenId] : [])))]
      const { byKey, timeZone } = await bridgeCards(db, ids)
      for (const [sha, input] of inputs) {
        if (input === null) {
          corpus[sha].truth = null
          continue
        }
        const printedMs =
          input.printed.epochMs ?? zonedWallTimeMs(Date.parse(`${input.printed.local}Z`), timeZone)
        const cards = byKey.get(`${input.scheibenId}|${eveningDay(printedMs, timeZone)}`) ?? []
        corpus[sha].truth = truthOf(input.shots, cards, input.probe)
      }
    } finally {
      await db.$disconnect()
    }
  }
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, `${JSON.stringify(corpus, null, 2)}\n`)
  const lines = summarizeCorpus(corpus)
  if (compare !== null) {
    const before = JSON.parse(readFileSync(compare, "utf8")) as Corpus
    const { transitions, changed } = compareCorpora(before, corpus)
    lines.push("", "Übergänge:", ...transitions)
    if (changed.length > 0) lines.push("", "Geändert:", ...changed)
  }
  process.stdout.write(`${lines.join("\n")}\n`)
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
