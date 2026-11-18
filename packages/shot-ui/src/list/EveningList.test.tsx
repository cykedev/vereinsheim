import type { PeriodCard } from "@vereinsheim/shot-core/analysis"
import { LG_10M } from "@vereinsheim/shot-core/targets"
import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { listOnEvening, openCard } from "../nav/navigate"
import { DEFAULT_LIST, type ListRoute } from "../nav/routes"
import { centred, marksOf, miniViews, NOW, periodCard, projected, TZ } from "../period/testSeason"
import { cardListModel } from "./evenings"
import { EveningList } from "./EveningList"
import { KindMark } from "./KindMark"

const LIST: ListRoute = {
  page: "cards",
  query: { ...DEFAULT_LIST, family: "lg-freihand" },
  evening: null,
}

const at = (hourUtc: number, minute = 0, day = 29) => Date.UTC(2026, 8, day, hourUtc, minute)
/** Scheiben mit Schüssen: das Modell bekommt ihre Projektion, die kleinen Scheiben ihre Lagen */
type RawInput = {
  card: PeriodCard
  family: string
  scoring?: "decimal" | "rings"
  warmup?: true
  excluded?: true
}[]
const INPUT: RawInput = [
  { card: periodCard("a", 1, [100, 102, 98], { startedAtMs: at(16, 30) }), family: "lg-freihand" },
  { card: periodCard("b", 1, [101, 103], { startedAtMs: at(17, 45) }), family: "lg-freihand" },
  { card: periodCard("c", 1, [95, 97], { startedAtMs: at(18) }), family: "lp-freihand" },
  { card: periodCard("d", 3, [99], { startedAtMs: at(16, 0, 27) }), family: "lg-freihand" },
]
const FAMILIES = [
  { value: "lg-freihand", label: "Luftgewehr" },
  { value: "lp-freihand", label: "Luftpistole" },
]
const render = (
  scoring: "decimal" | "rings" = "decimal",
  input: RawInput = INPUT,
  marked: { evening?: string | null; pick?: string | null } = {}
) => {
  const model = cardListModel(
    input.map((c) => ({
      family: c.family,
      card: {
        ...projected(c.card),
        ...(c.scoring ? { scoring: c.scoring } : {}),
        ...(c.warmup ? { warmup: c.warmup } : {}),
        ...(c.excluded ? { excluded: c.excluded } : {}),
      },
    })),
    { ...DEFAULT_LIST, family: "lg-freihand" },
    { timeZone: TZ, nowMs: NOW, named: [], scoring }
  )
  return renderToStaticMarkup(
    h(EveningList, {
      model,
      marks: marksOf(input.map((c) => c.card)),
      target: LG_10M,
      families: FAMILIES,
      timeZone: TZ,
      cardRoute: (id: string) => openCard(LIST, id),
      otherFamilyRoute: (family: string, day: string) =>
        listOnEvening({ ...DEFAULT_LIST, family: "lg-freihand" }, family, day),
      ...marked,
    })
  )
}
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()

