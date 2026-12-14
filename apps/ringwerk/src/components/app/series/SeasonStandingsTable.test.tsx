import { describe, it, expect } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { SeasonStandingsTable } from "./SeasonStandingsTable"
import type {
  ResolvedSeasonSort,
  SortedSeasonStandingsEntry,
} from "@/lib/scoring/sortSeasonStandings"

// Markup-Test ohne jsdom: renderToStaticMarkup genügt für alles, was am gerenderten
// class-Attribut hängt — hier die mobile Spaltenwahl und die inerten Spaltenköpfe.

const MOBILE_HIDDEN = "hidden sm:table-cell"

function makeEntry(
  name: string,
  rings: number,
  teiler: number,
  ringteiler: number,
  alternatingBy: "rings" | "teiler" | null
): SortedSeasonStandingsEntry {
  return {
    participantId: name,
    participantName: name,
    seriesCount: 2,
    requiredSeries: 2,
    meetsMinSeries: true,
    bestRings: rings,
    bestRingsScoringType: "WHOLE",
    bestRings_rank: 1,
    bestCorrectedTeiler: teiler,
    bestTeiler_rank: 1,
    bestRingteiler: ringteiler,
    bestRingteiler_rank: 1,
    alternatingBy,
  }
}

function render(sort: ResolvedSeasonSort): string {
  const alternating = sort === "alt-rings" || sort === "alt-teiler"
  const entries = [
    makeEntry("Berta", 92, 3.5, 11.5, alternating ? "teiler" : null),
    makeEntry("Anton", 98, 12.0, 14.0, alternating ? "rings" : null),
  ]
  return renderToStaticMarkup(
    createElement(SeasonStandingsTable, { entries, minSeries: 2, sort, isMixed: true })
  )
}

/** Das <th> dieser Spalte — über den Spaltentitel gefunden. */
function headerCell(html: string, label: string): string {
  const labelAt = html.indexOf(`>${label}<`)
  expect(labelAt, `Spalte "${label}" nicht gefunden`).toBeGreaterThan(-1)
  return html.slice(html.lastIndexOf("<th", labelAt), labelAt)
}

/** Das ganze <th> dieser Spalte bis zu seinem Ende, mit dem „?“ darin. */
function wholeHeaderCell(html: string, label: string): string {
  const start = html.lastIndexOf("<th", html.indexOf(`>${label}<`))
  return html.slice(start, html.indexOf("</th>", start))
}

const isHiddenOnMobile = (html: string, label: string) =>
  headerCell(html, label).includes(MOBILE_HIDDEN)

describe("SeasonStandingsTable — mobile Spaltenwahl", () => {
  // Neben dem Namen ist auf dem Telefon Platz für zwei Zahlenspalten. Sichtbar bleiben muss,
  // was die Reihenfolge bestimmt — sonst steht der maßgebliche Wert in einer unsichtbaren Spalte.
  it.each(["alt-teiler", "alt-rings"] as const)(
    "zeigt in '%s' beide beteiligten Spalten und blendet den Ringteiler aus",
    (sort) => {
      const html = render(sort)
      expect(isHiddenOnMobile(html, "Beste Ringe")).toBe(false)
      expect(isHiddenOnMobile(html, "Best. Teiler korr.")).toBe(false)
      expect(isHiddenOnMobile(html, "Best. Ringteiler")).toBe(true)
    }
  )

  it("zeigt in der klassischen Teiler-Wertung den Teiler statt des Ringteilers", () => {
    const html = render("teiler")
    expect(isHiddenOnMobile(html, "Best. Teiler korr.")).toBe(false)
    expect(isHiddenOnMobile(html, "Best. Ringteiler")).toBe(true)
  })

  it.each(["rings", "ringteiler"] as const)(
    "lässt '%s' bei den klassischen Spalten (Ringe + Ringteiler)",
    (sort) => {
      const html = render(sort)
      expect(isHiddenOnMobile(html, "Beste Ringe")).toBe(false)
      expect(isHiddenOnMobile(html, "Best. Ringteiler")).toBe(false)
      expect(isHiddenOnMobile(html, "Best. Teiler korr.")).toBe(true)
    }
  )

  it.each(["alt-teiler", "alt-rings", "rings", "teiler", "ringteiler"] as const)(
    "stellt in '%s' keinen hervorgehobenen Wert in eine ausgeblendete Spalte",
    (sort) => {
      const cells = render(sort).split("<td").slice(1)
      const emphasizedButHidden = cells.filter(
        (cell) => cell.includes("font-medium text-foreground") && cell.includes(MOBILE_HIDDEN)
      )
      expect(emphasizedButHidden).toHaveLength(0)
    }
  )

  it("blendet die Serien-Spalte mobil aus (Mindestserien stehen dann am Namen)", () => {
    expect(isHiddenOnMobile(render("alt-teiler"), "Serien")).toBe(true)
  })
})

