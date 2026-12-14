// Skriptprüfung der App: Bedienung, die kein Test im Node sieht (echte Klicks und Tasten, Fokus, Blätter, Kleben und
// Springen, Geometrie bei mehreren Fenstergrößen, Anker, Rückwege), gegen die laufende App mit dem Demo-Konto. Nicht im
// Gate: braucht Chrome, einen laufenden Server und Daten. Ohne feste Zahlen, denn die App zeigt echte Scheiben; geprüft
// werden Struktur, Lage und Gleichheiten. Der Abschnitt „Detailtiefen“ braucht die Demo-Scheiben ohne Brücke in jeder
// Detailtiefe, die `seed:own --demo` mit anlegt. Der Abschnitt „Tagebuch“ steht in `pruefen-diary.ts`.
//
//   pnpm --filter spiegel seed:own --demo      einmal: die Scheiben dem Demo-Konto
//   pnpm --filter spiegel pruefen              gegen http://localhost:3002 (BASE_URL), `--alle` zeigt jede Prüfung
//   pnpm --filter spiegel pruefen --start      startet den gebauten Stand dieses Checkouts auf :3012 und prüft ihn
//   … --nur <abschnitt>                        nur Abschnitte, deren Name das Wort enthält

import type { ChildProcess } from "node:child_process"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { formatIsoDate, wallTimeOfMs } from "@vereinsheim/lib/format"
import { HELP_TOPICS } from "@vereinsheim/shot-help/topics"

import { Browser, type Page } from "@vereinsheim/pruefen/browser"
import {
  barDoesNotCover,
  type Check,
  dialogFocus,
  noSideScroll,
  pageText,
  themeNoFlash,
} from "@vereinsheim/pruefen/common"
import { startServer } from "@vereinsheim/pruefen/server"
import { DEMO_EMAIL } from "./demo-account"
import { login, pickCard } from "./demo-session"
import { diary } from "./pruefen-diary"
import { fetchErrorText } from "../src/lib/fetch-card/texts"
import { samplePrintout } from "./printout-sample"

/** mit `--start`: der eigene Produktions-Server aus `.next` dieses Checkouts (nach `build` bzw. `pnpm check`) */
const START = process.argv.includes("--start")
const START_PORT = 3012
/** `BASE_URL` darf nur mit diesem Schalter auf einen nicht lokalen Server zeigen */
const ANY_HOST = process.argv.includes("--fremder-host")
const BASE = (
  START ? `http://localhost:${START_PORT}` : (process.env.BASE_URL ?? "http://localhost:3002")
).replace(/\/$/, "")

const out = (text = "") => process.stdout.write(`${text}\n`)

type Result = { ok: boolean; name: string; detail: string }
const results: Result[] = []
const started = Date.now()
function check(name: string, ok: boolean, detail: unknown = "") {
  results.push({ ok, name, detail: typeof detail === "string" ? detail : JSON.stringify(detail) })
}

/** ein Abschnitt der Prüfung; bricht er ab, steht das als FAIL im Bericht, die übrigen laufen weiter */
async function section(name: string, run: () => Promise<void>) {
  const only = process.argv.indexOf("--nur")
  if (only >= 0 && !name.toLowerCase().includes((process.argv[only + 1] ?? "").toLowerCase()))
    return
  try {
    await run()
  } catch (error) {
    check(`${name}: Abbruch`, false, error instanceof Error ? error.message : String(error))
  }
}

const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol
/**
 * die sichtbare Ablesung des Fortschritts als Ausdruck im Fenster: am Telefon die kompakte unter dem Verlauf, am
 * Desktop die rechts; die jeweils andere steht ausgeblendet im DOM
 */
const READOUT = `$$("[data-card-readout]").find(visible)`
/** Themen der Hilfe über viele Scheiben (Seite eines Zeitraums) */
const PERIOD_TOPICS = HELP_TOPICS.filter((t) => t.theme === "period").map((t) => t.id)
/** Themen der Hilfe der Seite Vergleichen, dazu die Erklärung der Seite selbst */
const COMPARE_TOPICS = [
  ...HELP_TOPICS.filter((t) => t.theme === "compare").map((t) => t.id),
  "vergleichen",
]
/**
 * Fachbegriffe, die auf den ersten beiden Ebenen nicht stehen dürfen: σ, R50, T², „95 %“ als Sicherheit, Median,
 * P10/P90, „mittlere Hälfte“, bedeutsam, Hotelling, echt, unklar, Kalenderwochen. Erst im Blatt „?“ und in den Karten
 * der Reiter.
 */
const JARGON =
  "/σ|R50|T²|mit 95 ?%|95 ?%:|Median|P10|P90|mittlere Hälfte|bedeutsam|Hotelling|\\b[Ee]cht(e[nmrs]?)?\\b|\\b[Uu]nklar\\b|KW \\d|[Rr]angliste/"
/** der erste Fachbegriff im Text der Elemente (ohne Blätter), oder null */
const jargonIn = (selectors: string) =>
  `(() => { const text = $$(${JSON.stringify(selectors)}).map((el) => { const copy = el.cloneNode(true)
    copy.querySelectorAll("dialog").forEach((d) => d.remove()); return txt(copy) }).join(" ")
    return text.match(${JARGON})?.[0] ?? null })()`

/** Anker der Reiter; beim Blättern fällt der Reiter weg, der Abschnitt („#analysis“) bleibt (`siblingRoute`) */
const TAB_ANCHORS = ["#overview", "#result", "#precision", "#position", "#time"]

/**
 * Reiterwechsel an den Anfang des Reiters, nicht ans Ende: am Ende des langen Reiters „Zeit und Verlauf“ zum
 * „Überblick“ wechseln; seine Karten beginnen unter den Leisten (`below`), oder die Seite ist zu Ende
 */
async function tabStart(page: Page, below: number, label: string) {
  const region = `$('section[aria-label="Analyse"] [role="region"]')`
  await page.click(`tab("Zeit und Verlauf")`, { settle: 250 })
  await page.ev(`scrollTo(0, scrollY + ${region}.getBoundingClientRect().bottom - innerHeight)`)
  await page.wait(200)
  const deep = await page.ev<number>(`${region}.getBoundingClientRect().top`)
  // die Reiterleiste scrollt am Telefon in sich: „Überblick“ zurück ins Bild, ohne die Seite zu bewegen
  await page.ev(`$('[role="radiogroup"][aria-label="Thema"]').scrollLeft = 0`)
  await page.click(`tab("Überblick")`, { scroll: false, settle: 300 })
  const start = await page.ev<{ top: number; end: boolean; tab: string }>(`({
    top: ${region}.getBoundingClientRect().top, tab: activeTab(),
    end: scrollY + innerHeight >= document.documentElement.scrollHeight - 2 })`)
  check(
    `${label}: ein anderer Reiter beginnt an seinem Anfang unter den Leisten, nicht am Ende`,
    deep < below - 200 &&
      start.tab === "Überblick" &&
      (near(start.top, below, 3) || (start.top > below && start.top < below + 200 && start.end)),
    { deep: Math.round(deep), ...start, top: Math.round(start.top) }
  )
}

/**
 * Umschalten bleibt an der Stelle: Wertung und Art auf der Seite einer Scheibe mit Anker `#analysis` und die Wertung
 * der Familie unter Scheiben; je danach zurückgestellt
 */
async function togglesStay(page: Page, href: string, label: string) {
  const visible = (prefix: string) =>
    `$$("button").find((b) => (b.getAttribute("aria-label") ?? "").startsWith(${JSON.stringify(prefix)}) && b.getBoundingClientRect().width > 0)`
  const moved: string[] = []
  for (const [where, prefix] of [
    [`${href}#analysis`, "Wertung:"],
    [`${href}#analysis`, "Art:"],
    ["/cards", "Wertung für Ø und Abstand:"],
  ] as const) {
    await page.goto(`${BASE}${where}`)
    await page.ev(`scrollTo(0, 60)`)
    await page.wait(300)
    const before = await page.ev<{ y: number; name: string }>(
      `({ y: scrollY, name: ${visible(prefix)}.getAttribute("aria-label") })`
    )
    await page.click(visible(prefix), { scroll: false, settle: 1500 })
    const after = await page.ev<{ y: number; name: string }>(
      `({ y: scrollY, name: ${visible(prefix)}.getAttribute("aria-label") })`
    )
    if (!near(after.y, before.y, 2) || after.name === before.name)
      moved.push(
        `${prefix} ${before.y} → ${after.y}${after.name === before.name ? ", nicht umgestellt" : ""}`
      )
    await page.click(visible(prefix), { scroll: false, settle: 1500 })
  }
  check(
    `${label}: Wertung und Art umschalten bleibt an der Stelle, auch mit Anker #analysis`,
    moved.length === 0,
    moved.join(" · ")
  )
  // zurück auf die Seite der Scheibe, oben: die folgenden Prüfungen beginnen dort
  await page.goto(`${BASE}${href}`)
}

/**
 * Die Chips in Worten bleiben beim Umstellen an ihrer Stelle, am Telefon und am Desktop: auf Start die Wertung, an der
 * Scheibe Art und Wertung zusammen, erst die Art; am Desktop oben rechts in der Zeile der großen Zahl, am Telefon in
 * eigener Zeile unter der Schusszahl. Nach jedem Tipp stehen beide Chips in
 * derselben Zeile wie vorher, der getippte an demselben Rand, auch wenn „Wettkampf“ breiter ist als „Training“ und
 * „Zehntel“ breiter als „Ganze“; je danach zurückgestellt
 */