describe("Scheiben-Liste nach Abend (Form wie die Liste eines Zeitraums)", () => {
  const html = render()

  it("je Monat eine Karte mit Kopf und Tabelle; je Abend eine Gruppe mit Anker, das Datum einmal", () => {
    expect(html).toMatch(/<section data-month="2026-09"[^>]*aria-labelledby="month-2026-09"/)
    expect(html).toMatch(/<h2 id="month-2026-09" class="font-display[^"]*">September 2026<\/h2>/)
    expect(text(html)).toContain("September 2026 3 Scheiben · 6 Schuss")
    expect(html).toMatch(/rounded-2xl border border-border bg-card[^"]*"><table/)
    expect([...html.matchAll(/<tbody id="([^"]+)" data-evening="\1"/g)].map((m) => m[1])).toEqual([
      "2026-09-29",
      "2026-09-27",
    ])
    // das Datum steht einmal je Abend, jede Zeile hat ihre Zelle (kein rowSpan: das Hervorheben bleibt ein
    // Rechteck); keine Zahl der Scheiben und Schüsse je Abend; der Hinweis rechtsbündig in eigener Zeile
    // am Telefon Wochentag und Datum in zwei Zeilen, ab 32rem Breite des Bereichs in einer
    const date = (weekday: string, day: string) =>
      new RegExp(
        `<th scope="row"[^>]*>${weekday} <span data-evening-date="true" class="block @min-\\[32rem\\]:inline">${day}</span></th>`
      )
    expect(html).toMatch(date("Di", "29\\.09\\."))
    expect(html).toMatch(date("So", "27\\.09\\."))
    expect(html.match(/scope="row"/g)).toHaveLength(2)
    expect(html).not.toContain("rowSpan")
    expect(html).toMatch(
      /<tr data-card-row="a"[^>]*><td class="px-1 py-2 @min-\[32rem\]:px-2"><\/td>/
    )
    expect(html).toMatch(/<td colSpan="9" class="[^"]*text-right"><a [^>]*data-other-family/)
    expect(text(html)).not.toMatch(/\d Scheiben? · \d+ Schuss auch/)
    for (const head of [
      "Datum",
      "Uhrzeit",
      "Art",
      // „Ganze“ reicht im Kopf, der Screenreader hört „Ganze Ringe“
      'Ganze<span class="sr-only"> Ringe</span>',
      "Zehntel",
      "Ø je Schuss",
      "zum Schnitt",
      "Schuss",
    ])
      expect(html, head).toMatch(new RegExp(`<th scope="col"[^>]*>${head}</th>`))
  })

  it("Mischabend: der Hinweis nennt die andere Familie mit Namen und Zahl", () => {
    expect(html).toMatch(
      /<a href="\/cards\?family=lp-freihand#2026-09-29" data-other-family="lp-freihand"[^>]*>auch 1 Scheibe Luftpistole ›</
    )
    expect(html.match(/data-other-family=/g)).toHaveLength(1)
  })

  it("Zeilen neueste zuerst: Uhrzeit, Art, Ergebnis, Ø, Abstand, Schuss; die kleine Scheibe ist der Knopf", () => {
    expect([...html.matchAll(/data-card-row="([^"]+)"/g)].map((m) => m[1])).toEqual(["b", "a", "d"])
    expect(html).toMatch(
      /<tr data-card-row="b"[^>]*><th[^>]*>[^<]*<span[^>]*>[^<]*<\/span><\/th><td[^>]*><a href="\/cards\/b\?from=list&amp;family=lg-freihand" aria-label=/
    )
    const rowA = html.slice(html.indexOf('data-card-row="a"'), html.indexOf('data-card-row="d"'))
    // die Art ohne Kürzel: Training hat kein Zeichen, nur den Namen für den Screenreader
    expect(text(rowA)).toContain("18:30 Training")
    expect(rowA).toContain('<span class="sr-only">Training</span>')
    expect(rowA).not.toMatch(/>T</)
    // Ergebnis mit Namen der Wertung: Spalten „Ringe“ und „Zehntel“, ohne Wertung der Scheibe keine fett
    expect(rowA).toMatch(/data-rings[^>]*>29</)
    expect(rowA).toMatch(/data-decimal[^>]*>30,0</)
    expect(rowA).not.toContain("data-card-scoring")
    expect(html).toMatch(
      /<th[^>]*>Ganze<span class="sr-only"> Ringe<\/span><\/th><th[^>]*>Zehntel<\/th>/
    )
    expect(html).not.toMatch(/<th[^>]*>Ergebnis<\/th>/)
    expect(rowA).toMatch(/data-mean[^>]*>10,00</)
    expect(rowA).toContain("<svg")
    // vor b liegen d (1 Schuss 9,9) und a (3 Schuss 10,0), über die Schüsse 39,9/4 = 9,975: 10,2 − 9,975 = +0,225,
    // gerundet +0,23 (als Mittel der Scheiben wären es +0,25); vor a nur d: +0,10
    const rowB = html.slice(html.indexOf('data-card-row="b"'))
    expect(rowB).toMatch(/data-delta[^>]*>\+0,23</)
    expect(rowA).toMatch(/data-delta[^>]*>\+0,10</)
    // der Knopf nennt die Werte mit ihrer Bedeutung und dem Datum
    expect(html).toContain(
      'aria-label="Di 29.09.2026, 18:30, Training, Ergebnis 30,0 in Zehnteln, 29 in ganzen Ringen, Ø 10,00 je Schuss, +0,10 zum Schnitt davor, 3 Schuss"'
    )
  })

  it("in ganzen Ringen das ganzzahlige Ergebnis; ein Abstand unter null mit echtem Minus", () => {
    // die Spalten bleiben, die Wertung der Liste ändert nur Ø und Abstand
    expect(render("rings")).toMatch(
      /data-card-row="a"[\s\S]*?data-rings[^>]*>29<[\s\S]*?data-decimal[^>]*>30,0</
    )
    expect(render("rings")).toContain("Ergebnis 29 in ganzen Ringen, 30,0 in Zehnteln, Ø")
  })

  it("die Wertung der Scheibe ist fett und heißt im Namen des Links so, ohne Zeile unter dem Monat", () => {
    const official = render("decimal", [
      {
        card: periodCard("o", 1, [100, 102, 98], { official: "rings", startedAtMs: at(16, 30) }),
        family: "lg-freihand",
      },
    ])
    // ohne Wertung der Scheibe: die amtliche
    expect(official).toMatch(
      /<td data-rings="true" data-card-scoring="true" class="[^"]*font-semibold[^"]*">29</
    )
    expect(official).toMatch(/<td data-decimal="true" class="(?![^"]*font-semibold)[^"]*">30,0</)
    // keine Zeile „Fett: Wertung der Scheibe.“ unter dem Monat
    expect(official).not.toContain("Fett:")
    expect(official).not.toContain("data-card-scoring-legend")
    expect(official).toContain(
      "Ergebnis 29 in ganzen Ringen (Wertung der Scheibe), 30,0 in Zehnteln"
    )
    // gewählt in Zehnteln, obwohl amtlich ganze Ringe: Zehntel fett und vorn
    const chosen = render("rings", [
      {
        card: periodCard("o", 1, [100, 102, 98], { official: "rings", startedAtMs: at(16, 30) }),
        family: "lg-freihand",
        scoring: "decimal",
      },
    ])
    expect(chosen).toMatch(
      /<td data-decimal="true" data-card-scoring="true" class="[^"]*font-semibold[^"]*">30,0</
    )
    expect(chosen).toMatch(/<td data-rings="true" class="(?![^"]*font-semibold)[^"]*">29</)
    expect(chosen).toContain("Ergebnis 30,0 in Zehnteln (Wertung der Scheibe), 29 in ganzen Ringen")
    const lower = render("decimal", [
      { card: periodCard("x", 2, [103]), family: "lg-freihand" },
      { card: periodCard("y", 1, [100]), family: "lg-freihand" },
    ])
    expect(lower).toMatch(/data-delta[^>]*>−0,30</)
  })

  it("Telefon: Uhrzeit, Abstand und Schuss erst ab 32rem Breite (Container), keine Palette-Klassen", () => {
    expect(html).toContain("@container")
    expect(html.match(/hidden @min-\[32rem\]:table-cell/g)).toHaveLength(3 + 3 * 3)
    expect(html).not.toMatch(/\b(text|bg|border)-(red|green|blue|emerald|amber|slate|gray)-\d/)
    expect(html).not.toContain("dark:")
  })

  it("jede kleine Scheibe zeichnet die Lagen ihrer eigenen Zeile; ein Schuss ohne Wert gestrichelt", () => {
    const edge = /stroke="var\(--shot-edge\)"/g
    const row = (html: string, id: string) => {
      const start = html.indexOf(`data-card-row="${id}"`)
      const next = html.indexOf("data-card-row=", start + 1)
      return html.slice(start, next < 0 ? undefined : next)
    }
    const withoutValue = periodCard("n", 2, [100, 101, 99, 102], { startedAtMs: at(19) })
    const placeholder: PeriodCard = {
      ...withoutValue,
      shots: withoutValue.shots.map((shot, i) =>
        i === 1 ? { ...shot, ring: null, decimalTenths: null } : shot
      ),
    }
    const html = render("decimal", [...INPUT, { card: placeholder, family: "lg-freihand" }])
    expect(row(html, "a").match(edge)).toHaveLength(3)
    expect(row(html, "b").match(edge)).toHaveLength(2)
    expect(row(html, "d").match(edge)).toHaveLength(1)
    expect(row(html, "n").match(edge)).toHaveLength(4)
    expect(row(html, "n").match(/stroke-dasharray="2 2"/g)).toHaveLength(1)
    expect(row(html, "a")).not.toContain("stroke-dasharray")
  })

  it("markiert, wohin man kommt: die Zeilen des Abends aus dem Anker, die Scheibe aus `pick`", () => {
    const tr = (html: string) =>
      [...html.matchAll(/<tr data-card-row="([^"]+)"([^>]*)>/g)].map(([, id, rest]) => ({
        id,
        marked: rest.includes("data-marked") && rest.includes("bg-accent-wash"),
        current: rest.includes('aria-current="true"'),
      }))
    // a und b am 29.09., d am 27.09.
    expect(tr(render("decimal", INPUT, { evening: "2026-09-29" }))).toEqual([
      { id: "b", marked: true, current: false },
      { id: "a", marked: true, current: false },
      { id: "d", marked: false, current: false },
    ])
    // a teilt den Abend mit b: nur a ist markiert, nicht der ganze Abend
    expect(tr(render("decimal", INPUT, { pick: "a" })).filter((r) => r.marked)).toEqual([
      { id: "a", marked: true, current: true },
    ])
    const picked = render("decimal", INPUT, { pick: "a" })
    expect(picked).toMatch(/<a href="\/cards\/a[^"]*"[^>]*aria-current="true"/)
    expect(picked).not.toMatch(/data-marked[^>]*class="[^"]*hover:bg-surface-2/)
    expect(tr(render()).some((r) => r.marked || r.current)).toBe(false)
  })

  it("ohne Scheiben ein Satz statt einer leeren Liste", () => {
    expect(text(render("decimal", []))).toBe("Keine Scheiben für diese Filter.")
  })
})