describe("SeasonStandingsTable — manuelles Sortieren", () => {
  it.each(["alt-teiler", "alt-rings"] as const)("macht die Spaltenköpfe in '%s' inert", (sort) => {
    const html = render(sort)
    // nur das „?“ darin ist ein Knopf
    for (const label of ["Beste Ringe", "Best. Teiler korr.", "Best. Ringteiler"]) {
      expect(headerCell(html, label)).not.toContain("cursor-pointer")
    }
  })

  it.each(["rings", "teiler", "ringteiler"] as const)(
    "lässt die Spaltenköpfe in '%s' klickbar",
    (sort) => {
      const html = render(sort)
      expect(headerCell(html, "Beste Ringe")).toContain("cursor-pointer")
    }
  )

  it("nennt die Sortierung über der Tabelle, klassisch die Spalte, nach der sie ordnet", () => {
    expect(render("alt-teiler")).toContain("Teiler/Ringe alternierend")
    expect(render("alt-rings")).toContain("Ringe/Teiler alternierend")
    expect(render("ringteiler")).toContain("Sortierung: Bester Ringteiler.")
    expect(render("teiler")).toContain("Sortierung: Bester Teiler.")
  })
})

describe("SeasonStandingsTable — Hilfe", () => {
  it("erklärt die Reihenfolge: klassisch und abwechselnd mit eigenem Thema", () => {
    expect(render("ringteiler")).toContain('data-help="season-order"')
    expect(render("ringteiler")).not.toContain('data-help="season-alternating"')
    expect(render("alt-rings")).toContain('data-help="season-alternating"')
    expect(render("alt-rings")).not.toContain('data-help="season-order"')
  })

  it.each(["ringteiler", "alt-teiler"] as const)(
    "hat in '%s' ein „?“ an Teiler und Ringteiler, gemischt mit dem korrigierten Teiler",
    (sort) => {
      const html = render(sort)
      expect(wholeHeaderCell(html, "Best. Ringteiler")).toContain('data-help="ringteiler"')
      expect(wholeHeaderCell(html, "Best. Teiler korr.")).toContain('data-help="corrected-teiler"')
      expect(html).not.toContain('data-help="teiler"')
    }
  )

  it("öffnet bei fester Disziplin das Thema Teiler", () => {
    const html = renderToStaticMarkup(
      createElement(SeasonStandingsTable, {
        entries: [makeEntry("Anton", 98, 12.0, 14.0, null)],
        minSeries: 2,
        sort: "ringteiler",
      })
    )
    expect(html).toContain('data-help="teiler"')
    expect(html).not.toContain('data-help="corrected-teiler"')
  })

  it.each(["ringteiler", "alt-rings"] as const)(
    "zeigt in der Vorschau ('%s') keine Hilfe und klassisch keine Zeile „Sortierung“",
    (sort) => {
      const html = renderToStaticMarkup(
        createElement(SeasonStandingsTable, {
          entries: [makeEntry("Anton", 98, 12.0, 14.0, sort === "alt-rings" ? "rings" : null)],
          minSeries: 2,
          sort,
          help: false,
        })
      )
      expect(html).not.toContain("data-help")
      expect(html.includes("Sortierung:")).toBe(sort === "alt-rings")
    }
  )
})

