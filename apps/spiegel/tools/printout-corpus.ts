// Korpus der Ausdrucke: liest jedes PDF der genannten Ordner (rekursiv) mit dem Leser der Werte und schreibt je Datei
// unter ihrem sha256, was er gelesen hat (Seiten, Layout, Ergebnis, Schüsse, weggelassene Teile, Prüfungen). Mit
// `--compare` zählt es die Übergänge gegen einen früheren Lauf. So lässt sich eine Änderung am Leser an allen
// Ausdrucken messen, die lokal liegen ([[meyton-printout]]).
//
// Im Prozess gelesen, nicht im Kindprozess: nur für Dateien, die lokal liegen. Ausgabe und Bericht nennen nur Zahlen und
// Prüfsummen, keine Namen, IDs oder Daten (ADR-029). Berichte gehören nach `reports/printout-corpus/` (gitignored).
//
//   pnpm --filter spiegel printout-corpus <ordner…> --out <datei.json> [--compare <alt.json>]

import { createHash } from "node:crypto"
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"

import { MeytonPdfError } from "@vereinsheim/meyton-pdf/errors"
import { readPrintout } from "@vereinsheim/meyton-pdf/printout"
import { printoutReading } from "@vereinsheim/meyton-pdf/reading"
import { readPrintoutValues } from "@vereinsheim/meyton-pdf/values"

import {
  compareCorpora,
  summarizeCorpus,
  type Corpus,
  type CorpusEntry,
} from "./printout-corpus/report"

const CALL =
  "Aufruf: pnpm --filter spiegel printout-corpus <ordner…> --out <datei.json> [--compare <alt.json>]"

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

async function entryOf(bytes: Uint8Array): Promise<CorpusEntry> {
  try {
    const [printout, values] = await Promise.all([readPrintout(bytes), readPrintoutValues(bytes)])
    const result = printoutReading(values, { producer: printout.producer })
    const extra = result as unknown as Record<string, unknown>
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
    return {
      pages: printout.pages,
      layout: result.layout,
      kind: "rejected",
      problem: result.problem,
      shots: values.shots.length,
      dropped: [],
      checks: checksOf(extra.checks),
    }
  } catch (error) {
    return {
      pages: null,
      layout: null,
      kind: "failed",
      problem: error instanceof MeytonPdfError ? error.code : "error",
      shots: null,
      dropped: [],
      checks: {},
    }
  }
}

async function main() {
  const { folders, out, compare } = argsOf(process.argv.slice(2))
  const corpus: Corpus = {}
  for (const folder of folders) {
    for (const path of pdfsIn(folder)) {
      const bytes = new Uint8Array(readFileSync(path))
      const sha = createHash("sha256").update(bytes).digest("hex")
      if (corpus[sha] === undefined) corpus[sha] = await entryOf(bytes)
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