describe("KindMark: der Pokal gold und gut zu sehen", () => {
  it("Wettkampf als goldener Pokal in 16 px, Training ohne Zeichen", () => {
    const competition = renderToStaticMarkup(h(KindMark, { kind: "competition" }))
    expect(competition).toMatch(/lucide-trophy[^"]*\bsize-4\b[^"]*\btext-gold\b/)
    expect(renderToStaticMarkup(h(KindMark, { kind: "training" }))).not.toContain("<svg")
  })
})

describe("Kleine Scheiben der Liste", () => {
  it("stehen um die Mitte, der Spiegel in jeder Zeile gleich groß", () => {
    const html = render()
    const tiles = miniViews(html.slice(html.indexOf("<tbody")))
    // drei Scheiben Luftgewehr, Treffer auf 0 bis 0,2 mm: 15,25 · 1,6 · 2 = 48,8
    expect(tiles).toHaveLength(3)
    expect(tiles.every(centred)).toBe(true)
    expect(tiles.every((v) => Math.abs(v.w - 48.8) < 0.001)).toBe(true)
  })

  it("48 px groß, damit die Gruppe im Ausschnitt des Spiegels zu erkennen bleibt", () => {
    const svgs = [...render().matchAll(/<svg viewBox="[^"]*"[^>]*class="([^"]*)"/g)].map(
      (m) => m[1]
    )
    expect(svgs).toHaveLength(3)
    expect(svgs.every((c) => c.split(" ").includes("size-12"))).toBe(true)
  })

  it("die Köpfe stehen oben, auch wenn einer zweizeilig umbricht; Art steht links wie ihre Zellen", () => {
    const html = render()
    expect(html).toMatch(/<thead[^>]*><tr class="align-top">/)
    expect(html).toMatch(/<th scope="col" class="[^"]*text-left[^"]*">Art<\/th>/)
    expect(html).not.toContain("text-center")
  })

  it("Datum, Werte und Zeichen stehen oben neben der kleinen Scheibe, nicht mittig", () => {
    const rows = [...render().matchAll(/<tr data-card-row="[^"]+"[^>]*class="([^"]*)"/g)].map(
      (m) => m[1]
    )
    expect(rows).toHaveLength(3)
    expect(rows.every((c) => c.split(" ").includes("align-top"))).toBe(true)
  })
})

describe("Herkunft und Gründe in den Zeilen", () => {
  const SERIES = {
    series: [1, 2, 3, 4].map((series) => ({ series, shots: 10, rings: 90, decimalTenths: 950 })),
    total: null,
    center: null,
  }
  const model = cardListModel(
    [
      ...INPUT.map((c) => ({ family: c.family, card: projected(c.card) })),
      {
        family: "lg-freihand",
        provenance: "entered" as const,
        card: projected({
          ...periodCard("s", 2, [], { startedAtMs: at(17, 0, 28) }),
          sums: SERIES,
        }),
      },
      {
        family: "lg-freihand",
        provenance: "printout" as const,
        card: projected(periodCard("w", 2, [], { startedAtMs: at(18, 0, 28) })),
      },
    ],
    { ...DEFAULT_LIST, family: "lg-freihand" },
    { timeZone: TZ, nowMs: NOW, named: [], scoring: "decimal" }
  )
  const html = renderToStaticMarkup(
    h(EveningList, {
      model,
      marks: new Map(),
      target: LG_10M,
      families: FAMILIES,
      timeZone: TZ,
      cardRoute: (id: string) => openCard(LIST, id),
      otherFamilyRoute: (family: string, day: string) =>
        listOnEvening({ ...DEFAULT_LIST, family: "lg-freihand" }, family, day),
    })
  )
  const rowOf = (id: string) => {
    const start = html.indexOf(`data-card-row="${id}"`)
    return html.slice(start, html.indexOf("</tr>", start))
  }

  it("eingetragen und vom Ausdruck stehen leise unter der Art, gemessen nie", () => {
    expect(rowOf("s")).toMatch(/data-provenance="entered"/)
    // mit weichen Trennstellen: am Telefon bricht das Wort um, statt die Spalte „Art“ zu verbreitern
    expect(rowOf("s")).toMatch(
      /<span data-provenance-word="true"[^>]*>ein\u00adge\u00adtra\u00adgen<\/span>/
    )
    expect(rowOf("w")).toMatch(/data-provenance-word="true"[^>]*>vom Aus\u00addruck</)
    expect(rowOf("a")).not.toContain("data-provenance")
    expect(text(html)).not.toContain("gemessen")
  })

  it("jede „–“ trägt ihren Grund als Tooltip und für Screenreader", () => {
    const row = rowOf("w")
    expect(row).toContain(
      '<span title="wartet auf die Anlage">–<span class="sr-only"> wartet auf die Anlage</span></span>'
    )
    expect(row.match(/title="wartet auf die Anlage"/g)?.length).toBe(5)
  })

  it("jede Zeile hat eine kleine Scheibe: ohne Lagen der Platzhalter, gleich groß", () => {
    for (const id of ["s", "w"]) {
      expect(rowOf(id)).toMatch(
        /<svg viewBox="[^"]*" aria-hidden="true" data-mini-placeholder="true" class="[^"]*size-12/
      )
      expect(rowOf(id)).not.toContain("data-summary-center")
    }
  })

  it("der Name der Zeile nennt Herkunft und Grund", () => {
    expect(rowOf("w")).toMatch(
      /aria-label="[^"]*Training, vom Ausdruck, ohne Ergebnis \(wartet auf die Anlage\)/
    )
    expect(rowOf("s")).toMatch(/aria-label="[^"]*Training, eingetragen, Ergebnis 380,0/)
  })
})