describe("SeasonStandingsTable — geteilte Plätze", () => {
  it("zeigt Teilnehmern ohne Serie denselben Platz, ohne Podiumsfarbe", () => {
    const withoutSeries = (name: string): SortedSeasonStandingsEntry => ({
      participantId: name,
      participantName: name,
      seriesCount: 0,
      requiredSeries: 2,
      meetsMinSeries: false,
      bestRings: null,
      bestRingsScoringType: null,
      bestRings_rank: null,
      bestCorrectedTeiler: null,
      bestTeiler_rank: null,
      bestRingteiler: null,
      bestRingteiler_rank: null,
      alternatingBy: null,
    })
    const html = renderToStaticMarkup(
      createElement(SeasonStandingsTable, {
        entries: [withoutSeries("Anton"), withoutSeries("Berta")],
        minSeries: 2,
        sort: "ringteiler",
      })
    )
    const badges = [
      ...html.matchAll(/<span class="inline-flex w-\[1\.25rem\][^"]*">(\d+)<\/span>/g),
    ]
    expect(badges.map((m) => m[1])).toEqual(["1", "1"])
    expect(html).not.toContain("bg-rank-1/20")
    // je Zeile der Grund einmal sichtbar bei den Ringen, bei Teiler und Ringteiler nur als Tooltip
    expect(html.match(/class="text-xs font-normal">noch keine Serie</g)).toHaveLength(2)
    expect(html.match(/title="noch keine Serie"/g)).toHaveLength(4)
  })

  it("gibt einer Zeile mit Serie auf Platz 1 die Podiumsfarbe", () => {
    const html = renderToStaticMarkup(
      createElement(SeasonStandingsTable, {
        entries: [makeEntry("Anton", 98, 12.0, 14.0, null)],
        minSeries: 2,
        sort: "ringteiler",
      })
    )
    expect(html).toContain("bg-rank-1/20")
  })
})

describe("SeasonStandingsTable — ohne Mindestzahl", () => {
  const row = (
    name: string,
    seriesCount: number,
    requiredSeries: number,
    rings: number | null
  ): SortedSeasonStandingsEntry => ({
    participantId: name,
    participantName: name,
    seriesCount,
    requiredSeries,
    meetsMinSeries: seriesCount >= requiredSeries,
    bestRings: rings,
    bestRingsScoringType: rings === null ? null : "WHOLE",
    bestRings_rank: null,
    bestCorrectedTeiler: rings === null ? null : 5,
    bestTeiler_rank: null,
    bestRingteiler: rings === null ? null : 105 - rings,
    bestRingteiler_rank: null,
    alternatingBy: null,
  })

  const html = renderToStaticMarkup(
    createElement(SeasonStandingsTable, {
      entries: [row("Anna", 1, 1, 98), row("Gerd", 20, 20, 95), row("Lea", 0, 1, null)],
      minSeries: 20,
      sort: "rings",
    })
  )

  it("zeigt die Mindestzahl der Zeile: 1/1 und 20/20 grün mit ✓, 0/1 rot ohne: nicht nur Grün gegen Rot", () => {
    const check = '<svg[^>]*lucide-check[^>]*aria-label="erreicht"><path[^>]*></path></svg>'
    expect(html).toMatch(new RegExp(`text-success">${check}1/1</span>`))
    expect(html).toMatch(new RegExp(`text-success">${check}20/20</span>`))
    expect(html).toContain(
      '<span class="inline-flex items-center gap-1 text-destructive">0/1</span>'
    )
    expect(html.match(/aria-label="erreicht"/g)).toHaveLength(2)
    expect(html).not.toContain(">1/20<")
  })

  it("die Ausnahme mit Serie steht nicht grau, nur die Zeile ohne Serie trägt den Zusatz am Telefon", () => {
    expect(html).toContain('<span class="ml-1.5 text-xs sm:hidden">(0/1)</span>')
    expect(html.match(/sm:hidden">\(/g)).toHaveLength(1)
  })
})