async function scoringChipStays(page: Page, href: string) {
  const KIND = "[data-kind-chip]"
  const SCORING = "[data-scoring-chip]"
  const chipOf = (selector: string) => `$$(${JSON.stringify(selector)}).find(visible)`
  // die Lage jedes Chips gegen die große Zahl desselben Kastens: Rechnet Start neu, darf sich darüber etwas ändern
  const places = `(() => {
    const at = (selector) => {
      const el = $$(selector).find(visible); if (!el) return null
      let box = el.parentElement
      while (box && !box.querySelector("[data-result], [data-evening-mean]")) box = box.parentElement
      const number = box?.querySelector("[data-result], [data-evening-mean]")
      if (!number) return null
      const r = el.getBoundingClientRect(), n = number.getBoundingClientRect()
      return { top: Math.round(r.top - n.top), left: Math.round(r.left), right: Math.round(r.right),
        number: Math.round(n.height), text: txt(el), value: el.dataset.kind ?? el.dataset.scoring }
    }
    return { kind: at(${JSON.stringify(KIND)}), scoring: at(${JSON.stringify(SCORING)}) }
  })()`
  type Place = {
    top: number
    left: number
    right: number
    number: number
    text: string
    value: string
  }
  type Places = { kind: Place | null; scoring: Place | null }
  const TEXT = { kind: /^(Training|Wettkampf)$/, scoring: /^(Ganze|Zehntel)$/ } as const
  for (const [width, height] of [
    [390, 844],
    [1440, 1400],
  ] as const) {
    await page.viewport(width, height)
    for (const [where, name, chips] of [
      ["/", "Start", ["scoring"]],
      [href, "Scheibe", ["kind", "scoring"]],
    ] as const) {
      await page.goto(`${BASE}${where}`)
      for (const tapped of chips) {
        const before = await page.ev<Places>(places)
        if (!before[tapped]) {
          check(`${width} px, ${name}: Chip ${tapped}`, false, "kein Chip (nicht belegt)")
          continue
        }
        await page.click(chipOf(tapped === "kind" ? KIND : SCORING), {
          scroll: false,
          settle: 1500,
        })
        const after = await page.ev<Places>(places)
        const was = before[tapped]
        const now = after[tapped]
        // jeder gezeigte Chip in derselben Zeile wie vorher, in Worten
        const stayed = chips.every((c) => {
          const b = before[c]
          const a = after[c]
          return !!b && !!a && near(a.top, b.top, 1) && TEXT[c].test(b.text) && TEXT[c].test(a.text)
        })
        // an der Scheibe am Desktop oben in der Zeile der Zahl (Oberkante an Oberkante), am Telefon unter ihr
        const placed =
          chips.length === 1 ||
          (width >= 1024 ? near(now?.top ?? -99, 0, 2) : (now?.top ?? 0) > (now?.number ?? 0))
        // an der Scheibe beide in einer Zeile, erst die Art
        const together =
          chips.length === 1 ||
          (!!after.kind &&
            !!after.scoring &&
            near(after.kind.top, after.scoring.top, 1) &&
            after.kind.right <= after.scoring.left)
        check(
          `${width} px, ${name}: ${tapped === "kind" ? "die Art" : "die Wertung"} steht in Worten da und bleibt beim Umstellen an ihrer Stelle${chips.length > 1 ? `, beide Chips in einer Zeile ${width >= 1024 ? "oben neben der Zahl" : "unter der Schusszahl"}` : ""}`,
          !!now &&
            now.value !== was.value &&
            stayed &&
            together &&
            placed &&
            (near(now.left, was.left, 1) || near(now.right, was.right, 1)),
          { before, after }
        )
        await page.click(chipOf(tapped === "kind" ? KIND : SCORING), {
          scroll: false,
          settle: 1500,
        })
      }
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Seite einer Scheibe am Desktop (1280 × 900)
// ─────────────────────────────────────────────────────────────────────────────

async function desktopCard(page: Page, href: string) {
  await page.viewport(1280, 900)
  await page.goto(`${BASE}${href}`)
  const path = await page.ev<string>("location.pathname")

  check(
    "Sprungleiste: drei Anker in der Reihenfolge der Seite",
    (await page.ev<string>(
      `$$('nav[aria-label="Abschnitte"] a').map((a) => a.getAttribute("href")).join()`
    )) === "#target,#shots,#analysis"
  )
  await page.click(`$('nav[aria-label="Abschnitte"] a[href="#analysis"]')`, { settle: 400 })
  const jump = await page.ev<{ top: number; active: string; path: string }>(`({
    top: $("#analysis").getBoundingClientRect().top,
    active: $$('nav[aria-label="Abschnitte"] [aria-current]').map(txt).join(),
    path: location.pathname,
  })`)
  check(
    "Desktop: „Analyse“ in der Sprungleiste bringt die Analyse unter die Leiste, aktiv ist genau „Analyse“",
    near(jump.top, 56, 3) && jump.active === "Analyse" && jump.path === path,
    jump
  )
  await page.ev(`scrollBy(0, 600)`)
  await page.wait(150)
  const sticky = await page.ev<{ strip: number; nav: number }>(`({
    strip: $('[role="radiogroup"][aria-label="Thema"]', analysis()).parentElement.getBoundingClientRect().top,
    nav: sectionNav().getBoundingClientRect().top,
  })`)
  check(
    "Desktop: die Reiterleiste klebt unter der Sprungleiste",
    near(sticky.strip, 56, 1) && near(sticky.nav, 0, 1),
    sticky
  )

  await page.ev(`scrollTo(0, $("#target").getBoundingClientRect().top + scrollY - 56)`)
  await page.wait(150)
  const grid = await page.ev<Record<string, ReturnType<typeof Object>>>(`({
    box: rect($("#target-box")), series: rect($("#series")), table: rect($("#shot-table")),
    readout: rect($("#readout")), scroller: (() => { const s = $("#shot-table > div"); return s.scrollHeight > s.clientHeight })(),
  })`)
  const { box, series, table, readout } = grid as Record<
    string,
    { top: number; bottom: number; left: number; right: number; width: number }
  >
  check(
    "Desktop: Scheibe und Serien passen zusammen ins Fenster, die Schüsse enden mit den Serien",
    series.top > box.bottom &&
      series.bottom <= 900 - 15 &&
      box.width >= 500 &&
      near(table.bottom, series.bottom, 1) &&
      grid.scroller === true,
    `Scheibe ${Math.round(box.width)} px, Serien bis ${Math.round(series.bottom)}, Schüsse bis ${Math.round(table.bottom)}`
  )
  check(
    "Desktop: Schuss und Schüsse rechts neben der Scheibe, die Serien unter ihr",
    readout.left > box.right && table.left > box.right && series.right < readout.left
  )
  // eine gemessene Scheibe hat Lagen: unter jeder Serie die Streuung, in einer Zeile der Kacheln auf einer Linie
  const spread = await page.ev<{ tiles: number; texts: string[]; tops: number[] }>(`(() => {
    const tiles = $$("#series [data-series]")
    const lines = tiles.map((tile) => tile.querySelector("[data-spread]"))
    return {
      tiles: tiles.length,
      texts: lines.map((line) => (line ? txt(line) : "")),
      tops: tiles.map((tile, i) => lines[i] ? Math.round(lines[i].getBoundingClientRect().top - tile.getBoundingClientRect().top) : -1),
    }
  })()`)
  check(
    "Seite einer Scheibe: unter jeder Serie „Streuung … mm“ oder „–“ mit Grund, auf derselben Höhe in der Kachel",
    spread.tiles > 0 &&
      spread.texts.every((t) => /^Streuung (\d+,\d\d mm|–)/.test(t)) &&
      spread.tops.every((top) => top === spread.tops[0]),
    spread
  )
  await page.ev(`$("#analysis").scrollIntoView({ behavior: "instant" })`)
  await page.wait(100)
  const gone = await page.ev<number>(`$('[data-section="target"]').getBoundingClientRect().bottom`)
  check("Desktop: unter dem Raster scrollt die Scheibe mit weg", gone < 56, Math.round(gone))
  await page.ev(`scrollTo(0, 3000)`)
  await page.wait(100)
  await page.click(`$('nav[aria-label="Abschnitte"] a[href="#target"]')`, { settle: 300 })
  const back = await page.ev<number>(`$("#target").getBoundingClientRect().top`)
  check(
    "Desktop: „Scheibe“ in der Sprungleiste führt nach oben, auch wenn die Scheibe klebt",
    near(back, 56, 3),
    Math.round(back)
  )

  // „Alle Beobachtungen“: der Überblick, die Karte unter den Leisten, der Fokus auf dem Reiter
  await page.ev(`scrollTo(0, 0)`)
  await page.click(`tab("Lage")`)
  await page.ev(`scrollTo(0, 0)`)
  await page.wait(100)
  await page.click(`$("[data-more-observations]")`, { settle: 500 })
  const more = await page.ev<{
    tab: string
    top: number
    bottom: boolean
    focus: string
    checked: string | null
  }>(`({
    tab: activeTab(),
    top: card("beobachtungen")?.getBoundingClientRect().top ?? -1,
    bottom: scrollY + innerHeight >= document.documentElement.scrollHeight - 2,
    focus: txt(document.activeElement), checked: document.activeElement?.getAttribute("aria-checked"),
  })`)
  check(
    "„Alle Beobachtungen“ öffnet den Überblick, die Karte „Beobachtungen“ unter den Leisten, Fokus am Reiter",
    more.tab === "Überblick" &&
      (near(more.top, 112, 3) || (more.top > 112 && more.bottom)) &&
      more.focus === "Überblick" &&
      more.checked === "true",
    more
  )
  await tabStart(page, 112, "Desktop")
  await togglesStay(page, href, "Desktop")

  const cardJargon = await page.ev<string | null>(
    jargonIn(
      '[data-card-header], section[aria-label="Analyse"] [data-tile], section[aria-label="Analyse"] [data-observation]'
    )
  )
  check("Kopf und Überblick der Scheibe: keine Fachbegriffe", cardJargon === null, cardJargon ?? "")

  // Blatt der Hilfe: Karte rechts, Fokus zurück, Escape, Tipp hinein und daneben
  await page.ev(`scrollTo(0, 0)`)
  await page.click(`button("Erklärung: Trefferbild")`, { settle: 300 })
  const opened = await page.ev<{
    open: boolean
    title: string
    right: number
    width: number
    client: number
  }>(`(() => {
    const s = sheet(); const r = s?.getBoundingClientRect()
    return { open: !!s, title: txt(s && $("h2", s)), right: r?.right ?? 0, width: r?.width ?? 0, client: document.documentElement.clientWidth }
  })()`)
  check(
    "„?“ an der Scheibe öffnet die Erklärung „Trefferbild“ als Karte am rechten Rand",
    opened.open &&
      opened.title.startsWith("Trefferbild") &&
      near(opened.right, opened.client - 16, 2) &&
      near(opened.width, 416, 2),
    opened
  )
  await page.click(`button("Schließen", sheet())`, { settle: 300 })
  check(
    "Schließen: Blatt zu, Fokus zurück auf dem „?“",
    await page.ev<boolean>(
      `!sheet() && document.activeElement?.getAttribute("aria-label") === "Erklärung: Trefferbild"`
    )
  )
  await page.click(`button("Erklärung: Trefferbild")`, { settle: 300 })
  await page.key("Escape")
  await page.wait(200)
  check("Escape schließt das Blatt", await page.ev<boolean>(`!sheet()`))
  await page.click(`button("Erklärung: Trefferbild")`, { settle: 300 })
  await page.click(`$("h2", sheet())`, { settle: 200 })
  check("ein Tipp in das Blatt hinein lässt es offen", await page.ev<boolean>(`!!sheet()`))
  await page.clickAt(200, 450)
  await page.wait(300)
  check("ein Tipp neben das Blatt schließt es", await page.ev<boolean>(`!sheet()`))

  // Lineal: Tippen, Ziehen, zweites Tippen, Tastatur, Überfahren, „Auf der Scheibe“
  await page.click(`tab("Zeit und Verlauf")`, { settle: 300 })
  const course = `$('svg[aria-label="Wert je Schuss mit gleitendem Schnitt"]', card("verlauf-und-trend"))`
  const line = () => page.ev<string>(`txt($("[data-readout]", card("verlauf-und-trend")))`)
  await page.ev(`${course}.scrollIntoView({ block: "center", behavior: "instant" })`)
  await page.wait(100)
  const pointAt = (n: number) =>
    page.ev<{ x: number; y: number }>(`(() => {
      const svg = ${course}; const r = svg.getBoundingClientRect()
      const cx = Number($('[data-course-point="${n}"]', svg).getAttribute("cx"))
      return { x: r.left + (cx / svg.viewBox.baseVal.width) * r.width, y: r.top + r.height / 2 }
    })()`)
  const last = await page.ev<number>(`$$("[data-course-point]", ${course}).length`)
  check("Lineal: ohne Wahl der Hinweis", (await line()).includes("Tippe oder ziehe"), await line())
  const p23 = await pointAt(23)
  await page.clickAt(p23.x, p23.y)
  await page.wait(100)
  check(
    "Lineal: Antippen von Punkt 23 nennt ihn und zeigt die Linie",
    (await line()).includes("Schuss 23 · ") &&
      (await page.ev<boolean>(`!!$("[data-ruler]", ${course})`)),
    (await line()).slice(0, 40)
  )
  check(
    "Lineal: das Diagramm hat den Fokus und ist nicht markierbar",
    await page.ev<boolean>(`document.activeElement === ${course} && getComputedStyle(${course}).userSelect === "none" &&
      getComputedStyle(${course}).touchAction === "pan-y"`)
  )
  await page.drag([await pointAt(10), await pointAt(20), await pointAt(30)])
  await page.wait(100)
  check(
    "Lineal: Ziehen von 10 bis 30 wandert mit",
    (await line()).includes("Schuss 30 · "),
    (await line()).slice(0, 30)
  )
  const p30 = await pointAt(30)
  await page.clickAt(p30.x, p30.y)
  await page.wait(100)
  check(
    "Lineal: zweites Tippen auf denselben Punkt hebt die Wahl auf",
    (await line()).includes("Tippe oder ziehe") &&
      !(await page.ev<boolean>(`!!$("[data-ruler]", ${course})`))
  )
  const p14 = await pointAt(14)
  await page.clickAt(p14.x, p14.y)
  await page.wait(100)
  const keys: string[] = []
  const lastKey = () => page.ev<{ key: string; taken: boolean }>(`window.__keys.at(-1)`)
  await page.key("ArrowRight")
  keys.push(await line())
  await page.key("End")
  keys.push(await line())
  await page.key("ArrowLeft", ["alt"])
  const alt = await lastKey()
  keys.push(await line())
  const y0 = await page.ev<number>("scrollY")
  await page.key("ArrowDown")
  const down = await lastKey()
  await page.ev(`scrollTo(0, ${y0})`)
  await page.key("Escape")
  keys.push(await line())
  await page.key("Escape")
  const escape = await lastKey()
  check(
    "Lineal: Tastatur wandert, Escape hebt auf; Alt+Pfeil, Pfeil runter und Escape ohne Wahl bleiben dem Browser",
    keys[0].includes("Schuss 15 · ") &&
      keys[1].includes(`Schuss ${last} · `) &&
      !alt.taken &&
      keys[2].includes(`Schuss ${last} · `) &&
      !down.taken &&
      keys[3].includes("Tippe oder ziehe") &&
      !escape.taken,
    keys.map((k) => k.slice(0, 10)).join(" | ")
  )
  const p20 = await pointAt(20)
  await page.hover(p20.x, p20.y)
  await page.wait(80)
  check("Lineal: Überfahren ohne Druck wählt nichts", (await line()).includes("Tippe oder ziehe"))
  await page.clickAt(p14.x, p14.y)
  await page.wait(100)
  await page.click(`button("Auf der Scheibe", card("verlauf-und-trend"))`, { settle: 600 })
  check(
    "Lineal: „Auf der Scheibe“ wählt Schuss 14 dort",
    (await page.ev<string>(`txt($("#readout"))`)).includes("Schuss 14 · angetippt"),
    (await page.ev<string>(`txt($("#readout"))`)).slice(0, 40)
  )
  check(
    "Desktop 1280: kein seitliches Scrollen",
    await page.ev<boolean>(`document.documentElement.scrollWidth <= 1280`)
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Anker beim Laden, Platz für die Scheibe
// ─────────────────────────────────────────────────────────────────────────────

async function anchorsAndFit(page: Page, href: string) {
  await page.viewport(800, 900)
  await page.goto(`${BASE}${href}#position`)
  await page.wait(300)
  const anchored = await page.ev<{ tab: string; top: number }>(
    `({ tab: activeTab(), top: $("#analysis").getBoundingClientRect().top })`
  )
  check(
    "Anker #position öffnet den Reiter Lage und zeigt die Analyse",
    anchored.tab === "Lage" && anchored.top < 300,
    anchored
  )
  await page.click(`tab("Zeit und Verlauf")`, { settle: 300 })
  const hash = await page.ev<string>("location.hash")
  check("Ein Reiterwechsel schreibt den Anker", hash === "#time", hash)

  await page.viewport(375, 812)
  await page.goto(`${BASE}${href}#shots`)
  await page.wait(300)
  const shotsTop = await page.ev<number>(`$("#shots").getBoundingClientRect().top`)
  check(
    "Anker #shots beim Laden: die Schüsse unter der Leiste",
    near(shotsTop, 56, 3),
    Math.round(shotsTop)
  )

  // zwei Reihen Serien mit Ergebnis und Streuung passen ab 640 px Höhe unter eine Scheibe ab `MIN_TARGET_PX`, bei 600
  // nicht mehr: dann bleibt die Scheibe so groß, wie sie allein passt
  for (const [width, height, withSeries] of [
    [812, 375, false],
    [1024, 600, false],
    [1024, 640, true],
    [1024, 768, true],
  ] as const) {
    await page.viewport(width, height)
    await page.goto(`${BASE}${href}`)
    await page.ev(`scrollTo(0, $("#target").getBoundingClientRect().top + scrollY - 56)`)
    await page.wait(150)
    const fit = await page.ev<{ sw: number; top: number; bottom: number; series: number }>(`({
      sw: document.documentElement.scrollWidth, top: $("#target-box").getBoundingClientRect().top,
      bottom: $("#target-box").getBoundingClientRect().bottom, series: $("#series").getBoundingClientRect().bottom })`)
    check(
      `${width} × ${height}: kein seitliches Scrollen, die Scheibe passt unter die Leiste${withSeries ? ", die Serien darunter auch" : ""}`,
      fit.sw <= width &&
        near(fit.top - 15, 56, 1) &&
        fit.bottom <= height &&
        fit.series <= height === withSeries,
      fit
    )
  }
  await page.viewport(768, 700)
  await page.goto(`${BASE}${href}`)
  await page.ev(`scrollTo(0, $("#target").getBoundingClientRect().top + scrollY - 56)`)
  await page.wait(150)
  const tablet = await page.ev<{ box: number; series: number }>(`({
    box: $("#target-box").getBoundingClientRect().bottom, series: $("#series").getBoundingClientRect().bottom })`)
  check(
    "768 × 700: Scheibe und Serien enden über der unteren Leiste",
    tablet.box <= 700 - 72 && tablet.series <= 700 - 72,
    tablet
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Telefon
// ─────────────────────────────────────────────────────────────────────────────

async function phoneCard(page: Page, href: string) {
  await page.viewport(375, 812)
  await page.goto(`${BASE}${href}`)
  const first = await page.ev<{ head: number; target: number; gap: number }>(`(() => {
    const head = $("[data-card-header]").getBoundingClientRect().top
    const target = $("#target-box").getBoundingClientRect().bottom
    const gap = $("#series").getBoundingClientRect().top - $('[data-section="target"] > *').getBoundingClientRect().bottom
    return { head, target, gap }
  })()`)
  check(
    "Telefon 375 px: Kopf mit Ergebnis und Scheibe über der unteren Leiste, die Serien direkt danach",
    first.target - first.head <= 812 - 72 && first.gap >= 0 && first.gap <= 30,
    first
  )
  // Kasten „Diese Scheibe“: die Aktion steht neben ihrem Text, nicht darunter (der Knopf im Kopf der Zeile, nicht im Blatt)
  const actionRows = await page.ev<string[]>(`$$("[data-card-actions] h3").map((h) => {
    const row = h.closest("[data-card-printout], [data-card-fetch], [data-card-discipline], [data-share-card], [data-delete-card]")
    const b = row && row.firstElementChild.querySelector("button, a")
    if (!b) return txt(h) + ": ohne Knopf"
    const beside = Math.abs(b.getBoundingClientRect().top - h.getBoundingClientRect().top) < 30
    return txt(h) + (beside ? ": daneben" : ": darunter")
  })`)
  check(
    "Telefon 375 px: im Kasten „Diese Scheibe“ steht jede Aktion neben ihrem Text",
    ["Disziplin", "Teilen", "Löschen"].every((t) =>
      actionRows.some((r) => r.startsWith(`${t}:`))
    ) && actionRows.every((r) => !r.endsWith(": darunter")),
    actionRows.join(" · ")
  )
  const tabs = await page.ev<string[]>(
    `$$('[role="radiogroup"][aria-label="Thema"] [role="radio"]').map(txt)`
  )
  const wide: string[] = []
  for (const label of tabs) {
    await page.click(`tab(${JSON.stringify(label)})`, { settle: 250 })
    const sw = await page.ev<{ sw: number; tabIn: boolean; widest: string[] }>(`(() => {
      const strip = $('[role="radiogroup"][aria-label="Thema"]').getBoundingClientRect()
      const t = tab(${JSON.stringify(label)}).getBoundingClientRect()
      return { sw: document.documentElement.scrollWidth, tabIn: t.left >= strip.left - 1 && t.right <= strip.right + 1, widest: widest(375) }
    })()`)
    if (sw.sw > 375 || !sw.tabIn)
      wide.push(`${label}: ${sw.sw} ${sw.tabIn ? "" : "Reiter außerhalb"} ${sw.widest.join(" | ")}`)
  }
  check(
    "Telefon 375 px: kein seitliches Scrollen in keinem Reiter, der gewählte Reiter im Bild",
    wide.length === 0,
    wide.join(" · ")
  )
  await tabStart(page, 56, "Telefon 375 px")
  await togglesStay(page, href, "Telefon 375 px")

  // Rücksprung: der Knopf der Ellipse aus „Lage“ holt die Scheibe, die Pille bringt zurück
  await page.click(`tab("Lage")`, { settle: 250 })
  await page.ev(
    `($("#analysis").scrollIntoView({ block: "start", behavior: "instant" }), scrollBy(0, 200))`
  )
  await page.wait(250)
  const origin = await page.ev<number>("scrollY")
  const ellipse = `$$("button", card("lage-echt")).find((b) => txt(b).includes("Vertrauensellipse"))`
  await page.click(ellipse, { scroll: false, settle: 1200 })
  const jumped = await page.ev<{ top: number; pill: string; pillBottom: number }>(`({
    top: $('[data-section="target"]').getBoundingClientRect().top, pill: txt(pill()),
    pillBottom: pill()?.parentElement.getBoundingClientRect().bottom ?? 9999 })`)
  check(
    "Telefon: die Ellipse aus „Lage“ bringt die Scheibe ins Bild und die Pille „Zurück zu „Lage““ über der unteren Leiste",
    near(jumped.top, 56, 3) && jumped.pill === "Zurück zu „Lage“" && jumped.pillBottom <= 812 - 72,
    jumped
  )
  await page.click(`pill()`, { scroll: false, settle: 1200 })
  const returned = await page.ev<{ y: number; pill: boolean; focus: boolean; live: boolean }>(`({
    y: scrollY, pill: !!pill(), focus: document.activeElement === ${ellipse},
    live: !!$('[role="status"][aria-live="polite"].sr-only') })`)
  check(
    "Telefon: die Pille bringt zurück und verschwindet, der Fokus liegt wieder auf dem Knopf, der Sprung war angesagt",
    near(returned.y, origin, 60) && !returned.pill && returned.focus && returned.live,
    { ...returned, origin }
  )

  // „Auf der Scheibe“ im Lineal: Sprung zur Scheibe, die Pille nennt den Reiter
  await page.click(`tab("Zeit und Verlauf")`, { settle: 300 })
  const course = `$('svg[aria-label="Wert je Schuss mit gleitendem Schnitt"]', card("verlauf-und-trend"))`
  await page.ev(`${course}.scrollIntoView({ block: "center", behavior: "instant" })`)
  await page.wait(150)
  const p = await page.ev<{ x: number; y: number }>(`(() => {
    const svg = ${course}; const r = svg.getBoundingClientRect()
    const cx = Number($('[data-course-point="14"]', svg).getAttribute("cx"))
    return { x: r.left + (cx / svg.viewBox.baseVal.width) * r.width, y: r.top + r.height / 2 }
  })()`)
  await page.clickAt(p.x, p.y)
  await page.wait(150)
  await page.click(`button("Auf der Scheibe", card("verlauf-und-trend"))`, { settle: 1000 })
  const ruled = await page.ev<{ pill: string; top: number }>(
    `({ pill: txt(pill()), top: $('[data-section="target"]').getBoundingClientRect().top })`
  )
  check(
    "Telefon: „Auf der Scheibe“ springt zur Scheibe, die Pille führt zurück zu „Zeit und Verlauf“",
    ruled.pill.includes("Zeit und Verlauf") && ruled.top < 400,
    ruled
  )
  await page.click(`pill()`, { scroll: false, settle: 1000 })

  // „Alle Beobachtungen“ auf dem Telefon und das Blatt von unten
  await page.viewport(390, 844)
  await page.goto(`${BASE}${href}`)
  await page.click(`$("[data-more-observations]")`, { settle: 500 })
  const more = await page.ev<{ top: number; bottom: boolean }>(`({
    top: card("beobachtungen")?.getBoundingClientRect().top ?? -1,
    bottom: scrollY + innerHeight >= document.documentElement.scrollHeight - 2 })`)
  check(
    "Telefon 390 px: „Alle Beobachtungen“ bringt die Karte „Beobachtungen“ sichtbar unter die Reiterleiste",
    near(more.top, 56, 3) || (more.top > 56 && more.bottom),
    more
  )
  await page.click(`$$('button[aria-label^="Erklärung"]', analysis()).find(visible)`, {
    settle: 400,
  })
  const sheet = await page.ev<{
    bottom: number
    width: number
    ch: number
    cw: number
  } | null>(`(() => {
    const s = sheet(); if (!s) return null; const r = s.getBoundingClientRect()
    return { bottom: r.bottom, width: r.width, ch: document.documentElement.clientHeight, cw: document.documentElement.clientWidth }
  })()`)
  check(
    "Telefon: das Blatt der Hilfe kommt von unten über die volle Breite",
    !!sheet && near(sheet.bottom, sheet.ch, 1) && near(sheet.width, sheet.cw, 1),
    sheet ?? "kein Blatt"
  )
}

const record = (checks: Check[]) => {
  for (const c of checks) check(c.name, c.ok, c.detail)
}

async function phoneNoSideScroll(page: Page) {
  record(
    await noSideScroll(page, {
      minFieldPx: 16,
      base: BASE,
      paths: [
        "/",
        "/cards",
        "/progress",
        "/compare",
        "/compare?type=cards",
        "/compare?type=kind",
        "/scan",
        "/profile",
      ],
      widths: [390, 375],
    })
  )
}

/** Zustand der Reiterleiste: eine Zeile, die gezeigte Seite markiert und im Bild, die Seite scrollt nicht seitlich */
const tabBarState = () => `(() => {
  const bar = $("[data-tab-bar]")
  const links = bar ? $$("a", bar) : []
  const active = bar ? $("[aria-current]", bar) : null
  const a = active?.getBoundingClientRect(), c = bar?.getBoundingClientRect()
  return { rows: new Set(links.map((l) => Math.round(l.getBoundingClientRect().top))).size,
    current: active ? txt(active) : null,
    inView: !!a && !!c && a.left >= c.left - 1 && a.right <= c.right + 1,
    vv: innerWidth === Math.round(visualViewport.width),
    sw: document.documentElement.scrollWidth <= innerWidth,
    url: location.pathname }
})()`

interface TabBarState {
  rows: number
  current: string | null
  inView: boolean
  vv: boolean
  sw: boolean
  url: string
}

const tabBarOk = (s: TabBarState, current: string) =>
  s.rows === 1 && s.current === current && s.inView && s.vv && s.sw

/**
 * Reiter am Telefon: Fortschritt und Vergleichen bei 360 und 390 px in einer Zeile, der gezeigte Reiter markiert und
 * im Bild, kein seitliches Scrollen der Seite. Ein Tipp auf „Vergleichen“ führt auf die Seite, dort ist der Reiter
 * markiert. Die Leiste passt hier ganz ins Bild; dass ein gewählter Reiter aus einer zu breiten Leiste ins Bild rückt,
 * prüfen die Reiter eines Wettbewerbs in Ringwerk.
 */
async function tabBars(page: Page) {
  for (const width of [360, 390]) {
    await page.viewport(width, 844)
    for (const [path, current] of [
      ["/progress", "Zeitraum"],
      ["/compare", "Vergleichen"],
    ] as const) {
      await page.goto(`${BASE}${path}`)
      const s = await page.ev<TabBarState>(tabBarState())
      check(
        `${width} px: ${path} Reiter in einer Zeile, „${current}“ markiert und im Bild, die Seite scrollt nicht seitlich`,
        tabBarOk(s, current),
        s
      )
    }
  }
  await page.viewport(360, 844)
  await page.goto(`${BASE}/progress`)
  await page.click(`$$("[data-tab-bar] a").find((a) => txt(a) === "Vergleichen")`, { settle: 300 })
  await page.waitFor(`location.pathname === "/compare"`, 15_000)
  await page.waitFor(`txt($("[data-tab-bar] [aria-current]")) === "Vergleichen"`, 5_000)
  const after = await page.ev<TabBarState>(tabBarState())
  check(
    "360 px: ein Tipp auf „Vergleichen“ führt auf die Seite, der Reiter ist markiert und im Bild",
    after.url === "/compare" && tabBarOk(after, "Vergleichen"),
    after
  )
}

/**
 * Die Prüfungen aus `@vereinsheim/pruefen/common`, die jede App mit Design 2 laufen lässt: Darstellung ohne Aufblitzen,
 * die untere Leiste verdeckt nichts, Fokus im Dialog „Scheibe löschen“, die Liste der Scheiben als Zeilen.
 */
async function commonChecks(page: Page, href: string) {
  await page.viewport(1280, 900)
  record(await themeNoFlash(page, { url: `${BASE}/`, storageKey: "spiegel-theme" }))
  await page.viewport(390, 844)
  for (const path of ["/", "/cards", href]) {
    await page.goto(`${BASE}${path}`)
    record([await barDoesNotCover(page, `Telefon ${path}`)])
  }
  await page.viewport(1280, 900)
  await page.goto(`${BASE}${href}`)
  record(await dialogFocus(page, `button("Scheibe löschen")`, "Dialog „Scheibe löschen“"))
  await page.goto(`${BASE}/cards`)
  const rows = await pageText(page, "main ul, main table")
  check("Liste der Scheiben als Zeilen lesbar", rows.length >= 3, rows.slice(0, 3).join(" · "))
}

/**
 * Blatt „Filter“ unter Scheiben: Das Blatt scrollt nicht seitlich, jeder Knopf von Art, Liste und Merkmal liegt in
 * ihm, am Telefon und am Desktop. Die Dev-Daten haben meist keine Listen, das steht dann als „nicht belegt“ in der
 * Zeile.
 */
async function listFilterSheet(page: Page) {
  const outside: string[] = []
  const shown: string[] = []
  for (const [width, height] of [
    [375, 812],
    [1280, 900],
  ] as const) {
    await page.viewport(width, height)
    await page.goto(`${BASE}/cards`)
    await page.click(`$("[data-list-chip]")`, { settle: 400 })
    const sheet = await page.ev<{
      scroll: number
      client: number
      out: string[]
      groups: string[]
    }>(`(() => {
      const dialog = $("[data-list-filter]").closest("dialog")
      const box = dialog.getBoundingClientRect()
      const groups = $$('[role="radiogroup"]', dialog)
      const out = groups.flatMap((g) => $$("button", g).filter((b) => {
        const r = b.getBoundingClientRect()
        return r.left < box.left - 0.5 || r.right > box.right + 0.5
      }).map((b) => g.getAttribute("aria-label") + " " + txt(b)))
      return { scroll: dialog.scrollWidth, client: dialog.clientWidth, out,
        groups: groups.map((g) => g.getAttribute("aria-label") + " " + $$("button", g).length) }
    })()`)
    if (sheet.scroll > sheet.client + 1)
      outside.push(`${width} px: Blatt ${sheet.scroll} > ${sheet.client}`)
    outside.push(...sheet.out.map((o) => `${width} px: ${o}`))
    shown.push(`${width} px: ${sheet.groups.join(", ")}`)
    await page.key("Escape")
  }
  check(
    `Blatt „Filter“ unter Scheiben: kein seitliches Scrollen, jeder Knopf im Blatt${[
      "Liste",
      "Merkmal",
    ]
      .filter((group) => !shown.some((s) => s.includes(group)))
      .map((group) => ` (${group} nicht belegt: keine in den Daten)`)
      .join("")}`,
    outside.length === 0,
    outside.length ? outside.join(" · ") : shown.join(" · ")
  )
}

/**
 * „Offen“ und die Leiste: Das Demo-Konto hat nichts Wartendes, also sagt „Offen“ das; „Scheibe holen“ steht in der Mitte
 * der unteren Leiste (nur das Symbol, der Name für Screenreader) und in der Seitenleiste als Pille.
 */
async function openAndBar(page: Page) {
  await page.viewport(1280, 900)
  await page.goto(`${BASE}/open`)
  const open = await page.ev<{ empty: boolean; cards: number }>(
    `({ empty: !!$("[data-open-empty]"), cards: document.querySelectorAll("[data-pending-card]").length })`
  )
  check(
    "Offen: ohne Wartendes „Nichts zu prüfen.“",
    open.empty && open.cards === 0,
    JSON.stringify(open)
  )
  const pill = await page.ev<string>(`txt($('[data-app-sidebar] a[href="/scan"]'))`)
  check("Desktop: in der Seitenleiste die Pille „Scheibe holen“", pill === "Scheibe holen", pill)
  await page.viewport(375, 812)
  await page.goto(`${BASE}/`)
  const bar = await page.ev<{ areas: string[]; label: string | null }>(
    `({ areas: [...document.querySelectorAll("[data-app-bar] [data-area]")].map((a) => a.dataset.area),
        label: $('[data-app-bar] a[href="/scan"]')?.getAttribute("aria-label") ?? null })`
  )
  check(
    "Telefon: untere Leiste mit Holen in der Mitte",
    bar.areas.join(",") === "start,cards,scan,progress,profile" && bar.label === "Scheibe holen",
    JSON.stringify(bar)
  )
}

/** das Demo-Konto ist kein Admin: `/admin` führt zum Start, nicht zur Anmeldung */
async function adminWithoutRole(page: Page) {
  await page.viewport(1280, 900)
  await page.goto(`${BASE}/admin`)
  const path = await page.ev<string>("location.pathname")
  check("Admin ohne Rolle: Start statt Anmeldung", path === "/", path)
}

// ─────────────────────────────────────────────────────────────────────────────
// Löschen, Rückgängig und Papierkorb: ohne endgültiges Löschen, die Demo-Daten bleiben vollständig
// ─────────────────────────────────────────────────────────────────────────────

async function trash(page: Page) {
  await page.viewport(1280, 900)
  await page.goto(`${BASE}/cards`)
  const href = await page.ev<string | null>(
    `$('a[href^="/cards/c"]')?.getAttribute("href") ?? null`
  )
  if (!href) throw new Error("keine Scheibe in der Liste des Demo-Kontos")
  const id = href.split("?")[0].split("/")[2]
  const listed = `!!$('a[href^="/cards/${id}"]')`
  const deleteFromPage = async () => {
    await page.goto(`${BASE}${href}`)
    await page.click(`button("Scheibe löschen")`)
    await page.waitFor(`!!$('[role="alertdialog"]')`)
    const dialog = await page.ev<string>(`txt($('[role="alertdialog"]'))`)
    await page.click(`button("Löschen", $('[role="alertdialog"]'))`)
    await page.waitFor(
      `!!$("[data-undo-bar]") && location.pathname !== ${JSON.stringify(`/cards/${id}`)}`
    )
    return dialog
  }

  const dialog = await deleteFromPage()
  check(
    "Löschen: Dialog nennt Papierkorb, 30 Tage und das Ende",
    dialog.includes("30 Tage im Papierkorb") && dialog.includes("löscht Spiegel sie endgültig"),
    dialog.slice(0, 160)
  )
  // ein später Redirect der mitgerenderten Seite (in den Papierkorb) gewönne sonst unbemerkt
  await page.wait(1_500)
  const after = await page.ev<{ path: string; bar: string; listed: boolean }>(
    `({ path: location.pathname, bar: txt($("[data-undo-bar]")), listed: ${listed} })`
  )
  check(
    "Löschen: zurück in der Liste, „Scheibe gelöscht · Rückgängig“, die Scheibe fehlt",
    after.path === "/cards" && after.bar.includes("Scheibe gelöscht") && !after.listed,
    JSON.stringify(after)
  )
  await page.click(`button("Rückgängig", $("[data-undo-bar]"))`)
  check(
    "Rückgängig: der Hinweis geht, die Scheibe steht wieder in der Liste",
    await page.waitFor(`!$("[data-undo-bar]") && ${listed}`),
    ""
  )

  await deleteFromPage()
  await page.goto(`${BASE}${href}`, '$("[data-app-frame]")')
  check(
    "Alte Adresse einer gelöschten Scheibe führt in den Papierkorb",
    await page.waitFor(`location.pathname === "/profile/trash"`),
    await page.ev<string>(`location.pathname`)
  )
  await page.goto(`${BASE}/profile/trash`)
  const row = await page.ev<string>(`txt($("[data-trash-card]"))`)
  check("Papierkorb: die Scheibe mit „noch 30 Tage“", row.includes("noch 30 Tage"), row)
  const rows = await page.ev<number>(`$$("[data-trash-card]").length`)
  await page.click(`button("Wiederherstellen", $("[data-trash-card]"))`)
  await page.waitFor(`$$("[data-trash-card]").length < ${rows}`)
  await page.goto(`${BASE}/cards`)
  check(
    "Wiederherstellen: die Scheibe steht wieder in der Liste",
    await page.ev<boolean>(listed),
    id
  )
}

/**
 * Disziplin einer Scheibe: Die Zeile nennt sie; gibt es eine andere mit derselben Scheibe, öffnet „Disziplin ändern“
 * das Blatt, Esc schließt es ohne Änderung, eine Wahl fragt mit Folgen, „Ändern“ stellt um und „Zurückstellen“ zurück.
 */
async function cardDiscipline(page: Page, href: string) {
  await page.viewport(1280, 900)
  await page.goto(`${BASE}${href}`)
  const name = () => page.ev<string>(`txt($("[data-discipline-name]"))`)
  const before = await name()
  check("Disziplin: die Zeile nennt sie", before.length > 0, before)
  if (!(await page.ev<boolean>(`!!button("Disziplin ändern")`))) {
    check("Disziplin ändern (nicht belegt: keine andere Disziplin mit derselben Scheibe)", true)
    return
  }
  await page.click(`button("Disziplin ändern")`, { settle: 300 })
  const options = await page.ev<string[]>(`$$("[data-discipline-option]").map((b) => txt(b))`)
  await page.key("Escape")
  check(
    "Disziplin ändern: das Blatt zeigt die Wahl, Esc schließt ohne Änderung",
    options.length > 1 &&
      (await page.waitFor(`!$("[data-discipline-options]")?.closest("dialog")?.open`)) &&
      (await name()) === before,
    options.join(" · ")
  )
  await page.click(`button("Disziplin ändern")`, { settle: 300 })
  await page.click(
    `$$("[data-discipline-option]").find((b) => b.getAttribute("aria-current") !== "true")`,
    {
      settle: 300,
    }
  )
  await page.waitFor(`!!$('[role="alertdialog"]')`)
  const dialog = await page.ev<string>(`txt($('[role="alertdialog"]'))`)
  await page.click(`button("Ändern", $('[role="alertdialog"]'))`)
  const changed = await page.waitFor(
    `!$('[role="alertdialog"]') && !!$("[data-stand-discipline]") && txt($("[data-discipline-name]")) !== ${JSON.stringify(before)}`
  )
  check(
    "Disziplin ändern: Rückfrage mit Folgen, danach die neue und „Am Stand gewählt“",
    dialog.includes("Die Werte der Schüsse bleiben") && changed,
    `${dialog.slice(0, 120)} → ${await name()}`
  )
  await page.click(`button("Disziplin ändern")`, { settle: 300 })
  await page.click(
    `$$("[data-discipline-option]").find((b) => txt(b).includes("am Stand gewählt"))`,
    {
      settle: 300,
    }
  )
  await page.waitFor(`!!$('[role="alertdialog"]')`)
  await page.click(`button("Zurückstellen", $('[role="alertdialog"]'))`)
  check(
    "Disziplin zurückstellen: wieder die vom Stand, ohne Zeile zum Stand",
    await page.waitFor(
      `!$('[role="alertdialog"]') && !$("[data-stand-discipline]") && txt($("[data-discipline-name]")) === ${JSON.stringify(before)}`
    ),
    await name()
  )
}

/**
 * Zählt nicht: auf der Seite einer Scheibe „Nicht mitzählen“ mit Rückfrage, dann nennt die Metazeile es, die Liste zeigt
 * die Zeile leise mit „zählt nicht“ und Grund am Abstand, der Fortschritt hat eine Scheibe weniger. Am Ende immer
 * „Wieder mitzählen“, damit die Daten bleiben, wie sie waren.
 */
async function cardCounts(page: Page, href: string) {
  await page.viewport(1280, 900)
  const id = href.split("?")[0].split("/").pop() ?? ""
  await page.goto(`${BASE}${href}`)
  // die Familie der Scheibe aus einem ihrer Links in den Fortschritt (σ, Vergleichen)
  const family = await page.ev<string | null>(`(() => {
    const a = $$("a[href]").find((l) => /[?&]family=/.test(l.getAttribute("href")))
    return a ? new URL(a.href).searchParams.get("family") : null
  })()`)
  const query = family ? `family=${encodeURIComponent(family)}` : ""
  const meta = () => page.ev<string>(`txt($("[data-card-header] p"))`)
  const progressCount = async () => {
    await page.goto(`${BASE}/progress?range=all${query ? `&${query}` : ""}`)
    return Number((await page.ev<string>(`txt($("[data-period-count]"))`)).match(/\d+/)?.[0] ?? NaN)
  }
  const before = await progressCount()
  const dialog = `$('[role="alertdialog"]')`
  const setCounts = async (from: string, to: string) => {
    await page.goto(`${BASE}${href}`)
    if (!(await page.ev<boolean>(`!!button(${JSON.stringify(from)})`))) return ""
    await page.click(`button(${JSON.stringify(from)})`)
    await page.waitFor(`!!${dialog}`)
    const text = await page.ev<string>(`txt(${dialog})`)
    await page.click(`button(${JSON.stringify(from)}, ${dialog})`)
    await page.waitFor(`!${dialog} && !!button(${JSON.stringify(to)})`, 10_000)
    return text
  }
  try {
    const asked = await setCounts("Nicht mitzählen", "Wieder mitzählen")
    const shown = await meta()
    check(
      "Zählt nicht: Rückfrage mit Folgen, danach nennt die Metazeile es und die Zeile „Mitzählen“ den Zustand",
      asked.includes("Die Scheibe bleibt in der Liste") &&
        shown.includes("zählt nicht") &&
        (await page.ev<boolean>(`!!$("[data-card-counts][data-excluded]")`)),
      `${asked.slice(0, 80)} → ${shown}`
    )
    await page.goto(`${BASE}/cards${query ? `?${query}` : ""}`)
    const row = await page.ev<{
      found: boolean
      word: boolean
      quiet: boolean
      reason: string
    }>(`(() => {
      const row = $('[data-card-row="${id}"]')
      const cells = row ? ["[data-rings]", "[data-decimal]", "[data-mean]"].map((c) => $(c, row)) : []
      return { found: !!row, word: !!(row && $("[data-excluded-word]", row)),
        quiet: cells.length === 3 && cells.every((c) => c && c.classList.contains("text-muted-foreground")),
        reason: row ? ($("[data-delta] [title]", row)?.getAttribute("title") ?? "") : "" }
    })()`)
    check(
      "Zählt nicht: die Liste zeigt die Scheibe leise mit „zählt nicht“, der Abstand sagt den Grund",
      row.found && row.word && row.quiet && row.reason === "Zählt nicht",
      row
    )
    const after = await progressCount()
    check(
      "Zählt nicht: der Fortschritt hat eine Scheibe weniger",
      Number.isFinite(before) && after === before - 1,
      { before, after, family }
    )
  } finally {
    const undone = await setCounts("Wieder mitzählen", "Nicht mitzählen")
    const shown = await meta()
    check(
      "Wieder mitzählen: Rückfrage, danach ohne „zählt nicht“, der Fortschritt wie vorher",
      undone.includes("zählt gerade nicht") &&
        !shown.includes("zählt nicht") &&
        (await progressCount()) === before,
      shown
    )
  }
}

/**
 * Schüsse herausnehmen (SF-12): an der Scheibe aus `pickCard` den letzten Schuss im Blatt wählen, „Weiter“, bestätigen;
 * dann nennt die Metazeile ihn und die Zeile „Schüsse“ den Zustand. Am Telefon scrollt das Blatt nicht seitlich. Am Ende
 * immer wieder aufnehmen: Die Scheibe zählt danach alle Schüsse wie vorher, mit zwei Revisionen mehr.
 */
async function shotsOut(page: Page, href: string) {
  await page.viewport(390, 844)
  await page.goto(`${BASE}${href}`)
  if (!(await page.ev<boolean>(`!!$("[data-card-shots]")`))) {
    check("Schüsse herausnehmen (nicht belegt: die Scheibe hat keine gemessenen Schüsse)", true)
    return
  }
  const state = () => page.ev<string>(`txt($("[data-card-shots] h3 + div"))`)
  const meta = () => page.ev<string>(`txt($("[data-card-header] p"))`)
  const before = await state()
  const total = Number(before.match(/\d+/)?.[0] ?? NaN)
  const dialog = `$('[role="alertdialog"]')`
  const openSheet = async (label: string) => {
    await page.click(`$('[aria-label="${label}"]')`, { settle: 300 })
    await page.waitFor(`!!$("[data-shot-choices]")?.closest("dialog")?.open`)
  }
  const confirm = async (label: string, until: string) => {
    await page.waitFor(`!$("[data-shots-next]").disabled`)
    await page.click(`$("[data-shots-next]")`, { settle: 300 })
    await page.waitFor(`!!${dialog}`)
    const text = await page.ev<string>(`txt(${dialog})`)
    await page.click(`button(${JSON.stringify(label)}, ${dialog})`)
    await page.waitFor(`!${dialog} && ${until}`, 10_000)
    return text
  }
  try {
    await openSheet("Schüsse herausnehmen")
    const sheet = await page.ev<{ vv: boolean; sw: boolean; fits: boolean }>(`(() => {
      const d = $("[data-shot-choices]").closest("dialog")
      return { vv: innerWidth === Math.round(visualViewport.width),
        sw: document.documentElement.scrollWidth <= innerWidth, fits: d.scrollWidth <= d.clientWidth }
    })()`)
    check(
      "Schüsse herausnehmen: das Blatt scrollt am Telefon nicht seitlich",
      sheet.vv && sheet.sw && sheet.fits,
      sheet
    )
    await page.click(`$$("[data-shot-choice] input").at(-1)`, { settle: 200 })
    const marked = await page.ev<number>(
      `$("[data-shot-choices]").closest("dialog").querySelectorAll("[data-marked]").length`
    )
    const asked = await confirm("Herausnehmen", `!!$("[data-card-shots][data-shots-out]")`)
    const after = await state()
    const shown = await meta()
    check(
      "Schüsse herausnehmen: Rückfrage mit Folgen, der Schuss rot umrandet, danach Zustand und Metazeile",
      marked === 1 &&
        asked.includes("1 Schuss herausnehmen?") &&
        asked.includes(`zeigt ${total - 1} Schüsse`) &&
        after.startsWith("1 Schuss") &&
        shown.includes("1 Schuss herausgenommen"),
      `${asked.slice(0, 100)} → ${after} | ${shown}`
    )
  } finally {
    if (await page.ev<boolean>(`!!$("[data-card-shots][data-shots-out]")`)) {
      await openSheet("Herausgenommene Schüsse ändern")
      await page.click(`$$("[data-shot-choice] input").find((i) => i.checked)`, { settle: 200 })
      const undone = await confirm("Wieder aufnehmen", `!$("[data-card-shots][data-shots-out]")`)
      check(
        "Schüsse wieder aufnehmen: Rückfrage, danach zählen alle wie vorher, die Metazeile ohne Hinweis",
        undone.includes("wieder aufnehmen?") &&
          (await state()) === before &&
          !(await meta()).includes("herausgenommen"),
        await state()
      )
    }
    await page.viewport(1280, 900)
  }
}

/** erfundene IDs der Prüfung: über den Link (und dann hochgeladen), getippt, mit der Sperre aus `seed:own --demo` */
const PROBE_LINK = "7fff0a01"
const PROBE_TYPED = "7fff0a02"
const PROBE_LOCKED = "7fff0a03"
const PROBES = [PROBE_LINK, PROBE_TYPED, PROBE_LOCKED]
/** der Tag der Sperre aus `seed:own --demo` */
const LOCKED_DAY = "2026-10-01"

/** den Wert eines gesteuerten Felds setzen wie eine Eingabe: über den nativen Setter, dann `input` */
const setValue = (selector: string, value: string) =>
  `(() => { const el = $(${JSON.stringify(selector)});
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event("input", { bubbles: true })); return true })()`

/** eine eigene Scheibe der Prüfung löschen und im Papierkorb gleich endgültig löschen (sie steht dort zuoberst) */
async function removeProbeCard(page: Page, cardPath: string) {
  await page.goto(`${BASE}${cardPath}`)
  await page.click(`button("Scheibe löschen")`)
  await page.waitFor(`!!$('[role="alertdialog"]')`)
  await page.click(`button("Löschen", $('[role="alertdialog"]'))`)
  await page.waitFor(`location.pathname !== ${JSON.stringify(cardPath)}`)
  await page.goto(`${BASE}/profile/trash`)
  const rows = await page.ev<number>(`$$("[data-trash-card]").length`)
  if (!rows) return
  await page.click(`button("Endgültig löschen", $("[data-trash-card]"))`)
  await page.waitFor(`!!$('[role="alertdialog"]')`)
  await page.click(`button("Endgültig löschen", $('[role="alertdialog"]'))`)
  await page.waitFor(`$$("[data-trash-card]").length < ${rows}`, 10_000)
}

/** die ID vom Ausdruck auf der Seite einer Scheibe; null ohne */
const printedIdOf = (page: Page) =>
  page.ev<string | null>(`$("[data-printed-id]")?.dataset.printedId ?? null`)

/**
 * im Blatt „Neue Scheibe“: Ist eine Disziplin vorbelegt, ist es genau eine (die der jüngsten Scheibe, wenn sie an dieser
 * Anlage zur Wahl steht); sonst sagt „Scheibe anlegen“ ohne Wahl „Wähle eine Disziplin.“, dann wählt die Prüfung die erste. Dann anlegen und auf
 * die Seite der neuen Scheibe warten. Liefert den Text des Blatts, die Zahl der markierten und die Adresse der Scheibe.
 */
async function createInSheet(page: Page) {
  if (!(await page.waitFor(`!!sheet() && !!$("[data-new-card]", sheet())`, 15_000)))
    throw new Error(
      `kein Blatt „Neue Scheibe“: ${await page.ev<string>(`$$("[data-fetch-error]").map(txt).join(" · ") || location.pathname`)}`
    )
  const text = await page.ev<string>(`txt(sheet())`)
  const marked = await page.ev<number>(
    `$$('[data-discipline-option][aria-current="true"]', sheet()).length`
  )
  let lockedWithout = true
  if (marked === 0) {
    // ohne Wahl legt der Knopf nichts an, sondern sagt, was fehlt
    await page.click(`$("[data-new-card-create]", sheet())`)
    lockedWithout =
      (await page.waitFor(`txt(sheet()).includes("Wähle eine Disziplin.")`)) &&
      (await page.ev<boolean>(`location.pathname === "/scan"`))
    await page.click(`$("[data-discipline-option]", sheet())`)
  }
  await page.click(`$("[data-new-card-create]", sheet())`)
  await page.waitFor(`location.pathname.startsWith("/cards/c")`, 15_000)
  await page.waitFor(`!!$("[data-card-actions]")`, 10_000)
  return { text, marked, lockedWithout, path: await page.ev<string>(`location.pathname`) }
}

/**
 * Scheibe holen: Die Seite hat fünf Wege in fester Folge, den von Hand prüft `handEntry`. Ein Link auf einen erfundenen Ausdruck (ein Server der
 * Prüfung) fragt nach Disziplin und Art, legt die Scheibe an und öffnet sie (wartet auf die Anlage, ID und PDF im Kasten);
 * ein zweiter Ausdruck derselben ID hängt ohne Blatt an. Eine getippte ID legt eine Scheibe ohne PDF an, „Nicht mehr
 * holen“ lässt sie stehen („ohne Werte“). Die ID mit der Sperre aus `seed:own --demo` sagt, dass sie gelöscht war, und
 * hebt die Sperre auf. Am Ende sind alle Scheiben der Prüfung endgültig gelöscht.
 */
async function fetchCards(page: Page) {
  await page.viewport(1280, 900)
  // Reste abgebrochener Läufe: Scheiben vom Ausdruck mit einer ID der Prüfung
  await page.goto(`${BASE}/cards?provenance=printout`)
  const listed = await page.ev<string[]>(
    `[...new Set($$('a[href^="/cards/c"]').map((a) => a.getAttribute("href").split("?")[0]))]`
  )
  for (const path of listed) {
    await page.goto(`${BASE}${path}`)
    const hex = await printedIdOf(page)
    if (hex && PROBES.includes(hex)) await removeProbeCard(page, path)
  }

  const dir = await mkdtemp(join(tmpdir(), "spiegel-pruefen-"))
  const today = formatIsoDate(new Date(), "Europe/Berlin")
  // der Versatz der Zone heute, für die Druckzeit mit Versatz wie im PDF
  const offsetMin = Math.round((wallTimeOfMs(Date.now(), "Europe/Berlin") - Date.now()) / 60_000)
  const zone = `${offsetMin < 0 ? "-" : "+"}${String(Math.floor(Math.abs(offsetMin) / 60)).padStart(2, "0")}:${String(Math.abs(offsetMin) % 60).padStart(2, "0")}`
  const printed = (time: string) => `${today}T${time}:00${zone}`
  const pdfs = new Map([
    [PROBE_LINK, await samplePrintout({ hex: PROBE_LINK, printed: printed("19:30") })],
  ])
  const sample = createServer((request, response) => {
    const pdf = pdfs.get(/^\/print_([0-9a-f]{8})\.pdf$/.exec(request.url ?? "")?.[1] ?? "")
    if (!pdf) {
      response.writeHead(404)
      response.end()
      return
    }
    response.writeHead(200, { "content-type": "application/pdf" })
    response.end(pdf)
  })
  await new Promise<void>((resolve) => sample.listen(0, "127.0.0.1", resolve))
  const link = `http://127.0.0.1:${(sample.address() as AddressInfo).port}/print_${PROBE_LINK}.pdf`
  const created: string[] = []
  try {
    await page.goto(`${BASE}/scan`)
    const ways = await page.ev<string[]>(`$$("[data-fetch-way]").map((w) => w.dataset.fetchWay)`)
    check(
      "Scheibe holen: fünf Wege in der Folge Kamera, Link, PDF, ID, von Hand",
      ways.join(",") === "camera,link,upload,id,hand",
      ways.join(",")
    )
    // ein Knopf „QR-Code scannen“; headless gibt es kein Kamerabild, also muss er von selbst das Foto öffnen
    await page.ev(`(() => { window.__photoClicks = 0; const click = HTMLInputElement.prototype.click
      HTMLInputElement.prototype.click = function () { if (this.id === "fetch-photo") window.__photoClicks++; return click.call(this) }
      return true })()`)
    const scanButtons = await page.ev<number>(`$$("button", $('[data-fetch-way="camera"]')).length`)
    await page.click(`$("[data-camera-start]")`)
    const fellBack = await page.waitFor(
      `!!$("[data-camera-fallback]") && window.__photoClicks > 0`,
      10_000
    )
    check(
      "Kamera: ein Knopf „QR-Code scannen“, ohne Kamerabild öffnet er das Foto und sagt warum (Bild am Gerät nicht belegt, `qr.test.ts` liest Codes)",
      scanButtons === 1 &&
        fellBack &&
        (await page.ev<string>(`txt($("[data-camera-fallback]"))`)).includes("Foto vom QR-Code"),
      await page.ev<string>(`txt($("[data-camera-fallback]"))`)
    )

    // ohne Eingabe: „Holen“ ist nicht gesperrt, sondern sagt am Feld, was fehlt
    await page.click(`button("Holen", $('[data-fetch-way="link"]'))`)
    const linkEmpty =
      (await page.waitFor(
        `txt($('[data-fetch-way="link"]')).includes("Füge den Link aus dem QR-Code ein.")`
      )) &&
      (await page.ev<string | null>(`$("#fetch-link").getAttribute("aria-invalid")`)) === "true"
    await page.ev(setValue("#fetch-id", ""))
    await page.click(`button("Holen", $('[data-fetch-way="id"]'))`)
    const idEmpty = await page.waitFor(`txt($('[data-fetch-way="id"]')).includes("acht Zeichen")`)
    check(
      "Ohne Eingabe: „Holen“ nicht gesperrt, der Grund steht am Feld (Link, ID)",
      linkEmpty && idEmpty && !(await page.ev<boolean>(`!!sheet()`))
    )

    // Link: Blatt, anlegen, Seite der neuen Scheibe
    await page.goto(`${BASE}/scan`)
    await page.click(`$("#fetch-link")`)
    await page.type(link)
    await page.click(`button("Holen", $('[data-fetch-way="link"]'))`)
    const viaLink = await createInSheet(page)
    created.push(viaLink.path)
    check(
      "Link: Blatt „Neue Scheibe“, höchstens eine Disziplin vorbelegt, ohne Wahl „Wähle eine Disziplin.“",
      viaLink.text.includes("Diese Scheibe liegt noch nicht in Spiegel") &&
        viaLink.text.includes(`ID ${PROBE_LINK}`) &&
        viaLink.marked <= 1 &&
        viaLink.lockedWithout,
      `markiert ${viaLink.marked}${viaLink.marked ? "" : " (nicht belegt: die Disziplin der jüngsten Scheibe steht an dieser Anlage nicht zur Wahl)"}`
    )
    const page1 = await page.ev<{
      reason: string
      hex: string | null
      status: string | null
      href: string | null
    }>(
      `({ reason: txt($("[data-card-summary]")), hex: $("[data-printed-id]")?.dataset.printedId ?? null,
          status: $("[data-card-fetch]")?.dataset.fetchStatus ?? null,
          href: $("a[data-printout-file]")?.getAttribute("href") ?? null })`
    )
    const pdfType = page1.href
      ? await page.ev<string>(
          `fetch(${JSON.stringify(page1.href)}).then((r) => r.headers.get("content-type") ?? "")`
        )
      : ""
    check(
      "Link: neue Scheibe mit „–“ und „wartet auf die Anlage“, ID im Kasten, PDF über die Route, Auftrag offen",
      page1.reason.includes("wartet auf die Anlage") &&
        page1.hex === PROBE_LINK &&
        page1.status === "open" &&
        pdfType === "application/pdf",
      JSON.stringify({ ...page1, pdfType })
    )

    // ein zweiter Ausdruck derselben ID, hochgeladen: ohne Blatt an dieselbe Scheibe
    const second = join(dir, `ausdruck-${PROBE_LINK}.pdf`)
    await writeFile(second, await samplePrintout({ hex: PROBE_LINK, printed: printed("20:10") }))
    await page.goto(`${BASE}/scan`)
    await page.setFiles(`$("#fetch-upload")`, [second])
    const attached = await page.waitFor(
      `location.pathname === ${JSON.stringify(viaLink.path)} && $$("a[data-printout-file]").length === 2`,
      15_000
    )
    check(
      "PDF hochladen: ein zweiter Ausdruck derselben ID hängt ohne Blatt an, zwei PDFs im Kasten",
      attached,
      await page.ev<string>(`location.pathname`)
    )

    // kein Ausdruck: eine leere Datei und ein Foto sagen, was sie sind und was stattdessen geht
    const empty = join(dir, "leer.pdf")
    await writeFile(empty, new Uint8Array(0))
    const photo = join(dir, "foto.png")
    await writeFile(photo, Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    for (const [file, problem] of [
      [empty, "empty"],
      [photo, "image"],
    ] as const) {
      await page.goto(`${BASE}/scan`)
      await page.setFiles(`$("#fetch-upload")`, [file])
      const text = fetchErrorText(problem)
      const shown = await page.waitFor(
        `($("main")?.innerText ?? "").includes(${JSON.stringify(text)})`,
        15_000
      )
      check(
        `PDF hochladen: ${problem === "empty" ? "leere Datei" : "Foto"} mit Meldung und Weg`,
        shown,
        await page.ev<string>(`location.pathname`)
      )
    }

    // getippte ID: Blatt, anlegen, Ausdruck ohne PDF, Auftrag wartet
    await page.goto(`${BASE}/scan`)
    await page.click(`$("#fetch-id")`)
    await page.type(PROBE_TYPED)
    await page.click(`button("Holen", $('[data-fetch-way="id"]'))`)
    const typed = await createInSheet(page)
    created.push(typed.path)
    const typedPage = await page.ev<{ hex: string | null; pdf: number; status: string | null }>(
      `({ hex: $("[data-printed-id]")?.dataset.printedId ?? null, pdf: $$("a[data-printout-file]").length,
          status: $("[data-card-fetch]")?.dataset.fetchStatus ?? null })`
    )
    check(
      "ID eintippen: Zeile „Ausdruck“ ohne PDF, der Auftrag wartet",
      typedPage.hex === PROBE_TYPED && typedPage.pdf === 0 && typedPage.status === "open",
      JSON.stringify(typedPage)
    )

    // „Nicht mehr holen“: Rückfrage, danach ohne Zeile „Von der Anlage“, „ohne Werte“, die Scheibe bleibt
    await page.click(`button("Nicht mehr holen", $("[data-card-fetch]"))`)
    await page.waitFor(`!!$('[role="alertdialog"]')`)
    const stopDialog = await page.ev<string>(`txt($('[role="alertdialog"]'))`)
    await page.click(`button("Nicht mehr holen", $('[role="alertdialog"]'))`)
    const stopped = await page.waitFor(
      `!$("[data-card-fetch]") && txt($("[data-card-summary]")).includes("ohne Werte")`,
      10_000
    )
    check(
      "Nicht mehr holen: Rückfrage „Die Scheibe bleibt in Spiegel“, danach „ohne Werte“, die Scheibe ist da",
      stopDialog.includes("Die Scheibe bleibt in Spiegel") &&
        stopped &&
        (await page.ev<string>(`location.pathname`)) === typed.path,
      stopDialog.slice(0, 120)
    )

    // die Sperre aus `seed:own --demo`: das Blatt sagt es, nach dem Anlegen ist sie weg
    await page.goto(`${BASE}/scan`)
    await page.click(`$("#fetch-id")`)
    await page.type(PROBE_LOCKED)
    await page.ev(setValue("#fetch-day", LOCKED_DAY))
    await page.click(`button("Holen", $('[data-fetch-way="id"]'))`)
    const locked = await createInSheet(page)
    created.push(locked.path)
    if (!locked.text.includes("hattest du gelöscht"))
      check("Gelöschte Scheibe holen (nicht belegt: vorher seed:own --demo)", true)
    else {
      await page.goto(`${BASE}/profile/trash`)
      const blocked = await page.ev<string>(`txt($("[data-trash-blocked]"))`)
      check(
        "Gelöschte Scheibe holen: das Blatt sagt es, danach fehlt der 1. Oktober unter „Kommt nicht von selbst wieder“",
        !blocked.includes("01.10.2026"),
        blocked.slice(0, 120)
      )
    }

    // eine falsche ID: der Feldfehler, kein Blatt
    await page.goto(`${BASE}/scan`)
    await page.click(`$("#fetch-id")`)
    await page.type("7fff0a0")
    await page.click(`button("Holen", $('[data-fetch-way="id"]'))`)
    check(
      "ID eintippen: eine falsche ID zeigt den Feldfehler, ohne Blatt",
      (await page.waitFor(`txt($('[data-fetch-way="id"]')).includes("acht Zeichen")`)) &&
        (await page.ev<string | null>(`$("#fetch-id").getAttribute("aria-invalid")`)) === "true" &&
        !(await page.ev<boolean>(`!!sheet()`))
    )
  } finally {
    await new Promise((resolve) => sample.close(resolve))
    await rm(dir, { recursive: true, force: true })
    for (const path of created) await removeProbeCard(page, path)
  }
  const left: string[] = []
  for (const path of created) {
    await page.goto(`${BASE}${path}`, '$("body")')
    if (await page.ev<boolean>(`!!$("[data-card-actions]")`)) left.push(path)
  }
  check("Aufräumen: keine Scheibe der Prüfung mehr da", left.length === 0, left.join(" · "))
}

/** ein Bild mit einem Pixel (PNG), als Beleg */
const ONE_PIXEL_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="

/**
 * Belege an einer gemessenen Scheibe am Telefon: zwei Dateien in einem Zug, ein Foto mit langem Namen und ein
 * Meyton-Ausdruck. Das Foto hängt an (Name auf „.jpg“, Vorschaubild geladen), der Bericht nennt den Ausdruck; bei 390
 * und 360 px scrollt die Seite nicht seitlich. × fragt mit dem Namen und entfernt. Am Ende sind alle Belege der Prüfung
 * wieder weg.
 */
async function evidenceList(page: Page, href: string) {
  await page.viewport(390, 844)
  const dir = await mkdtemp(join(tmpdir(), "spiegel-pruefen-belege-"))
  const items = `$$("[data-evidence-item]")`
  const hrefs = () => page.ev<string[]>(`${items}.map((li) => $("a", li).getAttribute("href"))`)
  let known: string[] = []
  try {
    await page.goto(`${BASE}${href}`)
    if (!(await page.waitFor(`!!$("[data-card-evidence]")`))) {
      check("Belege: die Zeile steht an der gemessenen Scheibe", false)
      return
    }
    known = await hrefs()
    const before = known.length
    if (before >= 10) {
      check("Belege: die Scheibe hat Platz für einen Beleg", false, `${before} Belege`)
      return
    }
    const photo = join(dir, "Ergebnisliste Rundenwettkampf Kreisliga Luftpistole Seite 1 von 2.png")
    await writeFile(photo, Buffer.from(ONE_PIXEL_PNG, "base64"))
    const printout = join(dir, "print_ausdruck.pdf")
    await writeFile(printout, await samplePrintout({ hex: PROBE_LINK }))
    const label = `txt($('label[for="card-evidence-file"]'))`
    await page.setFiles(`$("#card-evidence-file")`, [photo, printout])
    check(
      "Belege: der Knopf sagt, welche Datei gerade angehängt wird",
      await page.waitFor(`${label}.includes("wird angehängt…")`, 3_000),
      await page.ev<string>(label)
    )
    const done = await page.waitFor(
      `${items}.length === ${before + 1} && !!$("[data-evidence-report]")`,
      20_000
    )
    await page.ev(`${items}.at(-1)?.scrollIntoView({ block: "center" })`)
    const loaded = await page.waitFor(
      `(() => { const img = $("img", ${items}.at(-1)); return !!img && img.complete && img.naturalWidth > 0 })()`,
      10_000
    )
    const state = await page.ev<{ name: string; report: string }>(`({
      name: txt($("[data-evidence-name]", ${items}.at(-1))),
      report: txt($("[data-evidence-report]")),
    })`)
    check(
      "Belege: zwei Dateien in einem Zug, das Foto hängt an, mit Vorschaubild und Namen auf .jpg",
      done && loaded && state.name.endsWith(" von 2.jpg"),
      state
    )
    check(
      "Belege: der Bericht nennt die angehängte Datei und den Ausdruck",
      state.report.includes("1 Datei angehängt.") && state.report.includes("Ausdruck von Meyton"),
      state.report
    )
    for (const width of [390, 360]) {
      await page.viewport(width, 844)
      await page.wait(200)
      check(
        `Belege: kein seitliches Scrollen bei ${width} px`,
        await page.ev<boolean>(
          `innerWidth === Math.round(visualViewport.width) && document.documentElement.scrollWidth <= innerWidth`
        )
      )
    }
    await page.viewport(390, 844)
    await page.click(`$("[data-evidence-remove]", ${items}.at(-1))`)
    await page.waitFor(`!!$('[role="alertdialog"]')`)
    const dialog = await page.ev<string>(`txt($('[role="alertdialog"]'))`)
    check(
      "Belege: × fragt mit dem Namen der Datei",
      dialog.includes("von 2.jpg") &&
        dialog.includes("Die Werte der Scheibe bleiben, wie sie sind."),
      dialog
    )
    await page.click(`button("Entfernen", $('[role="alertdialog"]'))`, { settle: 0 })
    const whileRemoving = await page.ev<string>(label)
    check(
      "Belege: beim Entfernen steht am Knopf zum Anhängen kein „…“",
      whileRemoving === "Foto oder PDF anhängen",
      whileRemoving
    )
    check(
      "Belege: nach der Rückfrage entfernt",
      await page.waitFor(`${items}.length === ${before}`, 10_000)
    )
  } finally {
    // jeder Beleg, der in der Prüfung dazukam, geht über die Oberfläche wieder weg; ein Fehler dabei verdeckt keinen davor
    try {
      for (let round = 0; round < 10; round++) {
        const extra = (await hrefs()).findIndex((link) => !known.includes(link))
        if (extra < 0) break
        const count = (await hrefs()).length
        await page.click(`$("[data-evidence-remove]", ${items}[${extra}])`)
        await page.waitFor(`!!$('[role="alertdialog"]')`)
        await page.click(`button("Entfernen", $('[role="alertdialog"]'))`)
        await page.waitFor(`${items}.length === ${count - 1}`, 10_000)
      }
    } catch (error) {
      check("Belege: Aufräumen", false, error instanceof Error ? error.message : String(error))
    }
    await page.viewport(1280, 900)
    await rm(dir, { recursive: true, force: true })
  }
}

/** in das Feld tippen: hineinklicken, ans Ende, `remove` Zeichen löschen, dann den Text */
async function fill(page: Page, selector: string, text: string, remove = 0) {
  await page.click(`$(${JSON.stringify(selector)})`)
  await page.key("End")
  for (let i = 0; i < remove; i++) await page.key("Backspace")
  await page.type(text)
}

/**
 * Von Hand eintragen ([[adr-033]]): „Eintragen“ in „Scheibe holen“ öffnet das Blatt „Neue Scheibe“ mit „Weiter“, danach
 * das Formular. Eine Summe neben einer Serie mit Schüssen einzeln ist ein Fehler an der Summe; mit Schüssen in beiden
 * Serien speichert es, und die Seite zeigt „Von Hand eingetragen“ und das Ergebnis. Ändern übernimmt die Werte, ein neuer
 * Schuss und ein Ort landen auf der Seite. Mit Eingaben fragt „Zurück“ erst. Ein Foto hängt als Beleg an, ein
 * Meyton-Ausdruck nicht, × entfernt es nach der Rückfrage. Am Ende ist die Scheibe endgültig gelöscht.
 */
async function handEntry(page: Page) {
  await page.viewport(390, 844)
  const created: string[] = []
  const dir = await mkdtemp(join(tmpdir(), "spiegel-pruefen-hand-"))
  try {
    await page.goto(`${BASE}/scan`)
    await page.click(`button("Eintragen", $('[data-fetch-way="hand"]'))`)
    const opened = await page.waitFor(`!!sheet() && !!$("[data-new-card]", sheet())`)
    check(
      "Von Hand: das Blatt fragt nach Disziplin und Art, ohne ID, mit „Weiter“",
      opened &&
        (await page.ev<boolean>(
          `txt(sheet()).includes("Danach trägst du die Werte ein.") && !$("[data-new-card-id]", sheet()) && txt($("[data-new-card-create]", sheet())) === "Weiter"`
        ))
    )
    if (
      !(await page.ev<number>(
        `$$('[data-discipline-option][aria-current="true"]', sheet()).length`
      ))
    )
      await page.click(`$("[data-discipline-option]", sheet())`)
    await page.click(`$("[data-new-card-create]", sheet())`)
    check(
      "Von Hand: „Weiter“ öffnet das Formular, noch ohne Scheibe",
      await page.waitFor(
        `location.pathname === "/cards/new" && !!$('[data-entered-form="new"]')`,
        10_000
      )
    )

    // am Telefon nicht breiter als das Fenster, auch mit einer aufgeklappten Serie (sonst wird die ganze Seite breiter)
    await page.click(`button("Schüsse einzeln", $('[data-entered-row="1"]'))`)
    const width = await page.ev<number[]>(
      `[innerWidth, visualViewport.width, document.documentElement.scrollWidth]`
    )
    check(
      "Von Hand: am Telefon kein seitliches Scrollen, auch aufgeklappt",
      width[0] === width[1] && width[2]! <= width[0]!,
      width.join(" / ")
    )
    await page.click(`button("Schüsse einzeln", $('[data-entered-row="1"]'))`)
    await fill(page, "#series-0-sum", "98,5")
    await page.click(`button("Schüsse einzeln", $('[data-entered-row="2"]'))`)
    await fill(page, "#series-1-shot-0", "10,4")
    await fill(page, "#series-1-shot-1", "9,8")
    check(
      "Von Hand: aufgeklappt rechnet die Summe aus den Schüssen",
      await page.waitFor(`$("#series-1-sum").value === "20,2"`)
    )
    await fill(page, "#entered-place", "Prüfhalle")
    await page.click(`$("[data-entered-save]")`)
    check(
      "Von Hand: Summe neben Schüssen einzeln ist ein Fehler an der Summe",
      await page.waitFor(
        `txt($('[data-entered-row="1"]')).includes("in jeder Serie einzeln") && $("#series-0-sum").getAttribute("aria-invalid") === "true"`,
        10_000
      )
    )
    await page.click(`button("Schüsse einzeln", $('[data-entered-row="1"]'))`)
    await fill(page, "#series-0-shot-0", "10,0")
    await fill(page, "#series-0-shot-1", "9,9")
    await page.click(`$("[data-entered-save]")`)
    const saved = await page.waitFor(`/^\\/cards\\/c[^/]+$/.test(location.pathname)`, 15_000)
    if (saved) created.push(await page.ev<string>(`location.pathname`))
    await page.waitFor(`!!$("[data-card-entry]")`, 10_000)
    const body = await page.ev<string>(`txt(document.body)`)
    check(
      "Von Hand: gespeichert, die Seite sagt „Von Hand eingetragen“ und das Ergebnis",
      saved && body.includes("Von Hand eingetragen") && body.includes("40,1"),
      body.slice(0, 120)
    )
    check(
      "Von Hand: der Ort steht in seiner Zeile mit „Ort ändern“",
      await page.ev<boolean>(
        `txt($("[data-card-place] [data-place-name]")) === "Prüfhalle" && !!$('[data-card-place] [aria-label="Ort ändern"]')`
      )
    )

    await page.click(`link("Eintrag ändern")`)
    check(
      "Ändern: das Formular trägt die Schüsse, ohne Feld „Ort“ (der Ort steht an der Scheibe)",
      (await page.waitFor(`!!$('[data-entered-form="edit"]')`, 10_000)) &&
        (await page.ev<string>(`$("#series-0-shot-0").value`)) === "10,0" &&
        (await page.ev<boolean>(`!$("#entered-place")`))
    )
    await fill(page, "#series-0-shot-0", "1", 1)
    await page.click(`button("Zurück")`)
    check(
      "Ändern: mit Eingaben fragt „Zurück“ erst",
      await page.waitFor(`txt($('[role="alertdialog"]')).includes("Eingaben verwerfen?")`)
    )
    await page.key("Escape")
    // erst, wenn die Rückfrage samt Abdunklung weg ist: Der Knopf klebt sichtbar unten, ein Klick käme sonst zu früh
    await page.waitFor(`!$('[role="alertdialog"]') && !$$("dialog").some((d) => d.open)`)
    await page.wait(400)
    await page.click(`$("[data-entered-save]")`)
    const back = await page.waitFor(`!!$("[data-card-entry]")`, 15_000)
    const shown = `(() => { const t = txt($("main") ?? document.body); return t.includes("40,2") && t.includes("Prüfhalle") })()`
    const first = await page.ev<boolean>(shown)
    check(
      "Ändern: der neue Schuss steht auf der Seite, der Ort bleibt",
      back && (first || (await page.waitFor(shown, 10_000))),
      first
        ? "sofort"
        : `erst nach dem Nachladen · ${await page.ev<string>(`location.pathname + " · " + $$('[role="alert"], [id$="-error"], [data-sonner-toast]').map(txt).filter(Boolean).join(" | ")`)}`
    )

    // Beleg: ein Foto hängt an, ein Meyton-Ausdruck nicht, Entfernen fragt erst
    const items = `$$("[data-evidence-item]")`
    const photo = join(dir, "beleg.png")
    await writeFile(photo, Buffer.from(ONE_PIXEL_PNG, "base64"))
    await page.setFiles(`$("#card-evidence-file")`, [photo])
    check(
      "Beleg: ein Foto hängt an, als JPEG mit dem Namen des Originals",
      await page.waitFor(
        `${items}.length === 1 && txt($("[data-evidence-name]")) === "beleg.jpg"`,
        15_000
      )
    )
    const printout = join(dir, "ausdruck.pdf")
    await writeFile(printout, await samplePrintout({ hex: PROBE_LINK }))
    await page.setFiles(`$("#card-evidence-file")`, [printout])
    check(
      "Beleg: ein Meyton-Ausdruck wird keiner, der Weg über „Scheibe holen“ steht da",
      await page.waitFor(
        `txt($("[data-evidence-report]")).includes("Ausdruck von Meyton") && ${items}.length === 1`,
        15_000
      )
    )
    // nach dem Anhängen bleibt „Entfernen“ gesperrt, bis die Seite neu gerechnet ist (`router.refresh()` in der
    // Transition); erst dann fragt der Klick
    check(
      "Beleg: nach dem Anhängen wird „Entfernen“ wieder frei",
      await page.waitFor(`$("[data-evidence-remove]")?.disabled === false`, 10_000)
    )
    await page.click(`$("[data-evidence-remove]")`)
    check(
      "Beleg: „Entfernen“ fragt erst",
      await page.waitFor(`!!button("Entfernen", $('[role="alertdialog"]'))`, 5_000)
    )
    await page.click(`button("Entfernen", $('[role="alertdialog"]'))`)
    check("Beleg: entfernt nach der Rückfrage", await page.waitFor(`${items}.length === 0`, 10_000))
  } finally {
    await page.viewport(1280, 900)
    await rm(dir, { recursive: true, force: true })
    for (const path of created) await removeProbeCard(page, path)
  }
}

/**
 * Teilen per Link: auf der Seite einer Scheibe teilen, den Link in einem Fenster ohne Anmeldung öffnen (nur Ansicht,
 * keine Wege aus der Seite, keine Knöpfe mit Folgen, Analyse und Hilfe gehen), dann das Teilen beenden. Am Ende ist die
 * Scheibe wieder ungeteilt.
 */
async function sharing(browser: Browser, page: Page, href: string) {
  await page.viewport(1280, 900)
  await page.goto(`${BASE}${href}`)
  // ein abgebrochener Lauf ließ die Scheibe geteilt: erst beenden
  if (await page.ev<boolean>(`!!button("Teilen beenden")`)) {
    await page.click(`button("Teilen beenden")`)
    await page.waitFor(`!!$('[role="alertdialog"]')`)
    await page.click(`button("Teilen beenden", $('[role="alertdialog"]'))`)
    await page.waitFor(`!!button("Scheibe teilen")`)
  }
  await page.click(`button("Scheibe teilen")`)
  await page.waitFor(`!!$('[role="alertdialog"]')`)
  const dialog = await page.ev<string>(`txt($('[role="alertdialog"]'))`)
  check(
    "Teilen: Dialog sagt, wer was sieht und was nicht",
    dialog.includes("Eine Anmeldung braucht es dafür nicht") &&
      dialog.includes("Dein Name und deine Sportpassnummer stehen nicht dabei") &&
      dialog.includes("Teilen beenden"),
    dialog.slice(0, 200)
  )
  await page.click(`button("Link erstellen", $('[role="alertdialog"]'))`)
  await page.waitFor(`!!$("[data-share-link]") && !$('[role="alertdialog"]')`)
  const link = await page.ev<string>(`txt($("[data-share-link]"))`)
  const path = link.slice(BASE.length)
  check(
    "Teilen: der Link mit UUID, „Geteilt seit“, Kopieren und Beenden",
    /^\/share\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(path) &&
      link.startsWith(BASE) &&
      (await page.ev<boolean>(
        `txt($("[data-share-card]")).includes("Geteilt seit") && !!button("Link kopieren") && !!button("Teilen beenden")`
      )),
    link
  )

  // Zurück bringt die Seite aus dem Cache von Next: Sie muss den Link zeigen, nicht den Stand des ersten Besuchs
  await page.goto(`${BASE}/cards`)
  await page.ev(`history.back()`)
  check(
    "Teilen: nach Weg und Zurück steht der Link weiter da",
    await page.waitFor(
      `location.pathname === ${JSON.stringify(href.split("?")[0])} && txt($("[data-share-link]")) === ${JSON.stringify(link)}`
    ),
    await page.ev<string>(`location.pathname + " " + txt($("[data-share-card]"))`)
  )

  const guest = await browser.newPage({ isolated: true })
  try {
    await guest.viewport(1280, 900)
    const ready = '$("[data-shared-header]")'
    await guest.goto(link, ready)
    const view = await guest.ev<{
      path: string
      shots: number
      leaving: string[]
      frame: boolean
      buttons: string[]
      toggles: number
      status: number
      email: boolean
    }>(`(async () => {
      const r = await fetch(location.href)
      const html = await r.text()
      return {
        path: location.pathname,
        shots: $$("#shot-table tr[data-row]").length,
        leaving: $$("a[href]").map((a) => a.getAttribute("href")).filter((h) => !h.startsWith("#")),
        frame: !!$("[data-app-frame]"),
        buttons: ["Scheibe löschen", "Scheibe teilen", "Teilen beenden", "Link kopieren"].filter((b) => !!button(b)),
        toggles: $$("[data-result-chips], [data-share-card], [data-delete-card]").length,
        status: r.status,
        email: html.includes(${JSON.stringify(DEMO_EMAIL)}),
      }
    })()`)
    check(
      "Geteilte Scheibe ohne Anmeldung: die Scheibe mit Schüssen, Status 200, ohne Konto im HTML",
      view.path === path && view.shots > 0 && view.status === 200 && !view.email,
      view
    )
    check(
      "Geteilte Scheibe: kein Rahmen, kein Link aus der Seite, keine Knöpfe für Art, Wertung, Teilen, Löschen",
      !view.frame && view.leaving.length === 0 && view.buttons.length === 0 && view.toggles === 0,
      view
    )
    await guest.click(`tab("Zeit und Verlauf")`, { settle: 300 })
    const tabbed = await guest.ev<{ tab: string; hash: string; path: string }>(
      `({ tab: activeTab(), hash: location.hash, path: location.pathname })`
    )
    check(
      "Geteilte Scheibe: Reiter der Analyse wechseln, die Adresse bleibt die des Links",
      tabbed.tab === "Zeit und Verlauf" && tabbed.hash === "#time" && tabbed.path === path,
      tabbed
    )
    // in jedem Reiter kein Weg aus der Seite (der Link von σ in den Fortschritt steht nur auf der eigenen Seite)
    const tabLinks: Record<string, string[]> = {}
    for (const label of await guest.ev<string[]>(
      `$$('[role="radiogroup"][aria-label="Thema"] [role="radio"]', analysis()).map(txt)`
    )) {
      await guest.click(`tab(${JSON.stringify(label)})`, { settle: 200 })
      tabLinks[label] = await guest.ev<string[]>(
        `$$("a[href]").map((a) => a.getAttribute("href")).filter((h) => !h.startsWith("#"))`
      )
    }
    check(
      "Geteilte Scheibe: in keinem Reiter ein Link aus der Seite",
      Object.keys(tabLinks).length >= 5 && Object.values(tabLinks).every((l) => l.length === 0),
      tabLinks
    )
    await guest.click(`button("Erklärung: Trefferbild")`, { settle: 300 })
    const help = await guest.ev<string>(`txt(sheet() && $("h2", sheet()))`)
    check("Geteilte Scheibe: das „?“ öffnet die Erklärung", help.startsWith("Trefferbild"), help)
    await guest.key("Escape")
    for (const width of [390, 375]) {
      await guest.viewport(width, 844)
      await guest.goto(link, ready)
      const sw = await guest.ev<{ sw: number; widest: string[] }>(
        `({ sw: document.documentElement.scrollWidth, widest: widest(${width}) })`
      )
      check(
        `Geteilte Scheibe am Telefon ${width} px ohne seitliches Scrollen`,
        sw.sw <= width,
        `${sw.sw} ${sw.widest.join(" | ")}`
      )
    }
    check(
      "Geteilte Scheibe: keine Skriptfehler",
      guest.errors.length === 0,
      guest.errors.slice(0, 5).join(" · ")
    )

    await page.click(`button("Teilen beenden")`)
    await page.waitFor(`!!$('[role="alertdialog"]')`)
    await page.click(`button("Teilen beenden", $('[role="alertdialog"]'))`)
    check(
      "Teilen beenden: zurück zum Knopf „Scheibe teilen“",
      await page.waitFor(`!!button("Scheibe teilen") && !$("[data-share-link]")`),
      ""
    )
    await guest.viewport(1280, 900)
    await guest.goto(link, '$("[data-share-gone]")')
    const gone = await guest.ev<{ status: number; text: string; links: number }>(`(async () => ({
      status: (await fetch(location.href)).status,
      text: txt($("[data-share-gone]")),
      links: $$("a[href]").length,
    }))()`)
    check(
      "Nach dem Beenden: Hinweis statt Scheibe, Status 404, kein Weg in die App",
      gone.status === 404 && gone.text.includes("nicht mehr geteilt") && gone.links === 0,
      gone
    )
  } finally {
    await guest.close()
  }
}

async function language(page: Page) {
  await page.viewport(1280, 900)
  for (const [path, selectors] of [
    ["/", "[data-start-page]"],
    ["/cards", "main"],
    [
      "/progress",
      '[data-period-header], [data-result-box], [data-period-tile], [data-card-readout], #card-list, [data-section="history"], [data-card="dein-muster"]',
    ],
  ] as const) {
    await page.goto(`${BASE}${path}`)
    const found = await page.ev<string | null>(jargonIn(selectors))
    check(`${path}: keine Fachbegriffe auf den ersten Ebenen`, found === null, found ?? "")
  }
  await page.goto(`${BASE}/progress`)
  if (await page.ev<boolean>(`!!button("je Monat")`)) {
    await page.click(`button("je Monat")`, { settle: 600 })
    const month = await page.ev<string | null>(jargonIn('[data-section="history"]'))
    check("/progress je Monat: keine Fachbegriffe", month === null, month ?? "")
  }

  // jedes Thema der Hilfe über viele Scheiben hat einen Platz im Fortschritt (sonst prüft das kein Test)
  // manche erscheinen nur in einem Zustand: der Vergleich nur mit Vergleich, der Abstand zum Schnitt an einer Scheibe
  // mit Scheiben davor; gesammelt wird über die Zustände
  const shown = new Set<string>()
  const collect = async () => {
    for (const id of await page.ev<string[]>(`$$("[data-help]").map((el) => el.dataset.help)`))
      shown.add(id)
  }
  await page.goto(`${BASE}/progress`)
  await collect()
  const middle = await page.ev<string | null>(`(() => { const rows = $$("[data-card-row]")
    return rows[Math.floor(rows.length / 2)]?.dataset.cardRow ?? null })()`)
  if (middle) {
    await page.click(`$('[data-card-row="${middle}"] button')`, { settle: 500 })
    await collect()
  }
  // „Vergleichen mit“ gibt es im Fortschritt nicht mehr: Vergleiche laufen über die Seite Vergleichen (`compare`)
  const picker = await page.ev<boolean>(`(() => { $("[data-period-chip]")?.click()
    return $$("[data-period-picker] legend").some((l) => txt(l) === "Vergleichen mit") })()`)
  check("Fortschritt: kein „Vergleichen mit“ im Blatt Filter", !picker)
  await page.goto(`${BASE}/progress`)
  // die Reiter Ergebnis, Präzision und Lage der Analyse (der Überblick ist offen), mit dem Trefferbild geladen
  for (const label of ["Ergebnis", "Präzision", "Lage"]) {
    await page.click(`tab(${JSON.stringify(label)})`, { settle: 300 })
    await page.waitFor(
      `$$("[data-card]", analysis()).every((c) => !c.textContent.includes("gerechnet"))`,
      15_000
    )
    await collect()
  }
  const missing = PERIOD_TOPICS.filter((id) => !shown.has(id))
  check(
    "Fortschritt: jedes Thema der Hilfe über viele Scheiben hat ein „?“",
    missing.length === 0,
    missing.join(", ")
  )
}

/** Zustand von „Dein Muster“ auf Start: Karte, Sätze oder Grund, „?“, Weg in den Fortschritt, seitliches Scrollen */
const startPatternState = () => `(() => {
  const card = $("[data-own-pattern]")
  return { state: card?.dataset.ownPattern ?? null,
    sentences: card ? $$("[data-own-pattern-sentence]", card).length : 0,
    reason: !!(card && $("[data-own-pattern-reason]", card)),
    help: !!(card && $('[data-help="dein-muster"]', card)),
    link: card ? ($("a[data-own-pattern-link]", card)?.getAttribute("href") ?? null) : null,
    side: document.documentElement.scrollWidth <= innerWidth && innerWidth === Math.round(visualViewport.width) }
})()`

/**
 * „Dein Muster“: auf Start die Karte mit höchstens drei Sätzen (oder dem Satz, was fehlt), „?“ und dem Weg in den
 * Fortschritt mit Trefferbild; im Fortschritt die Zeile im Kopf, „Ansehen“ öffnet den Reiter „Überblick“ und zeigt die
 * Analyse. Die Zeile ist mit und ohne Muster gleich hoch, bei 390 und 1280 px. Kein seitliches Scrollen bei 390 px.
 */
async function ownPatternChecks(page: Page) {
  for (const [width, height] of [
    [390, 844],
    [1280, 900],
  ] as const) {
    await page.viewport(width, height)
    await page.goto(`${BASE}/`)
    const start = await page.ev<{
      state: string | null
      sentences: number
      reason: boolean
      help: boolean
      link: string | null
      side: boolean
    }>(startPatternState())
    check(
      `${width} px Start: „Dein Muster“ mit Sätzen oder dem Satz, was fehlt, „?“ und dem Weg zum Trefferbild`,
      (start.state === "ready"
        ? start.sentences >= 1 && start.sentences <= 3
        : start.state === "few" && start.reason) &&
        start.help &&
        !!start.link?.startsWith("/progress") &&
        start.link.includes("show=target"),
      start
    )
    if (width < 768) check(`${width} px Start: kein seitliches Scrollen`, start.side, "")
  }

  // das „?“ öffnet die Erklärung als Blatt
  await page.click(`$('[data-own-pattern] [data-help="dein-muster"]')`, { settle: 300 })
  const sheetTitle = await page.ev<string>(`txt($("h2", sheet()))`)
  check(
    "Start: das „?“ an „Dein Muster“ öffnet seine Erklärung",
    sheetTitle === "Dein Muster",
    sheetTitle
  )
  await page.click(`button("Schließen", sheet())`, { settle: 300 })

  // der Weg führt ins Trefferbild der letzten 90 Tage
  await page.click(`$("a[data-own-pattern-link]")`, { settle: 800 })
  const landed = await page.waitFor(
    `location.pathname === "/progress" && !!$("[data-pattern-panel]")`,
    15_000
  )
  check(
    "Start: „Im Fortschritt ansehen“ öffnet den Fortschritt mit dem Trefferbild",
    landed,
    await page.ev(`location.pathname + location.search`)
  )

  // im Fortschritt: „Ansehen“ im Kopf öffnet den Überblick und zeigt die Analyse
  for (const [width, height] of [
    [390, 844],
    [1280, 900],
  ] as const) {
    await page.viewport(width, height)
    await page.goto(`${BASE}/progress#result`)
    await page.waitFor(`activeTab() === "Ergebnis"`, 5_000)
    await page.ev(`scrollTo(0, 0)`)
    await page.click(`$("[data-own-pattern-open]")`, { scroll: false, settle: 600 })
    const opened = await page.ev<{ tab: string; hash: string; top: number; card: boolean }>(`({
      tab: activeTab(), hash: location.hash,
      top: Math.round($("#analysis").getBoundingClientRect().top),
      card: !!card("dein-muster") })`)
    check(
      `${width} px Fortschritt: „Ansehen“ im Kopf öffnet den Überblick mit „Dein Muster“ und zeigt die Analyse`,
      opened.tab === "Überblick" &&
        opened.hash === "#overview" &&
        opened.card &&
        opened.top >= -2 &&
        opened.top < 200,
      opened
    )
  }

  // die Zeile im Kopf ist mit und ohne Muster gleich hoch: Zeiträume ab zehn und unter zehn Scheiben
  for (const [width, height] of [
    [390, 844],
    [1280, 900],
  ] as const) {
    await page.viewport(width, height)
    const seen: Record<string, { range: string; height: number }> = {}
    for (const range of ["all", "12m", "6m", "90d", "30d"]) {
      await page.goto(`${BASE}/progress?range=${range}`)
      const line = await page.ev<{ state: string; height: number } | null>(`(() => {
        const el = $("[data-pattern-line]"); if (!el) return null
        return { state: card("dein-muster")?.querySelector("[data-own-pattern-reason]") ? "few" : "ready",
          height: Math.round(el.getBoundingClientRect().height) }
      })()`)
      if (line && !seen[line.state]) seen[line.state] = { range, height: line.height }
    }
    const both = seen.ready && seen.few
    check(
      `${width} px Fortschritt: die Zeile „Dein Muster“ ist mit und ohne Muster gleich hoch`,
      !!both && seen.ready.height === seen.few.height,
      both ? seen : `nur ${Object.keys(seen).join(", ") || "keiner"} (nicht belegt)`
    )
  }

  await page.viewport(390, 844)
  await page.goto(`${BASE}/progress`)
  const side = await page.ev<boolean>(
    `document.documentElement.scrollWidth <= innerWidth && innerWidth === Math.round(visualViewport.width)`
  )
  check("390 px Fortschritt mit dem Überblick: kein seitliches Scrollen", side, "")
}

// ─────────────────────────────────────────────────────────────────────────────
// Blättern, Rückwege
// ─────────────────────────────────────────────────────────────────────────────

async function paging(page: Page, href: string) {
  await page.viewport(1280, 900)
  // der Reiter einmal gewählt, einmal aus dem Anker beim Laden: beides gilt nur für diese Scheibe
  await page.goto(`${BASE}${href}`)
  await page.click(`tab("Lage")`, { settle: 300 })
  const before0 = await page.ev<string>("location.pathname")
  await page.click(`link("Nächste Scheibe")`, { settle: 300 })
  await page.waitFor(
    `location.pathname !== ${JSON.stringify(before0)} && !!tab("Überblick")`,
    10_000
  )
  await page.wait(400)
  const chosenNext = await page.ev<{ tab: string; hash: string }>(
    `({ tab: activeTab(), hash: location.hash })`
  )
  check(
    "Blättern nach einem gewählten Reiter: die nächste Scheibe beginnt mit „Überblick“",
    chosenNext.tab === "Überblick" && !TAB_ANCHORS.includes(chosenNext.hash),
    chosenNext
  )
  await page.goto(`${BASE}${href}#position`)
  await page.wait(300)
  const zoomed = () =>
    page.ev<boolean>(`button("Auf Gruppe zoomen")?.getAttribute("aria-pressed") === "true"`)
  if (!(await zoomed())) await page.click(`button("Auf Gruppe zoomen")`, { settle: 600 })
  const before = await page.ev<string>("location.pathname")
  await page.click(`link("Nächste Scheibe")`, { settle: 300 })
  await page.waitFor(
    `location.pathname !== ${JSON.stringify(before)} && hydrated($("[data-app-frame]"))`,
    10_000
  )
  await page.waitFor(`!!tab("Überblick")`, 10_000)
  await page.wait(400)
  const next = await page.ev<{ path: string; tab: string; hash: string; viewBox: string }>(`({
    path: location.pathname, tab: activeTab(), hash: location.hash,
    viewBox: $("#target-box svg").getAttribute("viewBox") })`)
  check(
    "Blättern: die nächste Scheibe beginnt mit „Überblick“, ohne Reiter in der Adresse",
    next.path !== before && next.tab === "Überblick" && !TAB_ANCHORS.includes(next.hash),
    next
  )
  check("Blättern: der Ausschnitt „Gruppe“ bleibt", await zoomed())
  await page.click(`tab("Zeit und Verlauf")`, { settle: 300 })
  check(
    "Blättern: das Lineal der neuen Scheibe beginnt ohne Wahl",
    (await page.ev<string>(`txt($("[data-readout]", card("verlauf-und-trend")))`)).includes(
      "Tippe oder ziehe"
    )
  )
  // Ausschnitt zurück auf die ganze Scheibe (der Cookie gilt nur in diesem Profil, trotzdem sauber hinterlassen)
  if (await zoomed()) await page.click(`button("Auf Gruppe zoomen")`, { settle: 300 })
}

async function backPaths(page: Page) {
  await page.viewport(1280, 900)
  await page.goto(`${BASE}/cards`)
  const links = await page.ev<number>(`$$('a[href^="/cards/c"]').length`)
  const index = Math.min(links - 1, Math.max(8, Math.floor(links * 0.6)))
  const target = await page.ev<string>(`$$('a[href^="/cards/c"]')[${index}].getAttribute("href")`)
  const id = target.split("?")[0].split("/").at(-1)!
  await page.click(`$$('a[href^="/cards/c"]')[${index}]`, { settle: 300 })
  await page.waitFor(
    `location.pathname === "/cards/${id}" && !!link("Zurück zu „Scheiben“")`,
    10_000
  )
  await page.wait(300)
  await page.click(`link("Zurück zu „Scheiben“")`, { settle: 300 })
  await page.waitFor(`location.pathname === "/cards"`, 10_000)
  await page.wait(600)
  const row = await page.ev<{
    marked: boolean
    top: number
    bottom: number
    h: number
  } | null>(`(() => {
    const el = $('[aria-current][data-marked], tr[aria-current]')
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { marked: el.closest("tr")?.querySelector('a[href*="${id}"]') !== null, top: r.top, bottom: r.bottom, h: innerHeight }
  })()`)
  check(
    "Zurück zu „Scheiben“: die geöffnete Scheibe ist markiert und im Bild",
    !!row && row.marked && row.top >= 0 && row.bottom <= row.h,
    row ?? "keine Markierung"
  )

  // Fortschritt → „Scheibe öffnen“ → „Zurück zu …“: wieder gewählt
  await page.goto(`${BASE}/progress`)
  const chosenBefore = await page.ev<string | null>(`(${READOUT})?.dataset.cardReadout ?? null`)
  await page.click(`link("Scheibe öffnen", (${READOUT}))`, { settle: 300 })
  await page.waitFor(
    `location.pathname.startsWith("/cards/") && hydrated($("[data-app-frame]"))`,
    10_000
  )
  await page.wait(300)
  const backLink = await page.ev<string | null>(
    `$$("a[href]").map((a) => a.getAttribute("aria-label") ?? "").find((l) => l.startsWith("Zurück zu")) ?? null`
  )
  if (!backLink) throw new Error("kein Rückweg auf der Scheibe")
  await page.click(`link(${JSON.stringify(backLink)})`, { settle: 300 })
  await page.waitFor(`location.pathname === "/progress" && !!(${READOUT})`, 10_000)
  await page.wait(500)
  const chosenAfter = await page.ev<string | null>(`(${READOUT})?.dataset.cardReadout ?? null`)
  check(
    "Fortschritt → Scheibe → zurück: die Ablesung zeigt wieder dieselbe Scheibe",
    !!chosenBefore && chosenAfter === chosenBefore,
    `${chosenBefore} → ${chosenAfter}`
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Fortschritt
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Eine Scheibe sagt, was sie zeigt: die Ermüdung mit Urteil, σ mit dem Weg in den Fortschritt (Familie der Scheibe,
 * Kennzahl „Streuung“)
 */
async function singleCardHints(page: Page, href: string) {
  await page.viewport(1280, 900)
  await page.goto(`${BASE}${href}#time`)
  await page.wait(300)
  const verdict = await page.ev<string>(`txt(card("ermuedung")?.querySelector("[data-verdict]"))`)
  check(
    "Ermüdung: Urteil als Etikett",
    ["klar schwächer", "klar stärker", "kann Zufall sein"].includes(verdict),
    verdict
  )
  // jede Pause mit einem Ø danach (nicht 0,00, das steht ohne Vorzeichen) trägt ihr Urteil
  const pauses = await page.ev<{ rows: number; labelled: number; labels: string[] }>(`(() => {
    const rows = $$("dd", card("pausen") ?? document.createElement("div"))
      .filter((dd) => /Pause · danach Ø [+−]/.test(txt(dd)))
    const labels = rows.map((dd) => txt(dd.querySelector("[data-verdict]")))
    return { rows: rows.length, labelled: labels.filter(Boolean).length, labels }
  })()`)
  check(
    "Pausen: jede Pause mit ihrem Urteil",
    pauses.rows > 0 &&
      pauses.labelled === pauses.rows &&
      pauses.labels.every((l) =>
        ["klar schwächer", "klar stärker", "kann Zufall sein"].includes(l)
      ),
    pauses.rows > 0 ? pauses : "keine Pause mit Ø auf dieser Scheibe (nicht belegt)"
  )
  await page.click(`tab("Präzision")`, { settle: 300 })
  const target = await page.ev<string | null>(
    `link("Streuung im Fortschritt ›", card("praezision-sigma"))?.getAttribute("href") ?? null`
  )
  check("σ: Link „Streuung im Fortschritt ›“", target !== null, target ?? "kein Link")
  if (!target) return
  await page.click(`link("Streuung im Fortschritt ›", card("praezision-sigma"))`, { settle: 300 })
  const arrived = await page.waitFor(`location.pathname === "/progress"`, 8_000)
  await page.waitFor(`!!$('[role="radiogroup"][aria-label="Kennzahl"] [aria-checked="true"]')`)
  const where = await page.ev<{ path: string; search: string; metric: string }>(`({
    path: location.pathname,
    search: location.search,
    metric: txt($('[role="radiogroup"][aria-label="Kennzahl"] [aria-checked="true"]')),
  })`)
  check(
    "σ: der Link öffnet Fortschritt mit Familie und „Streuung“",
    arrived &&
      where.path === "/progress" &&
      /[?&]metric=sigma\b/.test(where.search) &&
      /[?&]family=/.test(where.search) &&
      where.metric === "Streuung",
    where
  )
}

async function progress(page: Page) {
  for (const [width, height] of [
    [390, 844],
    [1440, 1400],
  ] as const) {
    await page.viewport(width, height)
    // die Rekorde stehen im Reiter „Ergebnis“; die Analyse öffnet sonst mit dem Überblick
    await page.goto(`${BASE}/progress#result`)
    const record = await page.ev<string | null>(`(() => {
      const chosen = (${READOUT})?.dataset.cardReadout
      const row = $$("[data-record][data-record-new]").find((r) => visible(r) && r.dataset.recordCard !== chosen)
      return row?.dataset.recordCard ?? null
    })()`)
    if (!record) {
      check(
        `${width} px: „zeigen“ an einem Rekord`,
        false,
        "kein neuer Rekord neben älteren in den Daten (nicht belegt)"
      )
      continue
    }
    await page.click(
      `$$("[data-record][data-record-new]").find((r) => visible(r) && r.dataset.recordCard === ${JSON.stringify(record)}).querySelector("button")`,
      { settle: 600 }
    )
    const where = await page.ev<{
      id: string | undefined
      top: number
      bottom: number
      edge: number
      pill: number | null
      open: string | null
    } | null>(`(() => {
      const el = ${READOUT}; if (!el) return null
      const r = el.getBoundingClientRect()
      const pill = $$("button, a").find((e) => visible(e) && txt(e).startsWith("Zurück zu"))
      return { id: el.dataset.cardReadout, top: r.top, bottom: r.bottom,
        edge: innerHeight - (innerWidth < 1024 ? 72 : 0),
        pill: pill ? pill.getBoundingClientRect().top : null,
        open: link("Scheibe öffnen", el)?.getAttribute("href") ?? null }
    })()`)
    check(
      `${width} px: „zeigen“ an einem Rekord wählt die Scheibe, ihre Ablesung steht ganz im Bild, über der Pille`,
      !!where &&
        where.id === record &&
        where.top >= 54 &&
        where.bottom <= where.edge + 2 &&
        (where.pill === null || where.bottom <= where.pill + 1),
      where ?? "keine Ablesung"
    )
    if (width < 768)
      check(
        `${width} px: in der Ablesung unter dem Verlauf führt „Scheibe öffnen“ zur Scheibe des Rekords`,
        !!where?.open && where.open.includes(record),
        where?.open ?? "kein Link"
      )
  }

  // am Telefon ist die Ablesung unter dem Verlauf für jede Scheibe gleich hoch, auch für eine ohne Wert (der Grund
  // steht in der Ablesung): sonst verschiebt der Browser beim Wählen die Seite. 360 px, die schmalste Breite
  await page.viewport(360, 780)
  await page.goto(`${BASE}/progress?range=all`)
  const rows = await page.ev<{ ids: string[]; noValue: string | null }>(`(() => {
    // nur sichtbare Zeilen (am Telefon stehen erst zehn); ohne Wert steht in der Spalte des Werts „–“
    const all = $$("[data-card-row]").filter(visible)
    const noValue = all.find((r) => txt(r.cells[2]) === "–")?.dataset.cardRow ?? null
    const ids = all.slice(0, 6).map((r) => r.dataset.cardRow)
    return { ids: noValue && !ids.includes(noValue) ? [...ids, noValue] : ids, noValue }
  })()`)
  const heights: number[] = []
  for (const id of rows.ids) {
    await page.click(`$('[data-card-row="${id}"] button')`, { settle: 400 })
    heights.push(
      await page.ev<number>(`Math.round((${READOUT})?.getBoundingClientRect().height ?? 0)`)
    )
  }
  check(
    "360 px: die Ablesung unter dem Verlauf ist für jede Scheibe gleich hoch, auch ohne Wert",
    heights.length > 1 && heights[0] > 0 && new Set(heights).size === 1,
    {
      heights,
      ohneWert: rows.noValue ? "dabei" : "keine Scheibe ohne Wert in der Liste (nicht belegt)",
    }
  )

  // Verlauf und Liste teilen die Wahl
  await page.viewport(1440, 1400)
  await page.goto(`${BASE}/progress`)
  const point = await page.ev<{ id: string; x: number; y: number } | null>(`(() => {
    const points = $$("[data-card-point]")
    const g = points[Math.floor(points.length / 2)]
    if (!g) return null
    const r = g.querySelector("circle:last-child").getBoundingClientRect()
    return { id: g.dataset.cardPoint, x: r.left + r.width / 2, y: r.top + r.height / 2 }
  })()`)
  if (point) {
    await page.ev(
      `$('[data-card-point="${point.id}"]').scrollIntoView({ block: "center", behavior: "instant" })`
    )
    await page.wait(100)
    const again = await page.ev<{ x: number; y: number }>(`(() => {
      const r = $('[data-card-point="${point.id}"] circle:last-child').getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
    await page.clickAt(again.x, again.y)
    await page.wait(400)
    check(
      "Fortschritt: ein Tipp in den Verlauf wählt die Scheibe für Ablesung und Liste",
      await page.ev<boolean>(`(${READOUT})?.dataset.cardReadout === ${JSON.stringify(point.id)} &&
        $('[data-card-row="${point.id}"]')?.dataset.chosen === "true"`),
      point.id
    )
  } else check("Fortschritt: Verlauf mit Punkten", false, "keine Punkte")
  // Scheiben eines Abends stehen fast übereinander: ein Tipp wählt die getroffene, nicht die nach x nächste, in
  // Ablesung und Liste. Die gerade gewählte kommt zuletzt dran, ein Tipp auf sie höbe ihre Wahl auf
  const stack = await page.ev<string[]>(`(() => {
    const at = $$("[data-card-point]").map((g) => {
      const r = g.querySelector("circle:last-child").getBoundingClientRect()
      return { id: g.dataset.cardPoint, x: r.left + r.width / 2 }
    })
    const group = at.filter((p) => at.some((q) => q !== p && Math.abs(q.x - p.x) < 4))
    return group.length ? group.filter((p) => Math.abs(p.x - group[0].x) < 4).map((p) => p.id) : []
  })()`)
  if (stack.length) {
    const missed: string[] = []
    const chosenFirst = await page.ev<string | null>(
      `$$("[data-card-point]").find((g) => g.dataset.chosen === "true")?.dataset.cardPoint ?? null`
    )
    const order = [
      ...stack.filter((id) => id !== chosenFirst),
      ...stack.filter((id) => id === chosenFirst),
    ]
    for (const id of order) {
      const at = await page.ev<{ x: number; y: number }>(`(() => {
        const r = $('[data-card-point="${id}"] circle:last-child').getBoundingClientRect()
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
      await page.clickAt(at.x, at.y)
      await page.wait(400)
      const hit = await page.ev<boolean>(
        `(${READOUT})?.dataset.cardReadout === ${JSON.stringify(id)} &&
          $('[data-card-row="${id}"]')?.dataset.chosen === "true"`
      )
      if (!hit) missed.push(id)
    }
    check(
      "Fortschritt: ein Tipp auf eine von mehreren Scheiben eines Abends wählt genau sie",
      missed.length === 0,
      { stack: stack.length, missed }
    )
  } else
    check(
      "Fortschritt: ein Tipp auf eine von mehreren Scheiben eines Abends wählt genau sie",
      true,
      "kein Stapel in den Daten (nicht belegt)"
    )
  const rowId = await page.ev<string | null>(`$$("[data-card-row]")[2]?.dataset.cardRow ?? null`)
  if (rowId) {
    await page.click(`$('[data-card-row="${rowId}"] button')`, { settle: 400 })
    check(
      "Fortschritt: eine Zeile der Liste wählt die Scheibe und setzt das Lineal",
      await page.ev<boolean>(`$('[data-card-point="${rowId}"]')?.dataset.chosen === "true"`)
    )
  }

  // Kalender der Trainingstage (T7): umschalten, ein Tag führt an seinen Abend in der Liste. Auch bei „Alles“ nur so
  // breit, wie Platz ist; ältere Wochen über „früher“, am Telefon wie am Desktop
  const calendarFits = `(() => { const s = $("[data-day], [data-week]")?.closest(".overflow-x-auto")
    return s ? { scroll: s.scrollWidth, client: s.clientWidth, weeks: $$("[data-week]").length,
      earlier: $("[data-calendar-earlier]")?.disabled === false } : null })()`
  type Fits = { scroll: number; client: number; weeks: number; earlier: boolean } | null
  await page.viewport(390, 844)
  await page.goto(`${BASE}/progress?range=all`)
  await page.click(
    `$$('[aria-label="Umfang zeigen als"] button').find((b) => txt(b) === "Kalender")`,
    { settle: 400 }
  )
  const phoneFits = await page.ev<Fits>(calendarFits)
  await page.viewport(1440, 1400)
  await page.goto(`${BASE}/progress?range=all`)
  await page.click(
    `$$('[aria-label="Umfang zeigen als"] button').find((b) => txt(b) === "Kalender")`,
    {
      settle: 400,
    }
  )
  const desktopFits = await page.ev<Fits>(calendarFits)
  check(
    "Kalender bei „Alles“: so breit, wie Platz ist, ohne seitliches Scrollen, ältere Wochen über „früher“",
    [phoneFits, desktopFits].every(
      (f) => !!f && f.scroll <= f.client + 1 && f.weeks >= 13 && f.earlier
    ) && desktopFits!.weeks > phoneFits!.weeks,
    { phone: phoneFits, desktop: desktopFits }
  )
  const day = await page.ev<{
    key: string
    label: string
    right: number
    box: number
  } | null>(`(() => {
    const days = $$("[data-day]"); const last = days.at(-1); if (!last) return null
    const r = last.getBoundingClientRect(), box = last.closest(".overflow-x-auto").getBoundingClientRect()
    return { key: last.dataset.day, label: last.getAttribute("aria-label"), right: r.right, box: box.right }
  })()`)
  check(
    "Kalender: Trainingstage mit Namen, die jüngsten anfangs im Bild",
    !!day && /\d+ Schuss/.test(day.label) && day.right <= day.box + 1,
    day ?? "keine Trainingstage"
  )
  if (day) {
    await page.click(`$('[data-day="${day.key}"]')`, { settle: 600 })
    await page.waitFor(`location.pathname === "/cards"`, 10_000)
    await page.wait(500)
    check(
      "Kalender: ein Tag öffnet die Liste an diesem Abend, markiert",
      // markiert ist nur der Abend, keine Wahl aus dem Verlauf
      await page.ev<boolean>(`location.hash === "#${day.key}" && !location.search.includes("pick=") &&
        $$('[data-marked]').length > 0 &&
        $$('[data-marked]').every((el) => el.closest("tbody")?.id === ${JSON.stringify(day.key)})`),
      await page.ev<string>(`location.pathname + location.search + location.hash`)
    )
    await page.goto(`${BASE}/progress`)
  }

  // Kalender blätterbar: in den letzten 90 Tagen zeigt „früher“ ältere Trainingstage; ein solcher Tag führt in die
  // Liste ohne Zeitraum an seinen Abend
  await page.click(
    `$$('[aria-label="Umfang zeigen als"] button').find((b) => txt(b) === "Kalender")`,
    { settle: 300 }
  )
  const shownWindow = `({ window: $("[data-calendar-window]")?.dataset.calendarWindow ?? "",
    days: $$("[data-day]").map((d) => d.dataset.day),
    earlier: $("[data-calendar-earlier]")?.disabled === false,
    later: $("[data-calendar-later]")?.disabled === false })`
  type Shown = { window: string; days: string[]; earlier: boolean; later: boolean }
  const initial = await page.ev<Shown>(shownWindow)
  let older = initial
  for (let i = 0; i < 8 && older.earlier; i++) {
    await page.click(`$("[data-calendar-earlier]")`, { settle: 200 })
    older = await page.ev<Shown>(shownWindow)
    if (older.days.length) break
  }
  const [from] = initial.window.split("..")
  const [olderFrom, olderTo] = older.window.split("..")
  check(
    "Kalender: anfangs bis heute, „früher“ zeigt ältere Trainingstage im Fenster davor, „später“ geht wieder",
    !initial.later &&
      initial.earlier &&
      olderTo < from &&
      older.later &&
      older.days.length > 0 &&
      older.days.every((d) => d >= olderFrom && d <= olderTo),
    { initial: initial.window, older: older.window, days: older.days.length }
  )
  const oldDay = older.days.at(-1)
  if (oldDay) {
    await page.click(`$('[data-day="${oldDay}"]')`, { settle: 600 })
    await page.waitFor(`location.pathname === "/cards"`, 10_000)
    await page.wait(500)
    check(
      "Kalender: ein älterer Tag öffnet die Liste ohne Zeitraum an diesem Abend",
      await page.ev<boolean>(`location.hash === "#${oldDay}" && !location.search.includes("range=") &&
        $$('[data-marked]').length > 0`),
      await page.ev<string>(`location.pathname + location.search + location.hash`)
    )
    await page.goto(`${BASE}/progress`)
  }

  // Blatt „Filter“: nicht übernommene freie Tage gelten beim nächsten Öffnen nicht
  const dates = `$$('[data-period-picker] input[type="date"]')`
  const setDate = (i: number, value: string) =>
    page.ev(`(() => { const input = ${dates}[${i}]
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, ${JSON.stringify(value)})
      input.dispatchEvent(new Event("input", { bubbles: true })) })()`)
  const picker = `$("[data-period-picker]").closest("dialog")`
  await page.click(`$("[data-period-chip]")`, { settle: 300 })
  await page.click(`$$("[data-period-picker] label").find((l) => txt(l).startsWith("Frei"))`, {
    settle: 150,
  })
  await setDate(0, "2026-07-01")
  await setDate(1, "2026-07-31")
  await page.wait(100)
  await page.click(`button("Übernehmen", ${picker})`, { settle: 300 })
  await page.waitFor(`location.search.includes("2026-07-31")`, 10_000)
  await page.wait(500)
  await page.click(`$("[data-period-chip]")`, { settle: 300 })
  await setDate(1, "2026-07-15")
  await page.wait(100)
  await page.click(`button("Schließen", ${picker})`, { settle: 300 })
  await page.click(`$("[data-period-chip]")`, { settle: 300 })
  const kept = await page.ev<string>(`${dates}[1]?.value ?? ""`)
  check(
    "Blatt „Filter“: nicht übernommene freie Tage gelten beim nächsten Öffnen nicht",
    kept === "2026-07-31",
    kept
  )
  await page.click(`button("Schließen", ${picker})`, { settle: 200 })

  // gemerkter Zeitraum: übernommen war eben 01.07. bis 31.07.2026. Ohne eigene Abfrage öffnet der
  // Fortschritt darin, mit eigener wie verlangt. Danach vergessen, damit die übrigen Prüfungen die Vorgabe sehen
  const chip = `txt($("[data-period-chip]"))`
  await page.goto(`${BASE}/progress`)
  const remembered = await page.ev<string>(chip)
  await page.goto(`${BASE}/progress?range=all`)
  const explicit = await page.ev<string>(chip)
  await page.ev(`document.cookie = "spiegel-period=; path=/; max-age=0"`)
  await page.goto(`${BASE}/progress`)
  const fresh = await page.ev<string>(chip)
  check(
    "Fortschritt: der übernommene Zeitraum gilt beim nächsten Öffnen ohne Abfrage, ein Link mit Zeitraum wie verlangt",
    remembered.startsWith("01.07.2026") &&
      explicit.startsWith("Alles") &&
      fresh.startsWith("Letzte 90 Tage"),
    { remembered, explicit, fresh }
  )
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * Einschießen (Probe vor einer Wertung desselben Abends): Die Liste nennt es beim Wort, seine Zahlen stehen leise, der
 * Abstand sagt den Grund; ein Training ganz im Probe-Modus trägt nur „Probe“. Der Fortschritt zählt es ohne den
 * Schalter nicht, der Kopf sagt es mit „?“, der Schalter im Blatt „Filter“ schreibt `warmup=1` und zählt es mit. Eine
 * alte Adresse mit `sighters` öffnet mit der Vorgabe. Braucht die Demo-Daten (`seed:own --demo`).
 */
async function warmup(page: Page) {
  const missingData =
    "Demo-Daten ohne Einschießen bzw. ohne Training im Probe-Modus; vorher seed:own --demo"
  for (const width of [390, 360]) {
    await page.viewport(width, 844)
    await page.goto(`${BASE}/cards`)
    const list = await page.ev<{
      warm: boolean
      quiet: boolean
      reason: string
      probe: boolean
    }>(`(() => {
      const row = $$("[data-card-row]").find((r) => $("[data-warmup-word]", r))
      const cells = row ? ["[data-rings]", "[data-decimal]", "[data-mean]"].map((c) => $(c, row)) : []
      const probe = $$("[data-card-row]").some((r) => $('[data-kind="probe"]', r) && !$("[data-warmup-word]", r))
      return { warm: !!row,
        quiet: cells.length === 3 && cells.every((c) => c && c.classList.contains("text-muted-foreground")),
        reason: row ? ($("[data-delta] [title]", row)?.getAttribute("title") ?? "") : "", probe }
    })()`)
    check(
      `${width} px: Scheiben nennen das Einschießen, Zahlen leise, Abstand mit Grund, ein Training im Probe-Modus ohne das Wort`,
      list.warm && list.quiet && list.reason.includes("Einschießen zählt nicht") && list.probe,
      list.warm && list.probe ? list : missingData
    )
    // die Seite kann stillstehen, während eine Tabelle in ihrer Karte seitlich überläuft
    const wide = await page.ev<string[]>(`$$("[data-month]").flatMap((month) => {
      const card = $("table", month)?.parentElement
      return card && card.scrollWidth > card.clientWidth + 1
        ? [month.dataset.month + " " + card.scrollWidth + " > " + card.clientWidth] : []
    })`)
    check(
      `${width} px: /cards jede Tabelle passt in ihre Karte`,
      wide.length === 0,
      wide.join(" | ")
    )
  }
  record(
    await noSideScroll(page, {
      minFieldPx: 16,
      base: BASE,
      paths: ["/cards"],
      widths: [390, 360],
    })
  )

  await page.viewport(390, 844)
  // je Scheibe ausdrücklich: Ab 60 Scheiben zeigt der Verlauf ohne Wahl je Monat, ohne einen Punkt je Scheibe
  await page.goto(`${BASE}/progress?range=all&view=cards`)
  const count = `txt($("[data-period-count]"))`
  const points = `$$("[data-card-point]").length`
  const before = { head: await page.ev<string>(count), points: await page.ev<number>(points) }
  const help = await page.ev<boolean>(`!!$('[data-help="einschiessen"]')`)
  if (help) await page.click(`$('[data-help="einschiessen"]')`, { settle: 400 })
  const sheet = help ? await page.ev<string>(`txt($("dialog[open] h2"))`) : ""
  if (help) await page.key("Escape")
  check(
    "Fortschritt „Alles“: der Kopf nennt das Einschießen, das „?“ öffnet „Einschießen“",
    before.head.includes("Einschießen nicht gezählt") && sheet === "Einschießen",
    { ...before, sheet }
  )
  const picker = `$("[data-period-picker]").closest("dialog")`
  const box = `$$("[data-period-picker] label").find((l) => txt(l).startsWith("Einschießen mitzählen"))`
  await page.click(`$("[data-period-chip]")`, { settle: 300 })
  const off = await page.ev<boolean | null>(`${box}?.querySelector("input")?.checked ?? null`)
  await page.click(box, { settle: 150 })
  await page.click(`button("Übernehmen", ${picker})`, { settle: 300 })
  await page.waitFor(`location.search.includes("warmup=1")`, 10_000)
  await page.waitFor(`!${count}.includes("Einschießen")`, 10_000)
  const on = {
    chip: await page.ev<string>(`txt($("[data-period-chip]"))`),
    head: await page.ev<string>(count),
    points: await page.ev<number>(points),
  }
  check(
    "Blatt „Filter“: „Einschießen mitzählen“ aus, angehakt schreibt die Adresse warmup=1, der Chip sagt „mit Einschießen“, mehr Punkte",
    off === false &&
      on.chip.endsWith("mit Einschießen") &&
      !on.head.includes("Einschießen") &&
      on.points > before.points,
    { off, ...on, before: before.points }
  )
  await page.click(`$("[data-period-chip]")`, { settle: 300 })
  await page.click(box, { settle: 150 })
  await page.click(`button("Übernehmen", ${picker})`, { settle: 300 })
  await page.waitFor(`!location.search.includes("warmup=1")`, 10_000)
  record(
    await noSideScroll(page, {
      minFieldPx: 16,
      base: BASE,
      paths: ["/progress?range=all"],
      widths: [390, 360],
    })
  )

  const errors = page.errors.length
  await page.goto(`${BASE}/progress?sighters=0`)
  const old = await page.ev<string>(`txt($("[data-period-chip]"))`)
  check(
    "eine alte Adresse mit sighters=0 lädt ohne Fehler, Einschießen zählt nicht",
    !old.includes("mit Einschießen") && page.errors.length === errors,
    old
  )
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * Das Trefferbild über den Zeitraum (L9) und die Reiter Präzision und Lage: Umschalten schreibt `show=target`, Zurück
 * stellt den Verlauf her; Satz, Legende und Grundlage ohne Fachbegriffe; die Form als Ellipse; ein Punkt der Lage über
 * Zeit wählt die Scheibe der Ablesung; am Telefon kein seitliches Scrollen und über dem Bild höchstens zwei Zeilen
 * Bedienung. Ob die Daten Treffer in Ringfarbe, Treffer in Dichtefarbe oder nur Umrisse ergeben, steht im Detail.
 */
async function periodPattern(page: Page) {
  const show = (label: string) =>
    `$$('[role="radiogroup"][aria-label="Hauptbild"] [role="radio"]').find((b) => txt(b) === ${JSON.stringify(label)})`
  await page.viewport(1440, 1400)
  // Zeitraum und Darstellung ausdrücklich: Ohne Abfrage gälte der Zeitraum, den eine frühere Prüfung gemerkt hat, und ab
  // 60 Scheiben zeigt der Verlauf je Monat, ohne die Punkte je Scheibe, an denen die Prüfung von Zurück ihn erkennt
  await page.goto(`${BASE}/progress?range=all&view=cards`)
  await page.click(show("Trefferbild"), { settle: 300 })
  const drawn = await page.waitFor(`$("[data-pattern-target]")`, 15_000)
  const state = await page.ev<{ search: string; kind: string | null; nav: string }>(`({
    search: location.search,
    kind: $("[data-pattern-target]")?.dataset.patternTarget ?? null,
    nav: txt($('nav[aria-label="Abschnitte"] a, nav[aria-label="Abschnitte"] button')),
  })`)
  check(
    "Trefferbild: Umschalten schreibt show=target und zeigt das Bild",
    drawn && state.search.includes("show=target") && state.nav === "Trefferbild",
    state
  )
  const words = await page.ev<{ sentence: string; basis: string; jargon: string | null }>(`({
    sentence: txt($("[data-pattern-sentence]")),
    basis: txt($("[data-pattern-basis]")),
    jargon: ${jargonIn("[data-pattern-panel]")},
  })`)
  check(
    `Trefferbild: Satz, Legende und Grundlage stehen da, keine Fachbegriffe (${state.kind === "outlines" ? "nur Umrisse" : state.kind === "shots" ? "Treffer in Dichtefarbe" : "Treffer in Ringfarbe"})`,
    words.sentence.length > 0 && words.basis.startsWith("Über ") && words.jargon === null,
    words
  )
  await page.ev(`history.back()`)
  const back = await page.waitFor(
    `!location.search.includes("show=target") && !$("[data-pattern-panel]") && $$("[data-card-point]").length > 0`,
    10_000
  )
  check("Trefferbild: Zurück stellt den Verlauf her", back, await page.ev(`location.search`))

  // Umrisse statt Dichte, auf einer frisch geladenen Seite (nach der Prüfung von Zurück): von 50 bis 3.000 Schuss ein
  // Knopf, die Wahl bleibt im Gerät, auch nach dem Neuladen
  const outlinesButton = `$('button[aria-label="Umrisse statt Treffer zeigen"]')`
  if (state.kind === "outlines") {
    await page.goto(`${BASE}/progress${state.search}`)
    await page.waitFor(`$("[data-pattern-target]")`, 15_000)
    const only = await page.ev<boolean>(
      `$("[data-pattern-target]")?.dataset.patternView === "outlines" && !${outlinesButton}`
    )
    check("Trefferbild: über 3.000 Schuss nur die Umrisse, ohne Knopf", only, "")
  } else if (state.kind === "rings") {
    check("Trefferbild: Umrisse statt Dichte", false, "unter 50 Schuss, kein Knopf (nicht belegt)")
  } else {
    await page.ev(`localStorage.removeItem("spiegel-pattern-view")`)
    await page.goto(`${BASE}/progress${state.search}`)
    await page.waitFor(`!!${outlinesButton}`, 15_000)
    await page.click(outlinesButton, { settle: 200 })
    const outlined = await page.ev<{
      view: string
      lines: number
      legend: string
      pressed: string
    }>(`({
      view: $("[data-pattern-target]")?.dataset.patternView ?? "",
      lines: $$('[data-outline="pattern"]').length,
      legend: txt($('[data-pattern-legend="outlines"]')),
      pressed: ${outlinesButton}?.getAttribute("aria-pressed") ?? "",
    })`)
    check(
      "Trefferbild: der Knopf zeigt Umrisse statt Dichte, mit eigener Legende",
      outlined.view === "outlines" &&
        outlined.lines === 2 &&
        outlined.legend.startsWith("Durchgezogen") &&
        outlined.pressed === "true" &&
        !(await page.ev<boolean>(`!!$("[data-heat-legend]")`)),
      outlined
    )
    await page.goto(`${BASE}/progress${state.search}`)
    const kept = await page.waitFor(
      `$("[data-pattern-target]")?.dataset.patternView === "outlines"`,
      15_000
    )
    check(
      "Trefferbild: die Umrisse bleiben nach dem Neuladen",
      kept,
      await page.ev(`localStorage.getItem("spiegel-pattern-view")`)
    )
    await page.click(outlinesButton, { settle: 200 })
    const density = await page.ev<boolean>(
      `$("[data-pattern-target]")?.dataset.patternView === "density" && !!$("[data-heat-legend]")`
    )
    check("Trefferbild: ein zweites Tippen zeigt wieder die Dichte", density, "")
    // Farbe nie allein: die Legende sagt in Worten, was die Farbe heißt, und zeigt fünf Stufen statt eines Verlaufs
    const legend = await page.ev<{ steps: number; words: boolean }>(`({
      steps: $$("[data-heat-legend] [data-heat-step]").length,
      words: /wie oft dort getroffen/.test(txt($("[data-heat-legend]").parentElement)),
    })`)
    check(
      "Trefferbild: die Legende der Dichte nennt die Bedeutung und zeigt fünf Stufen",
      legend.steps === 5 && legend.words,
      legend
    )
    await page.ev(`localStorage.removeItem("spiegel-pattern-view")`)
  }

  // Reiter Präzision: die Form als Ellipse, sobald es ein Urteil gibt
  await page.goto(`${BASE}/progress#precision`)
  await page.waitFor(
    `$("[data-shape-ellipse]") || txt(analysis()).includes("fehlen noch Schüsse")`,
    15_000
  )
  const ellipse = await page.ev<boolean>(`!!$("[data-shape-ellipse]") && !!$("[data-shape-round]")`)
  check(
    "Reiter Präzision: die Form als Ellipse mit dem Kreis einer runden Gruppe",
    ellipse,
    ellipse ? "" : "unter 100 Schuss aus 5 Scheiben (nicht belegt)"
  )

  // Reiter Lage: ein Punkt der Zeitreihe wählt die Scheibe der Ablesung, ohne zu springen
  await page.goto(`${BASE}/progress#position`)
  const timeline = await page.waitFor(
    `$$("[data-timeline-row='x'] [data-timeline-card]").length > 1`,
    15_000
  )
  if (!timeline) {
    check(
      "Reiter Lage: ein Punkt wählt die Scheibe",
      false,
      "unter zwei Scheiben mit Lage (nicht belegt)"
    )
  } else {
    const target = await page.ev<{ id: string; x: number; y: number } | null>(`(() => {
      const readout = (${READOUT})?.dataset.cardReadout
      const row = $("[data-timeline-row='x']")
      row.scrollIntoView({ block: "center", behavior: "instant" })
      const dots = $$("[data-timeline-card]", row)
      const dot = dots.find((c) => c.dataset.timelineCard !== readout && dots.filter((d) =>
        Math.abs(d.getBoundingClientRect().left - c.getBoundingClientRect().left) < 6).length === 1)
      if (!dot) return null
      const r = dot.getBoundingClientRect()
      return { id: dot.dataset.timelineCard, x: r.left + r.width / 2, y: r.top + r.height / 2 }
    })()`)
    if (!target) {
      check(
        "Reiter Lage: ein Punkt wählt die Scheibe",
        false,
        "kein freistehender Punkt (nicht belegt)"
      )
    } else {
      const scrolled = await page.ev<number>(`scrollY`)
      await page.clickAt(target.x, target.y)
      const chosen = await page.waitFor(
        `(${READOUT})?.dataset.cardReadout === ${JSON.stringify(target.id)}`,
        5_000
      )
      const after = await page.ev<{ readout: string | null; scrollY: number }>(`({
        readout: (${READOUT})?.dataset.cardReadout ?? null,
        scrollY,
      })`)
      check(
        "Reiter Lage: ein Punkt der Zeitreihe wählt die Scheibe für die Ablesung, die Seite bleibt stehen",
        chosen && Math.abs(after.scrollY - scrolled) < 4,
        { target: target.id, ...after, before: scrolled }
      )
    }
  }

  // Telefon: kein seitliches Scrollen, höchstens zwei Zeilen Bedienung über dem Bild
  await page.viewport(390, 844)
  await page.goto(`${BASE}/progress?show=target`)
  await page.waitFor(`$("[data-pattern-target]")`, 15_000)
  const phone = await page.ev<{ overflow: number; rows: number }>(`(() => {
    const image = $("[data-pattern-target]") ?? $("[data-pattern-placeholder]")
    const top = image.getBoundingClientRect().top
    const groups = $$('[role="radiogroup"]').filter((g) => visible(g) && g.getBoundingClientRect().bottom <= top)
      .filter((g) => g.closest("[data-section='history']"))
    const rows = new Set(groups.map((g) => Math.round(g.getBoundingClientRect().top / 8)))
    return { overflow: document.documentElement.scrollWidth - innerWidth, rows: rows.size }
  })()`)
  check(
    "Trefferbild am Telefon (390 px): kein seitliches Scrollen, über dem Bild höchstens zwei Zeilen Bedienung",
    phone.overflow <= 0 && phone.rows <= 2,
    phone
  )
  await page.viewport(1440, 1400)
}

// ─────────────────────────────────────────────────────────────────────────────
// Vergleichen
// ─────────────────────────────────────────────────────────────────────────────

/** der Zustand der Seite Vergleichen: Adresse, Satz, Art des Bilds, Zeilen, Fachbegriffe, Hinweis */
const compareState = () =>
  `({
    url: location.pathname + location.search,
    sentence: txt($("[data-compare-sentence]")),
    picture: $("[data-compare-picture]")?.dataset.comparePicture ?? null,
    rows: $$("[data-compare-row]").length,
    problem: txt($("[data-compare-problem]")),
    jargon: ${jargonIn("[data-compare-body], [data-compare-controls]")},
  })`
type CompareState = {
  url: string
  sentence: string
  picture: string | null
  rows: number
  problem: string
  jargon: string | null
}
/** bis die Seite nach einer Wahl neu gerechnet ist: die Adresse passt und nichts ist mehr leise */
const compareReady = (part: string) =>
  `location.search.includes(${JSON.stringify(part)}) && !$("[data-compare-body][aria-busy]") &&
    (!!$("[data-compare-sentence]") || !!$("[data-compare-problem]"))`
/** eine Wahl im offenen Blatt, nach dem Anfang ihres Namens */
const sheetChoice = (label: string) =>
  `$$("dialog[open] label").find((l) => txt(l).startsWith(${JSON.stringify(label)}))`

/** der markierte Abschnitt der Sprungleiste */
const activeJump = `$$('nav[aria-label="Abschnitte"] [aria-current]').map(txt).join()`

/**
 * Sprungleiste auf Vergleichen (zwei Zeiträume), am Telefon und am Desktop: oben „Bild“, ein Tipp auf „Zahlen“ markiert
 * „Zahlen“ (am Desktop in einer Zeile mit dem Bild), „Bild“ führt zurück und markiert „Bild“, Scrollen zum Verlauf
 * markiert „Verlauf“
 */
async function compareJumps(page: Page): Promise<Check[]> {
  const checks: Check[] = []
  const url = await page.ev<string>(`location.pathname + location.search`)
  for (const width of [390, 1280]) {
    await page.viewport(width, width < 768 ? 844 : 900)
    await page.goto(`${BASE}${url}`)
    const top = await page.ev<string>(activeJump)
    await page.click(`$('nav[aria-label="Abschnitte"] a[href="#numbers"]')`, { settle: 400 })
    const numbers = await page.ev<string>(activeJump)
    await page.click(`$('nav[aria-label="Abschnitte"] a[href="#picture"]')`, { settle: 400 })
    const picture = await page.ev<{ active: string; top: number }>(
      `({ active: ${activeJump}, top: $("#picture").getBoundingClientRect().top })`
    )
    await page.ev(`scrollTo(0, $("#history").getBoundingClientRect().top + scrollY - 56)`)
    await page.wait(200)
    const history = await page.ev<string>(activeJump)
    checks.push({
      name: `Vergleichen ${width} px: die Sprungleiste folgt (oben Bild, Zahlen, zurück zu Bild, Verlauf)`,
      ok:
        top === "Bild" &&
        numbers === "Zahlen" &&
        picture.active === "Bild" &&
        near(picture.top, 56, 3) &&
        history === "Verlauf",
      detail: JSON.stringify({ top, numbers, picture, history }),
    })
  }
  await page.viewport(1280, 900)
  await page.goto(`${BASE}${url}`)
  return checks
}

/**
 * Zeilen der Tabelle auf Vergleichen (Gruppen), am Telefon und am Desktop: Jede Zeile ist ein Knopf, der darunter ihr
 * Feld aufklappt. Ein Tipp öffnet und schließt, Enter und Leertaste ebenso; der Knopf zeigt über `aria-controls` auf
 * das Feld, offen steht darin die Grundlage je Seite und das „?“ der Kennzahl. Die Seite springt dabei nicht
 */
async function compareRows(page: Page): Promise<Check[]> {
  const checks: Check[] = []
  const url = await page.ev<string>(`location.pathname + location.search`)
  const row = `$$("[data-compare-row] > button[aria-expanded]").find(visible)`
  const state = `(() => {
    const b = ${row}; if (!b) return null
    const field = document.getElementById(b.getAttribute("aria-controls") ?? "")
    return { key: b.parentElement.dataset.compareRow, expanded: b.getAttribute("aria-expanded"),
      open: !!field && !field.hidden && field.getBoundingClientRect().height > 0,
      text: field ? txt(field) : null, help: !!field?.querySelector("[data-help]"),
      inside: !!field && b.parentElement.contains(field), y: Math.round(scrollY),
      top: Math.round(b.getBoundingClientRect().top) }
  })()`
  type RowState = {
    key: string
    expanded: string
    open: boolean
    text: string | null
    help: boolean
    inside: boolean
    y: number
    top: number
  }
  for (const width of [390, 1280]) {
    await page.viewport(width, width < 768 ? 844 : 900)
    await page.goto(`${BASE}${url}`)
    await page.ev(`${row}?.scrollIntoView({ block: "center", behavior: "instant" })`)
    await page.wait(150)
    const closed = await page.ev<RowState | null>(state)
    if (!closed) {
      checks.push({
        name: `Vergleichen ${width} px: Zeilen der Tabelle klappen auf`,
        ok: false,
        detail: "keine Zeile mit Knopf",
      })
      continue
    }
    await page.click(row, { scroll: false, settle: 200 })
    const tapped = await page.ev<RowState | null>(state)
    await page.click(row, { scroll: false, settle: 200 })
    const tappedBack = await page.ev<RowState | null>(state)
    await page.ev(`${row}.focus()`)
    await page.key("Enter")
    await page.wait(150)
    const enter = await page.ev<RowState | null>(state)
    await page.key(" ")
    await page.wait(150)
    const space = await page.ev<RowState | null>(state)
    checks.push({
      name: `Vergleichen ${width} px: eine Zeile klappt auf Tipp, Enter und Leertaste auf und zu, mit Grundlage je Seite und „?“`,
      ok:
        closed.expanded === "false" &&
        !closed.open &&
        closed.inside &&
        tapped?.expanded === "true" &&
        tapped.open &&
        tapped.help &&
        /^[^:·]+: (\d+ von \d+ Scheiben|\d+ Scheiben?|keine Scheibe mit Wert) · /.test(
          tapped.text ?? ""
        ) &&
        // die Zeile bleibt, wo sie war: Aufklappen schiebt nur, was darunter steht
        near(tapped.top, closed.top, 2) &&
        tappedBack?.expanded === "false" &&
        !tappedBack.open &&
        enter?.expanded === "true" &&
        enter.open &&
        space?.expanded === "false" &&
        !space.open,
      detail: JSON.stringify({ closed, tapped, tappedBack, enter, space }),
    })
  }
  await page.viewport(1280, 900)
  await page.goto(`${BASE}${url}`)
  return checks
}

/**
 * Verlauf zweier Zeiträume über die Zeit seit ihrem Beginn: unter der Achse die Monate beider, das Lineal liest eine
 * Scheibe von B ab und nennt ihre Seite, die Kennzahl wechselt in der Adresse, und der Verlauf bleibt an seiner Stelle.
 * Danach wieder die Adresse von vorher
 */
async function compareTrend(page: Page) {
  const before = await page.ev<string>(`location.pathname + location.search`)
  await page.ev(
    `$("[data-compare-history]").scrollIntoView({ block: "center", behavior: "instant" })`
  )
  await page.wait(100)
  const pointB = await page.ev<{
    x: number
    y: number
    rows: string
    second: string
  } | null>(`(() => {
    const g = $("[data-compare-history] [data-compare-point]")
    if (!g) return null
    // der Punkt von B ist ein Quadrat (rect), davor höchstens der Ring eines Wettkampfs
    const r = g.querySelector(":scope > :last-child").getBoundingClientRect()
    return {
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
      rows: $$("[data-compare-history] [data-month-row]").map((row) => row.dataset.monthRow).join(""),
      second: $$("[data-compare-history] [data-side-legend] > span").map(txt)[1] ?? "",
    }
  })()`)
  if (pointB) {
    await page.clickAt(pointB.x, pointB.y)
    await page.wait(300)
    const read = await page.ev<string>(`txt($("[data-compare-history] [data-readout]"))`)
    check(
      "Zwei Zeiträume: Monate beider Zeiträume unter der Achse, das Lineal liest eine Scheibe von B ab",
      pointB.rows === "ab" && pointB.second.length > 0 && read.startsWith(`${pointB.second} · `),
      { rows: pointB.rows, second: pointB.second, read }
    )
  } else check("Zwei Zeiträume: Verlauf mit Punkten von B", false, "keine Punkte von B")
  const top = await page.ev<number>(`$("[data-compare-history]").getBoundingClientRect().top`)
  await page.click(`$$("[data-compare-history] [role=radio]").find((b) => txt(b) === "Streuung")`, {
    scroll: false,
    settle: 300,
  })
  await page.waitFor(`location.search.includes("metric=sigma")`, 15_000)
  await page.wait(300)
  const switched = await page.ev<{ search: string; checked: string; top: number }>(`({
    search: location.search,
    checked: txt($$("[data-compare-history] [role=radio]").find((b) => b.getAttribute("aria-checked") === "true")),
    top: $("[data-compare-history]").getBoundingClientRect().top,
  })`)
  check(
    "Zwei Zeiträume: die Kennzahl wechselt in der Adresse, der Verlauf bleibt an seiner Stelle",
    switched.search.includes("metric=sigma") &&
      switched.checked === "Streuung" &&
      Math.abs(switched.top - top) <= 2,
    { ...switched, before: top }
  )
  await page.goto(`${BASE}${before}`)
}

/**
 * Seite Vergleichen: der Umschalter und der Weg aus dem Fortschritt, zwei Zeiträume mit Bild, Lupe, Tabelle, Verlauf und
 * Zahlen, das Blatt für B, eine alte Adresse mit `compare=`, Wettkampf und Training, zwei Scheiben von der Seite einer Scheibe mit dem Blatt
 * der Scheiben, und jedes Thema der Hilfe der Seite hat ein „?“.
 */
async function compare(page: Page, href: string) {
  const shown = new Set<string>()
  const collect = async () => {
    for (const id of await page.ev<string[]>(`$$("[data-help]").map((el) => el.dataset.help)`))
      shown.add(id)
  }
  await page.viewport(1280, 900)
  await page.goto(`${BASE}/progress`)
  const toCompare = await page.ev<string | null>(
    `$$("nav[aria-label='Fortschritt'] a").find((a) => txt(a) === "Vergleichen")?.getAttribute("href") ?? null`
  )
  check(
    "Fortschritt: Umschalter „Zeitraum · Vergleichen“ führt auf die Seite",
    !!toCompare?.startsWith("/compare"),
    toCompare ?? "kein Umschalter"
  )
  const link = await page.ev<string | null>(
    `$("[data-compare-link]")?.getAttribute("href") ?? null`
  )
  check(
    "Fortschritt: „Genauer vergleichen“ führt auf die Seite Vergleichen",
    !!link?.startsWith("/compare"),
    link ?? "kein Link"
  )
  if (link) {
    await page.click(`$("[data-compare-link]")`, { settle: 800 })
    await page.waitFor(`!!$("[data-compare-sentence]") || !!$("[data-compare-problem]")`, 15_000)
  } else await page.goto(`${BASE}/compare`)
  const periods = await page.ev<CompareState>(compareState())
  check(
    "Zwei Zeiträume: Satz, Bild, alle Zahlen in einer Tabelle, keine Fachbegriffe",
    periods.url.startsWith("/compare") &&
      periods.sentence.length > 0 &&
      (periods.picture === "outlines" || periods.picture === "dots") &&
      periods.rows >= 7 &&
      periods.jargon === null,
    periods
  )
  await collect()
  const trend = await page.ev<{
    sections: string
    legend: string[]
    a: number
    b: number
    table: boolean
    tiles: number
  }>(`({
    sections: $$('nav[aria-label="Abschnitte"] a').map(txt).join(" · "),
    legend: $$("[data-compare-history] [data-side-legend] > span").map(txt),
    a: $$("[data-compare-history] [data-card-point]").length,
    b: $$("[data-compare-history] [data-compare-point]").length,
    table: !!$('[data-section="numbers"] [data-compare-table]'),
    tiles: $$("[data-period-tile]").length,
  })`)
  check(
    "Zwei Zeiträume: Sprungleiste „Bild · Zahlen · Verlauf“, Verlauf mit beiden Zeiträumen, jede Zahl einmal in der Tabelle",
    trend.sections === "Bild · Zahlen · Verlauf" &&
      trend.legend.length === 2 &&
      trend.a > 0 &&
      trend.b > 0 &&
      trend.table &&
      trend.tiles === 0,
    trend
  )
  // Farbe nie allein: A rund, B eckig, in der Legende des Verlaufs und als Punkte von B
  const shapes = await page.ev<{ a: string; b: string; rects: number; circles: number }>(`({
    a: getComputedStyle($('[data-compare-history] [data-side-mark="a"]')).borderRadius,
    b: getComputedStyle($('[data-compare-history] [data-side-mark="b"]')).borderRadius,
    rects: $$("[data-compare-history] [data-compare-point] > rect").length,
    circles: $$("[data-compare-history] [data-compare-point] > circle:not([data-competition])").length,
  })`)
  check(
    "Zwei Zeiträume: A rund, B eckig, in der Legende und als Punkte im Verlauf",
    shapes.a !== shapes.b && parseFloat(shapes.b) < 4 && shapes.rects > 0 && shapes.circles === 0,
    shapes
  )
  await compareTrend(page)
  record(await compareJumps(page))
  record(await compareRows(page))
  const before = await page.ev<string | null>(
    `$("[data-compare-picture]")?.getAttribute("viewBox") ?? null`
  )
  const pressed = await page.ev<string | null>(
    `$('[aria-label="Auf Gruppe zoomen"]')?.getAttribute("aria-pressed") ?? null`
  )
  await page.click(`$('[aria-label="Auf Gruppe zoomen"]')`, { settle: 200 })
  const zoomed = await page.waitFor(
    `$("[data-compare-picture]")?.getAttribute("viewBox") !== ${JSON.stringify(before)}`,
    5_000
  )
  check(
    "Bild: öffnet auf der Gruppe, die Lupe zeigt die ganze Scheibe",
    pressed === "true" && zoomed,
    {
      before,
      pressed,
    }
  )
  const switcher = await page.ev<string>(
    `txt($("nav[aria-label='Fortschritt'] [aria-current=page]"))`
  )
  check(
    "Umschalter oben: „Vergleichen“ ist die gezeigte Seite",
    switcher === "Vergleichen",
    switcher
  )

  await page.click(`$('[data-compare-chip="b"]')`, { settle: 300 })
  const sheet = await page.ev<string>(`txt($("dialog[open] h2, dialog[open] [id]"))`)
  await page.click(sheetChoice("Letzte 30 Tage"), { settle: 100 })
  await page.click(`button("Übernehmen", $("dialog[open]"))`, { settle: 300 })
  const thirty = await page.waitFor(compareReady("b=30d"), 15_000)
  check("Blatt Zeitraum B: „Letzte 30 Tage“ übernehmen schreibt b=30d", thirty, sheet)

  await page.goto(`${BASE}/progress?compare=previous`)
  const legacy = await page.ev<string>(`location.pathname`)
  check(
    "Eine alte Adresse mit compare= führt auf die Seite Vergleichen",
    legacy === "/compare",
    legacy
  )

  await page.goto(`${BASE}/compare?type=kind`)
  const kind = await page.ev<CompareState>(compareState())
  const withData = kind.rows >= 7 && kind.sentence.length > 0
  check(
    `Wettkampf und Training: Satz und Zeilen oder der Hinweis ohne Wettkampf${withData ? "" : " (ohne Wettkampf in den Daten: nicht belegt)"}`,
    (withData || /keinen Wettkampf|kein Training/.test(kind.sentence)) && kind.jargon === null,
    kind
  )
  await collect()

  await page.goto(`${BASE}${href}`)
  const previous = await page.ev<string | null>(
    `$("[data-compare-previous] a")?.getAttribute("href") ?? null`
  )
  check(
    "Seite einer Scheibe: „Mit der Scheibe davor vergleichen“",
    !!previous?.startsWith("/compare?type=cards"),
    previous ?? "kein Link"
  )
  if (previous) {
    await page.click(`$("[data-compare-previous] a")`, { settle: 800 })
    await page.waitFor(`!!$("[data-compare-sentence]") || !!$("[data-compare-problem]")`, 15_000)
    const cards = await page.ev<CompareState>(compareState())
    const expandable = await page.ev<number>(
      `$$("[data-compare-row] button[aria-expanded]").length`
    )
    check(
      "Zwei Scheiben: Punkte, alle Zahlen in einer Tabelle, keine Fachbegriffe, keine Zeile klappt auf",
      cards.picture === "dots" && cards.rows >= 7 && cards.jargon === null && expandable === 0,
      { ...cards, expandable }
    )
    await collect()
    const head = await page.ev<{ scoring: string; family: boolean; families: number }>(`({
      scoring: txt($("[data-compare-actions]")),
      family: !!$('[data-compare-controls] [role="radiogroup"][aria-label="Familie"]'),
      families: $$('[data-compare-controls] [role="radiogroup"][aria-label="Familie"] [role="radio"]').length,
    })`)
    check(
      "Zwei Scheiben: die Wertung steht da, die Familie ist wählbar (bei mehr als einer)",
      /In (Zehnteln|ganzen Ringen)/.test(head.scoring) && (head.family || head.families === 0),
      head
    )
    await page.click(`$('[data-compare-chip="a"]')`, { settle: 300 })
    const first = await page.ev<{ radios: number; more: boolean }>(`({
      radios: $$("dialog[open] input[type=radio]").length,
      more: !!button("Mehr zeigen", $("dialog[open]")),
    })`)
    if (first.more) await page.click(`button("Mehr zeigen", $("dialog[open]"))`, { settle: 150 })
    const after = await page.ev<number>(`$$("dialog[open] input[type=radio]").length`)
    check(
      "Blatt Scheibe A: höchstens 30 auf einmal, „Mehr zeigen“ lädt nach",
      first.radios <= 30 && (!first.more || after > first.radios),
      { ...first, after }
    )
    const before = cards.url
    await page.click(`$$("dialog[open] input[type=radio]:not(:checked):not(:disabled)")[1]`, {
      settle: 300,
    })
    const chosen = await page.waitFor(
      `location.search !== ${JSON.stringify(before.slice(before.indexOf("?")))} && !$("[data-compare-body][aria-busy]")`,
      15_000
    )
    check("Blatt Scheibe A: eine Wahl ändert die Adresse", chosen)
  }

  const missing = COMPARE_TOPICS.filter((id) => !shown.has(id))
  check("Vergleichen: jedes Thema der Hilfe hat ein „?“", missing.length === 0, missing.join(", "))
}

/** fehlt ein Zustand in den Daten, ist das ein FAIL: Die Demo-Scheiben in jeder Detailtiefe bringt `seed:own --demo` */
const NOT_SHOWN = "nicht belegt: vorher seed:own --demo"

/** was die Seite einer Scheibe ohne Einzelschüsse zeigt */
interface LevelState {
  href: string
  level: string | null
  reason: string
  missing: string
  center: boolean
  centerNote: string
  sumSeries: boolean
  /** Kacheln der Serien (aus Summen oder Schüssen), davon mit Platzhalter, davon mit Zeichen der Mitte */
  seriesTiles: number
  seriesPlaceholders: number
  seriesCenters: number
  result: string
  meta: string
  shotTable: boolean
  compare: boolean
  /** der Satz an der Stelle der Serien, wenn es keine gibt */
  seriesMissing: string
  shotsMissing: string
  /** das Gerüst: Abschnitte in Folge, Leiste, Box des Ergebnisses, Serien unter der Scheibe, Reiter der Analyse */
  frame: string
}

/** das Gerüst der Seite einer Scheibe als Text, zum Vergleich zwischen den Detailtiefen */
const FRAME = `[
  $$("[data-section]").map((el) => el.dataset.section).join(","),
  !!$('nav[aria-label="Abschnitte"]'),
  !!$("[data-result-box]"),
  !!$('[data-section="target"] #series'),
  $$('section[aria-label="Analyse"] [role="radiogroup"] [role="radio"]').map(txt).join(","),
].join(" | ")`

/**
 * Detailtiefen: Herkunft leise in Liste und Kopf, „–“ mit Grund, Filter nach Herkunft, die Seite einer Scheibe aus
 * Serien-Summen, aus einem Gesamtergebnis mit Trefferlage und einer wartenden vom Ausdruck, Schüsse ohne Zehntel, die
 * Grundlage im Fortschritt, im Trefferbild und auf Start, Vergleichen mit einer Scheibe aus Summen. Ohne feste Zahlen;
 * die Demo-Scheiben legt `seed:own --demo` an (`demoEnteredSeeds`).
 */
async function detailLevels(page: Page, href: string) {
  await page.viewport(1280, 900)
  await page.goto(`${BASE}/cards`)
  const words = await page.ev<{ words: string[]; measured: boolean }>(`({
    // ohne die weichen Trennstellen, die das Wort in der schmalen Spalte umbrechen lassen
    words: $$("[data-provenance-word]").map((el) => txt(el).replace(/\\u00ad/g, "")),
    measured: /gemessen/.test(txt($("main"))),
  })`)
  check(
    `Liste: Herkunft leise nur bei eingetragen und vom Ausdruck, nie gemessen${words.words.length ? "" : ` (${NOT_SHOWN})`}`,
    words.words.length > 0 &&
      words.words.every((w) => w === "eingetragen" || w === "vom Ausdruck") &&
      !words.measured,
    words
  )

  const hrefs: string[] = []
  const crossSeen: number[] = []
  for (const provenance of ["entered", "printout"]) {
    await page.viewport(1280, 900)
    await page.goto(`${BASE}/cards?provenance=${provenance}`)
    const dashes = await page.ev<{ cells: number; bad: string[]; links: string[] }>(`(() => {
      const cells = $$("main td").filter((td) => txt(td).startsWith("–"))
      return {
        cells: cells.length,
        bad: cells.filter((td) => !td.querySelector("[title]")?.getAttribute("title") || !td.querySelector(".sr-only"))
          .map((td) => td.closest("tr")?.dataset.cardRow ?? "?"),
        links: [...new Set($$('a[href^="/cards/c"]').map((a) => a.getAttribute("href")))],
      }
    })()`)
    hrefs.push(...dashes.links)
    const minis = await page.ev<{
      rows: number
      without: string[]
      placeholders: number
      crosses: number
    }>(`({
      rows: $$("main tr[data-card-row]").length,
      without: $$("main tr[data-card-row]").filter((tr) => !tr.querySelector("svg")).map((tr) => tr.dataset.cardRow),
      placeholders: $$("main tr[data-card-row] [data-mini-placeholder]").length,
      crosses: $$("main tr[data-card-row] [data-summary-center]").length,
    })`)
    crossSeen.push(minis.crosses)
    check(
      `Liste ${provenance}: jede Zeile hat eine kleine Scheibe, ohne Lagen der Platzhalter${minis.placeholders ? "" : ` (${NOT_SHOWN})`}`,
      minis.rows > 0 && minis.without.length === 0 && minis.placeholders > 0,
      minis
    )
    check(
      `Liste ${provenance}: jede „–“ mit Grund als Tooltip und für Screenreader${dashes.cells ? "" : ` (${NOT_SHOWN})`}`,
      dashes.cells > 0 && dashes.bad.length === 0,
      dashes
    )
    record(
      await noSideScroll(page, {
        minFieldPx: 16,
        base: BASE,
        paths: [`/cards?provenance=${provenance}`],
        widths: [375],
      })
    )
  }

  check(
    // wie die kleinen Scheiben gemessener Scheiben ohne Schwerpunkt: auch eine Trefferlage als Summe zeigt dort keine Mitte
    `Liste: kein Platzhalter zeigt eine Mitte, auch nicht mit Trefferlage als Summe${crossSeen.length ? "" : ` (${NOT_SHOWN})`}`,
    crossSeen.length > 0 && crossSeen.every((n) => n === 0),
    crossSeen
  )

  // das Blatt „Filter“: die Gruppe „Herkunft“, „Eingetragen“ schreibt die Adresse
  await page.viewport(1280, 900)
  await page.goto(`${BASE}/cards`)
  await page.click(`$("[data-list-chip]")`, { settle: 400 })
  const group = await page.ev<boolean>(
    `!!$('dialog[open] [role="radiogroup"][aria-label="Herkunft"]')`
  )
  if (group)
    await page.click(
      `$$('dialog[open] [role="radiogroup"][aria-label="Herkunft"] button').find((b) => txt(b) === "Eingetragen")`,
      { settle: 400 }
    )
  const filtered = group && (await page.waitFor(`location.search.includes("provenance=entered")`))
  check(
    `Blatt „Filter“: Gruppe „Herkunft“, „Eingetragen“ schreibt provenance=entered${group ? "" : ` (${NOT_SHOWN})`}`,
    filtered,
    await page.ev(`location.search`)
  )
  await page.key("Escape")

  // jede Scheibe aus beiden Listen: was die Seite ohne Einzelschüsse zeigt
  const states: LevelState[] = []
  for (const link of [...new Set(hrefs)]) {
    await page.goto(`${BASE}${link}`)
    states.push({
      ...(await page.ev<Omit<LevelState, "href">>(`({
        level: $("[data-card-summary]")?.dataset.cardSummary ?? null,
        reason: txt($$("[data-summary-reason]").find((el) => visible(el))),
        missing: txt($("[data-summary-missing]")),
        center: !!$("[data-summary-center]"),
        centerNote: txt($("[data-center-note]")),
        sumSeries: !!$("[data-sum-series]"),
        seriesTiles: $$("[data-series]").length,
        seriesPlaceholders: $$("[data-series] [data-mini-placeholder]").length,
        seriesCenters: $$("[data-series] [data-summary-center]").length,
        result: txt($$("[data-result]").find((el) => visible(el))),
        meta: txt($("[data-card-header] p")),
        shotTable: !!$("#shot-table"),
        compare: !!link("Mit der Scheibe davor vergleichen"),
        seriesMissing: txt($("[data-series-missing]")),
        shotsMissing: txt($("[data-shots-missing]")),
        frame: ${FRAME},
      })`)),
      href: link,
    })
  }
  const series = states.filter((s) => s.level === "series")
  check(
    `Seite aus Serien-Summen: je Serie der leise Platzhalter ohne Mitte, ein Satz, was fehlt${series.length ? "" : ` (${NOT_SHOWN})`}`,
    series.length > 0 &&
      series.every(
        (s) =>
          s.sumSeries &&
          s.seriesTiles > 0 &&
          s.seriesPlaceholders === s.seriesTiles &&
          s.seriesCenters === 0 &&
          s.missing.endsWith("Einzelschüsse.")
      ),
    series.map(({ reason, missing, seriesTiles, seriesPlaceholders }) => ({
      reason,
      missing,
      seriesTiles,
      seriesPlaceholders,
    }))
  )
  // Schüsse vom Ausdruck ohne Lage: die Serien zeigen denselben Platzhalter
  const blind = states.find((s) => s.shotTable && /· vom Ausdruck ·/.test(s.meta))
  check(
    `Serien aus Schüssen ohne Lage: je Serie der Platzhalter${blind ? "" : ` (${NOT_SHOWN})`}`,
    !!blind && blind.seriesTiles > 0 && blind.seriesPlaceholders === blind.seriesTiles,
    blind ?? states.map((s) => s.meta)
  )
  const tenthless = series.find((s) => s.reason.includes("ohne Zehntel"))
  check(
    `Serien-Summen ohne Zehntel nennen den Grund${tenthless ? "" : ` (${NOT_SHOWN})`}`,
    !!tenthless && tenthless.reason.startsWith("nur Serien-Summen"),
    series.map((s) => s.reason)
  )
  const total = states.find((s) => s.level === "total" && s.center)
  check(
    `Nur Gesamtergebnis: Zeichen der Mitte mit „nur die Mitte der Schüsse, keine Streuung“${total ? "" : ` (${NOT_SHOWN})`}`,
    !!total &&
      total.reason.startsWith("nur Gesamtergebnis") &&
      total.centerNote === "nur die Mitte der Schüsse, keine Streuung",
    total ?? states.map((s) => s.level)
  )
  const waiting = states.find((s) => s.level === "none")
  check(
    `Wartet auf die Anlage: „–“ mit Grund in der Ergebnis-Box, Serien, Schüsse und Analyse kurz ohne ihn${waiting ? "" : ` (${NOT_SHOWN})`}`,
    !!waiting &&
      waiting.result === "–" &&
      waiting.reason.startsWith("wartet auf die Anlage") &&
      waiting.seriesMissing === "Noch keine Serien." &&
      waiting.shotsMissing === "Noch keine Schüsse." &&
      waiting.missing === "Noch keine Werte.",
    waiting ?? states.map((s) => s.level)
  )
  check(
    `Kopf: Herkunft leise (eingetragen bzw. vom Ausdruck)${states.length ? "" : ` (${NOT_SHOWN})`}`,
    states.length > 0 && states.every((s) => /· (eingetragen|vom Ausdruck) ·/.test(s.meta)),
    states.map((s) => s.meta)
  )
  if (series[0]) {
    record(
      await noSideScroll(page, {
        minFieldPx: 16,
        base: BASE,
        paths: [series[0].href],
        widths: [375],
      })
    )
    await page.viewport(1280, 900)
  }

  // Schüsse ohne Zehntel, in Zehnteln gezeigt (nur die Adresse, nichts gespeichert)
  const tenthsShots = states.find((s) => s.shotTable && /· eingetragen ·/.test(s.meta))
  if (tenthsShots) {
    const url = `${tenthsShots.href}${tenthsShots.href.includes("?") ? "&" : "?"}scoring=decimal`
    await page.goto(`${BASE}${url}`)
  }
  const decimal = tenthsShots
    ? await page.ev<{ result: string; text: string }>(`(() => {
        const result = $$("[data-result]").find((el) => visible(el))
        return { result: txt(result), text: txt(result?.closest(".grid")) }
      })()`)
    : null
  check(
    `Schüsse ohne Zehntel in Zehnteln: „–“ und „ohne Zehntel“${decimal ? "" : ` (${NOT_SHOWN})`}`,
    !!decimal && decimal.result === "–" && decimal.text.includes("ohne Zehntel"),
    decimal
  )

  // eine gemessene Scheibe nennt ihre Herkunft im Kopf
  await page.goto(`${BASE}${href}`)
  const measuredMeta = await page.ev<string>(`txt($("[data-card-header] p"))`)
  // ein Gerüst für jede Detailtiefe: dieselben Abschnitte, Leiste, Box und Reiter wie bei einer gemessenen Scheibe, an
  // Telefon und Desktop
  for (const [width, height] of [
    [1280, 900],
    [375, 812],
  ] as const) {
    await page.viewport(width, height)
    await page.goto(`${BASE}${href}`)
    const measuredFrame = await page.ev<string>(FRAME)
    const frames: { href: string; frame: string }[] = []
    for (const state of states.filter((s) => s.level)) {
      await page.goto(`${BASE}${state.href}`)
      frames.push({ href: state.href, frame: await page.ev<string>(FRAME) })
    }
    const off = frames.filter((f) => f.frame !== measuredFrame)
    check(
      `${width} px: jede Detailtiefe im Gerüst einer gemessenen Scheibe (Abschnitte, Leiste, Box, Serien unter der Scheibe, Reiter)${frames.length ? "" : ` (${NOT_SHOWN})`}`,
      frames.length > 0 && off.length === 0,
      off.length ? { measured: measuredFrame, off } : measuredFrame
    )
  }
  await page.viewport(1280, 900)
  await page.goto(`${BASE}${href}`)
  check(
    "Kopf einer gemessenen Scheibe: „gemessen“",
    /· gemessen ·/.test(measuredMeta),
    measuredMeta
  )

  // Fortschritt: die Grundlage, wenn nicht alle zählen, mit „?“
  await page.goto(`${BASE}/progress?range=all`)
  const basis = await page.ev<{ result: string; sigma: string }>(`({
    result: txt($$("[data-period-basis]").find((el) => visible(el))),
    sigma: txt($('[data-period-tile="group.sigma"] [data-basis]')),
  })`)
  check(
    "Fortschritt: Grundlage unter dem Ergebnis",
    /^über \d+ von \d+ Scheiben( · \d+ [^·]+)+/.test(basis.result),
    basis
  )
  check(
    "Fortschritt: Streuung ohne Lage je Schuss",
    basis.sigma.includes("ohne Lage je Schuss"),
    basis
  )
  const help = await page.ev<boolean>(`!!$$("[data-period-basis] button").find((b) => visible(b))`)
  if (help)
    await page.click(`$$("[data-period-basis] button").find((b) => visible(b))`, { settle: 400 })
  const sheet = help ? await page.ev<string>(`txt($("dialog[open] h2"))`) : ""
  check(
    "Fortschritt: „?“ an der Grundlage öffnet „Grundlage und Herkunft“",
    sheet === "Grundlage und Herkunft",
    sheet
  )
  if (help) await page.key("Escape")

  // Trefferbild: Scheiben nur mit ihrer Trefferlage als Summe zählen in der Mitte
  await page.viewport(1440, 1400)
  await page.goto(`${BASE}/progress?range=all&show=target`)
  await page.waitFor(`$("[data-pattern-target]")`, 15_000)
  const patternBasis = await page.ev<string>(`txt($("[data-pattern-basis]"))`)
  check(
    "Trefferbild: der Satz nennt Scheiben nur mit ihrer Mitte",
    patternBasis.includes("nur mit ihrer Mitte"),
    patternBasis
  )
  await page.viewport(1280, 900)

  // Start: die Grundlage des Abends
  await page.goto(`${BASE}/`)
  const evening = await page.ev<string>(`$$("[data-evening-basis]").map(txt).join(" | ")`)
  check(
    `Start: die Grundlage des Abends nennt die wartende Scheibe${evening ? "" : ` (${NOT_SHOWN})`}`,
    evening.includes("wartet auf die Anlage"),
    evening
  )

  // Vergleichen mit der Scheibe davor: Die Grundlage nennt die Summen
  const withPrevious = series.find((s) => s.compare)
  if (withPrevious) {
    await page.goto(`${BASE}${withPrevious.href}`)
    await page.click(`link("Mit der Scheibe davor vergleichen")`, { settle: 300 })
    await page.waitFor(`$("[data-compare-basis]")`, 15_000)
    const compareBasis = await page.ev<string>(`txt($("[data-compare-basis]"))`)
    check(
      "Vergleichen: die Grundlage nennt „nur Serien-Summen“",
      compareBasis.includes("nur Serien-Summen"),
      compareBasis
    )
  } else check(`Vergleichen mit einer Scheibe aus Summen (nicht belegt: kein Knopf)`, true)
}

async function main() {
  let server: ChildProcess | null = null
  let uploads: string | null = null
  let browser: Browser | null = null
  // die ganze Prüfung höchstens fünf Minuten; hängt etwas, steht es im Bericht und der Lauf endet hart mit 1
  const guard = setTimeout(() => {
    check("Prüfung: Zeit überschritten", false, "5 min")
    report()
    server?.kill()
    void browser?.close()
    setTimeout(() => process.exit(1), 3_000).unref()
  }, 300_000)
  try {
    // das Demo-Konto meldet sich an; gegen einen fremden Server nur mit ausdrücklichem Schalter
    if (!ANY_HOST && !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(BASE))
      throw new Error(`${BASE} ist kein lokaler Server; --fremder-host, wenn das gewollt ist`)
    // der eigene Produktions-Server braucht ein Verzeichnis für Ausdrucke (`UPLOAD_DIR`); fehlt es, eines nur für den Lauf
    if (START && !process.env.UPLOAD_DIR) {
      uploads = await mkdtemp(join(tmpdir(), "spiegel-pruefen-uploads-"))
      process.env.UPLOAD_DIR = uploads
    }
    server = START ? await startServer({ app: "spiegel", port: START_PORT, out }) : null
    browser = await Browser.launch()
    const chrome = browser
    const page = await browser.newPage()
    await login(page, BASE)
    const { href } = await pickCard(page, BASE)
    await section("Art und Wertung als Chips", () => scoringChipStays(page, href))
    await section("Seite einer Scheibe am Desktop", () => desktopCard(page, href))
    await section("Anker und Platz der Scheibe", () => anchorsAndFit(page, href))
    await section("Seite einer Scheibe am Telefon", () => phoneCard(page, href))
    await section("Belege", () => evidenceList(page, href))
    await section("Telefon ohne seitliches Scrollen", () => phoneNoSideScroll(page))
    await section("Blatt Filter unter Scheiben", () => listFilterSheet(page))
    await section("Blättern", () => paging(page, href))
    await section("Rückwege", () => backPaths(page))
    await section("Fortschritt", () => progress(page))
    await section("Einschießen", () => warmup(page))
    await section("Trefferbild über den Zeitraum", () => periodPattern(page))
    await section("Dein Muster", () => ownPatternChecks(page))
    await section("Vergleichen", () => compare(page, href))
    await section("Reiter", () => tabBars(page))
    await section("Detailtiefen", () => detailLevels(page, href))
    await section("Eine Scheibe sagt, was sie zeigt", () => singleCardHints(page, href))
    await section("Sprache und Hilfe", () => language(page))
    await section("Offen und Leiste", () => openAndBar(page))
    await section("Papierkorb", () => trash(page))
    await section("Admin ohne Rolle", () => adminWithoutRole(page))
    await section("Disziplin einer Scheibe", () => cardDiscipline(page, href))
    await section("Zählt nicht", () => cardCounts(page, href))
    await section("Schüsse herausnehmen", () => shotsOut(page, href))
    await section("Scheibe holen", () => fetchCards(page))
    await section("Von Hand eintragen", () => handEntry(page))
    await section("Geteilte Scheibe", () => sharing(chrome, page, href))
    await section("Tagebuch", () => diary(page, { base: BASE, check, record }))
    await section("Gemeinsame Prüfungen", () => commonChecks(page, href))
    // React meldet in der Entwicklung manches über console.error; jede Meldung zählt, damit keine untergeht
    check("Keine Skriptfehler", page.errors.length === 0, page.errors.slice(0, 5).join(" · "))
    check("Keine Browser-Dialoge", page.dialogs.length === 0, page.dialogs.slice(0, 5).join(" · "))
  } catch (error) {
    check("Prüfung: Abbruch", false, error instanceof Error ? error.message : String(error))
  } finally {
    await browser?.close()
    server?.kill()
    if (uploads) await rm(uploads, { recursive: true, force: true })
  }
  clearTimeout(guard)
  process.exit(report() ? 1 : 0)
}

/** schreibt den Bericht; true bei mindestens einem FAIL */
function report(): boolean {
  const all = process.argv.includes("--alle")
  for (const r of results)
    if (all || !r.ok) out(`${r.ok ? "OK  " : "FAIL"} ${r.name}${r.detail ? ` — ${r.detail}` : ""}`)
  const fails = results.filter((r) => !r.ok).length
  out(
    `${fails} FAIL von ${results.length} (${((Date.now() - started) / 1000).toFixed(0)} s, ${BASE})`
  )
  return fails > 0
}

void main()