describe("Einschießen in der Scheiben-Liste", () => {
  // ein Abend: Einschießen, danach die Wertung; ein Abend davor nur mit Probe (ein Training im Probe-Modus)
  const html = render("decimal", [
    {
      card: periodCard("e", 1, [80, 82, 81], { startedAtMs: at(16), probe: true }),
      family: "lg-freihand",
      warmup: true,
    },
    { card: periodCard("w", 1, [100, 101, 99], { startedAtMs: at(17) }), family: "lg-freihand" },
    {
      card: periodCard("t", 3, [96, 97], { startedAtMs: at(16, 0, 27), probe: true }),
      family: "lg-freihand",
    },
  ])
  const rowOf = (id: string) => {
    const start = html.indexOf(`data-card-row="${id}"`)
    return html.slice(start, html.indexOf("</tr>", start))
  }
  const cell = (row: string, attribute: string) =>
    row.match(new RegExp(`<td ${attribute}[^>]*>`))?.[0] ?? ""

  it("das Wort nur an der Einschieß-Zeile; ein Training im Probe-Modus trägt nur „Probe“", () => {
    expect(rowOf("e")).toContain("data-warmup-word")
    expect(rowOf("w")).not.toContain("data-warmup-word")
    expect(rowOf("t")).toContain('data-kind="probe"')
    expect(rowOf("t")).not.toContain("data-warmup-word")
    expect([...html.matchAll(/data-warmup-word/g)]).toHaveLength(1)
  })

  it("Ergebnis und Ø des Einschießens stehen leise, nicht fett", () => {
    for (const attribute of ["data-rings", "data-decimal", "data-mean"]) {
      const td = cell(rowOf("e"), attribute)
      expect(td, attribute).toContain("text-muted-foreground")
      expect(td, attribute).not.toContain("font-semibold")
      expect(cell(rowOf("t"), attribute), attribute).not.toContain("text-muted-foreground")
    }
    expect(rowOf("e")).toContain('title="Einschießen zählt nicht"')
  })

  it("der Name des Links nennt das Einschießen", () => {
    expect(rowOf("e")).toMatch(
      /aria-label="[^"]*Training nur Probe, Einschießen, zählt nicht, [^"]*"/
    )
    expect(rowOf("t")).not.toMatch(/aria-label="[^"]*Einschießen/)
  })
})

describe("Scheiben, die nicht zählen, in der Scheiben-Liste", () => {
  const html = render("decimal", [
    {
      card: periodCard("x", 1, [104, 105, 106], { startedAtMs: at(16) }),
      family: "lg-freihand",
      excluded: true,
    },
    { card: periodCard("w", 1, [100, 101, 99], { startedAtMs: at(17) }), family: "lg-freihand" },
  ])
  const rowOf = (id: string) => {
    const start = html.indexOf(`data-card-row="${id}"`)
    return html.slice(start, html.indexOf("</tr>", start))
  }
  const cell = (row: string, attribute: string) =>
    row.match(new RegExp(`<td ${attribute}[^>]*>`))?.[0] ?? ""

  it("die Zeile trägt „zählt nicht“, ihre Zahlen stehen leise, der Abstand „–“ mit Grund", () => {
    expect(rowOf("x")).toContain("data-excluded-word")
    expect(rowOf("w")).not.toContain("data-excluded-word")
    for (const attribute of ["data-rings", "data-decimal", "data-mean"]) {
      expect(cell(rowOf("x"), attribute), attribute).toContain("text-muted-foreground")
      expect(cell(rowOf("x"), attribute), attribute).not.toContain("font-semibold")
      expect(cell(rowOf("w"), attribute), attribute).not.toContain("text-muted-foreground")
    }
    expect(rowOf("x")).toContain('title="Zählt nicht"')
  })

  it("der Name des Links nennt es", () => {
    expect(rowOf("x")).toMatch(/aria-label="[^"]*Training, zählt nicht, [^"]*"/)
    expect(rowOf("w")).not.toMatch(/aria-label="[^"]*zählt nicht/)
  })
})
