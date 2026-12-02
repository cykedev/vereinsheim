import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { LG_10M } from "@vereinsheim/shot-core/targets"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {} }) }))
vi.mock("@/lib/card-discipline-actions", () => ({
  setCardDiscipline: async () => ({ success: true }),
}))
vi.mock("@/lib/share-actions", () => ({
  shareCard: async () => ({ success: true }),
  stopSharingCard: async () => ({ success: true }),
}))
vi.mock("@/lib/fetch-card/actions", () => ({ stopCardFetch: async () => ({ success: true }) }))
vi.mock("@/lib/card-place-actions", () => ({ setCardPlace: async () => ({ success: true }) }))
vi.mock("@/lib/card-count-actions", () => ({ setCardCounts: async () => ({ success: true }) }))
vi.mock("@/lib/evidence/actions", () => ({
  attachEvidence: async () => ({ success: true }),
  removeEvidence: async () => ({ success: true }),
}))
vi.mock("@/lib/excluded-shots/actions", () => ({
  setExcludedShots: async () => ({ success: true, data: { out: 0, back: 0 } }),
}))
vi.mock("@/lib/trash-actions", () => ({
  deleteCard: async () => ({ success: true }),
  restoreCard: async () => ({ success: true }),
}))

const { CardActions } = await import("./CardActions")

type Props = Parameters<typeof CardActions>[0]
const render = (
  fetch: Props["fetch"],
  entry: Props["entry"] = null,
  evidence: Props["evidence"] = []
) =>
  renderToStaticMarkup(
    createElement(CardActions, {
      cardId: "c1",
      when: "Di 13.10.2026 · 19:12",
      timeZone: "Europe/Berlin",
      discipline: {
        current: "LP 40",
        family: "Luftpistole",
        scoring: "rings",
        stand: null,
        options: [],
      },
      fetch,
      entry,
      evidence,
      share: null,
      onShareChange: () => {},
      back: "/cards",
    })
  )
/** der Text einer Zeile ohne Markup */
const rowText = (html: string, attribute: string) =>
  (html.match(new RegExp(`<div ${attribute}[\\s\\S]*?(?=<div data-card-|$)`))?.[0] ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()

describe("Kasten „Diese Scheibe“", () => {
  it("ein Kasten mit Überschrift, darin Disziplin, Teilen, Löschen in dieser Reihenfolge", () => {
    const html = renderToStaticMarkup(
      createElement(CardActions, {
        cardId: "c1",
        when: "Di 13.10.2026 · 19:12",
        timeZone: "Europe/Berlin",
        discipline: {
          current: "LP 40",
          family: "Luftpistole",
          scoring: "rings",
          stand: null,
          options: [],
        },
        fetch: null,
        share: null,
        onShareChange: () => {},
        back: "/cards",
      })
    )
    expect(html).toMatch(
      /^<section data-card-actions="true" aria-labelledby="card-actions-title" class="[^"]*rounded-2xl[^"]*bg-card/
    )
    expect(html).toMatch(/<h2 id="card-actions-title"[^>]*>Diese Scheibe<\/h2>/)
    const order = [
      "data-card-discipline",
      "data-card-counts",
      "data-share-card",
      "data-delete-card",
    ].map((a) => html.indexOf(a))
    expect(order.every((i) => i > 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(html).toContain("Danach liegt die Scheibe 30 Tage im Papierkorb im Profil.")
    expect(html).toMatch(/<button[^>]*aria-label="Scheibe löschen"[^>]*>[\s\S]*?Löschen<\/button>/)
  })

  it("Ausdruck und Holen vor Disziplin, Teilen, Löschen", () => {
    const html = render({
      hex: "ff914420",
      printouts: [
        {
          id: "cp1",
          printedAtMs: Date.UTC(2026, 9, 13, 17, 52),
          unreadable: false,
          mismatch: false,
        },
      ],
      request: {
        id: 7,
        status: "open",
        filled: false,
        printoutValues: false,
        hex: "ff914420",
        day: "2026-10-13",
      },
    })
    const order = [
      "data-card-printout",
      "data-card-fetch",
      "data-card-discipline",
      "data-share-card",
      "data-delete-card",
    ].map((a) => html.indexOf(a))
    expect(order.every((i) => i > 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(rowText(html, "data-card-fetch")).toContain("wartet auf die Anlage")
    expect(rowText(html, "data-card-fetch")).toContain("Nicht mehr holen")
    expect(rowText(html, "data-card-fetch")).toContain(
      "Spiegel holt die Werte, sobald die Anlage läuft."
    )
  })

  it("wartet mit Werten vom Ausdruck: die Anlage bringt Messwerte und Zeiten", () => {
    const html = render({
      hex: "ff914420",
      printouts: [],
      request: {
        id: 7,
        status: "open",
        filled: false,
        printoutValues: true,
        hex: "ff914420",
        day: "2026-10-13",
      },
    })
    expect(rowText(html, "data-card-fetch")).toContain(
      "Die Werte sind vom Ausdruck. Spiegel holt die Messwerte und Zeiten, sobald die Anlage läuft."
    )
  })

  it("ohne ID und ohne Ausdruck keine Zeile „Ausdruck“, ohne Auftrag keine „Von der Anlage“", () => {
    const html = render({ hex: null, printouts: [], request: null })
    expect(html).not.toContain("data-card-printout")
    expect(html).not.toContain("data-card-fetch")
  })

  it("passt nicht zum Ausdruck: Zustand, Satz und „Entfernen“", () => {
    const html = render({
      hex: "ff914420",
      printouts: [],
      request: {
        id: 7,
        status: "printMismatch",
        filled: false,
        printoutValues: false,
        hex: "ff914420",
        day: "2026-10-13",
      },
    })
    expect(html).toContain('data-fetch-status="printMismatch"')
    const row = rowText(html, "data-card-fetch")
    expect(row).toContain("passt nicht zum Ausdruck")
    expect(row).toContain("Die Scheibe der Anlage begann nach dem Druck oder hat andere Werte.")
    expect(row).toContain("Entfernen")
    expect(row).not.toContain("Nicht mehr holen")
  })

  it("offen und gefüllt: „geholt, wird noch ergänzt“ ohne Knopf", () => {
    const html = render({
      hex: "ff914420",
      printouts: [],
      request: {
        id: 7,
        status: "open",
        filled: true,
        printoutValues: false,
        hex: "ff914420",
        day: "2026-10-13",
      },
    })
    const row = rowText(html, "data-card-fetch")
    expect(row).toBe("Von der Anlage geholt, wird noch ergänzt")
  })
})

describe("Eintrag und Ort je Herkunft", () => {
  const manual = { entered: { from: "manual" as const, editable: true }, place: null, places: [] }
  const pdf = { entered: null, place: null, places: [] }

  it("eingetragen: „Eintrag“ zuerst, mit „Ändern“ zum Formular; danach die Ort-Zeile", () => {
    const html = render(null, { ...manual, place: "Halle" })
    expect(html.indexOf("data-card-entry")).toBeLessThan(html.indexOf("data-card-place"))
    expect(html.indexOf("data-card-place")).toBeLessThan(html.indexOf("data-card-discipline"))
    expect(rowText(html, 'data-card-entry="manual"')).toContain("Eintrag Von Hand eingetragen")
    expect(html).toContain('href="/cards/c1/edit"')
    expect(html).toMatch(/data-place-name[^>]*>Halle</)
    expect(html).toContain('aria-label="Ort ändern"')
  })

  it("aus Treffsicher, nicht ganz zu zeigen: ohne „Ändern“ am Eintrag, mit Ort-Zeile", () => {
    const html = render(null, {
      entered: { from: "treffsicher", editable: false },
      place: null,
      places: [],
    })
    expect(rowText(html, 'data-card-entry="treffsicher"')).toContain("Aus Treffsicher übernommen")
    expect(html).not.toContain("/edit")
    expect(html.indexOf("data-card-entry")).toBeLessThan(html.indexOf("data-card-place"))
    expect(rowText(html, "data-card-place")).toContain("Ort Kein Ort angegeben")
    expect(html).toContain('aria-label="Ort ändern"')
  })

  it("vom Ausdruck: Ort mit „Ändern“, ohne Ort der Satz, kein Eintrag", () => {
    const html = render(null, pdf)
    expect(html).not.toContain("data-card-entry")
    expect(rowText(html, "data-card-place")).toContain("Ort Kein Ort angegeben")
    expect(html).toContain('aria-label="Ort ändern"')
    expect(render(null, { ...pdf, place: "Halle" })).toMatch(/data-place-name[^>]*>Halle</)
  })

  it("von der Anlage: weder Eintrag noch Ort", () => {
    const html = render(null, null)
    expect(html).not.toContain("data-card-entry")
    expect(html).not.toContain("data-card-place")
  })
})

describe("Belege", () => {
  const photo = {
    id: "cevidence00000000000000001",
    kind: "photo" as const,
    name: "Ergebnisliste Kreisliga Luftpistole Seite 1 von 2.jpg",
    size: 1_234_567,
    storedAtMs: Date.UTC(2026, 9, 28, 10),
  }
  const pdf = {
    id: "cevidence00000000000000002",
    kind: "pdf" as const,
    name: "Liste.pdf",
    size: 240_000,
    storedAtMs: Date.UTC(2026, 9, 29, 10),
  }
  const printout = {
    hex: "ff914420",
    printouts: [
      { id: "cp1", printedAtMs: Date.UTC(2026, 9, 13, 17, 52), unreadable: false, mismatch: false },
    ],
    request: null,
  }
  const before = (html: string, names: string[]) => {
    const order = names.map((a) => html.indexOf(a))
    expect(order.every((i) => i > 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  }

  it("an einer Scheibe der Anlage: leerer Satz und Knopf, vor der Disziplin", () => {
    const html = render(null, null)
    expect(rowText(html, 'data-card-evidence="0"')).toBe(
      "Belege Fotos oder PDFs zu dieser Scheibe, etwa eine Ergebnisliste. Foto oder PDF anhängen"
    )
    before(html, ["data-card-evidence", "data-card-discipline"])
    expect(html).toMatch(/<input[^>]*id="card-evidence-file"[^>]*multiple=""/)
    expect(html).toContain('accept="image/*,application/pdf"')
    expect(html).not.toContain("data-evidence-list")
  })

  it("dieselbe Stelle je Herkunft: Eintrag → Ort → Belege → Disziplin, Ausdruck → Ort → Belege → Disziplin", () => {
    before(render(null, { entered: { from: "manual", editable: true }, place: null, places: [] }), [
      "data-card-entry",
      "data-card-place",
      "data-card-evidence",
      "data-card-discipline",
    ])
    before(render(printout, { entered: null, place: null, places: [] }), [
      "data-card-printout",
      "data-card-place",
      "data-card-evidence",
      "data-card-discipline",
    ])
  })

  it("zwei Dateien: Zahl, Namen, Art, Größe, Tag; Vorschau nur beim Foto, Links in einem neuen Tab", () => {
    const html = render(null, null, [photo, pdf])
    const row = rowText(html, 'data-card-evidence="2"')
    expect(row).toContain("Belege 2 Dateien")
    expect(row).toContain(`${photo.name} Foto · 1,2 MB · Mi 28.10.2026`)
    expect(row).toContain("PDF Liste.pdf PDF · 0,2 MB · Do 29.10.2026")
    const images = html.match(/<img[^>]*>/g) ?? []
    expect(images).toHaveLength(1)
    expect(images[0]).toContain('src="/api/evidence/cevidence00000000000000001"')
    expect(images[0]).toContain('loading="lazy"')
    expect(images[0]).toContain('alt=""')
    expect(html).toMatch(
      /data-evidence-kind="pdf"[\s\S]*?<span aria-hidden="true"[^>]*>PDF<\/span>/
    )
    for (const id of [photo.id, pdf.id])
      expect(html).toMatch(
        new RegExp(`<a href="/api/evidence/${id}" target="_blank" rel="noopener"`)
      )
    expect(html).toContain(`aria-label="${photo.name} entfernen"`)
    expect(html).toContain('aria-label="Liste.pdf entfernen"')
  })

  it("ohne Namen heißt ein Beleg Foto oder PDF", () => {
    const html = render(null, null, [{ ...photo, name: null }])
    expect(html).toMatch(/data-evidence-name="true"[^>]*>Foto</)
    expect(html).toContain('aria-label="Foto entfernen"')
  })

  it("mit 10 Belegen der Satz zur Grenze und kein Knopf", () => {
    const ten = Array.from({ length: 10 }, (_, i) => ({
      ...photo,
      id: `cevidence0000000000000001${i}`,
    }))
    const html = render(null, null, ten)
    expect(rowText(html, 'data-card-evidence="10"')).toContain(
      "10 Dateien, mehr gehen nicht an eine Scheibe. Entferne eine, um eine neue anzuhängen."
    )
    expect(html).not.toContain("card-evidence-file")
    expect(html).not.toContain("Foto oder PDF anhängen")
  })
})

describe("Zeilen anderer Teile", () => {
  it("stehen ganz oben im Kasten, mit Link als Aktion", () => {
    const html = renderToStaticMarkup(
      createElement(CardActions, {
        cardId: "c1",
        when: "Di 13.10.2026 · 19:12",
        timeZone: "Europe/Berlin",
        discipline: {
          current: "LP 40",
          family: "Luftpistole",
          scoring: "rings",
          stand: null,
          options: [],
        },
        fetch: null,
        entry: null,
        share: null,
        onShareChange: () => {},
        back: "/cards",
        lines: [
          {
            key: "diary",
            title: "Tagebuch",
            state: "Im Eintrag vom Di 13.10.",
            href: "/diary/e1",
            action: "Eintrag öffnen",
          },
        ],
      })
    )
    expect(html).toContain('data-part-line="diary"')
    expect(html).toMatch(/<a [^>]*href="\/diary\/e1"[^>]*>Eintrag öffnen<\/a>/)
    expect(html.indexOf("data-part-line")).toBeLessThan(html.indexOf("data-card-discipline"))
  })

  it("Mitzählen: ob die Scheibe zählt, mit der Aktion, die das umstellt", () => {
    const counts = (excluded: boolean) =>
      renderToStaticMarkup(
        createElement(CardActions, {
          cardId: "c1",
          when: "Di 13.10.2026 · 19:12",
          timeZone: "Europe/Berlin",
          discipline: {
            current: "LP 40",
            family: "Luftpistole",
            scoring: "rings",
            stand: null,
            options: [],
          },
          fetch: null,
          excluded,
          share: null,
          onShareChange: () => {},
          back: "/cards",
        })
      )
    const counted = counts(false)
    // die Zeile „Teilen“ folgt (`data-share-card`): nur der Anfang zählt
    expect(rowText(counted, "data-card-counts")).toMatch(
      /^Mitzählen Zählt im Fortschritt, für Rekorde und Ziele\. Nicht mitzählen Teilen/
    )
    expect(counted).toMatch(/<button[^>]*aria-label="Scheibe nicht mitzählen"/)
    expect(counted).not.toContain("data-excluded")
    const excluded = counts(true)
    expect(rowText(excluded, "data-card-counts")).toMatch(
      /^Mitzählen Zählt nicht\. Die Scheibe bleibt in der Liste und im Tagebuch\. Wieder mitzählen Teilen/
    )
    expect(excluded).toMatch(/<button[^>]*aria-label="Scheibe wieder mitzählen"/)
    expect(excluded).toContain('data-excluded="true"')
  })
})

describe("Zeile „Schüsse“ (SF-12)", () => {
  const choice = (number: number, out = false) => ({
    fingerprint: `f${number}`,
    number,
    firedAtMs: Date.UTC(2026, 11, 1, 19, 4) + number * 40_000,
    decimalTenths: 95,
    ring: 9,
    xUm: number * 100,
    yUm: 0,
    out,
    pauseBeforeMs: null,
  })
  const withShots = (shots: Props["shots"]) =>
    renderToStaticMarkup(
      createElement(CardActions, {
        cardId: "c1",
        when: "Di 1.12.2026 · 20:04",
        timeZone: "Europe/Berlin",
        discipline: {
          current: "LG 40",
          family: "Luftgewehr",
          scoring: "decimal",
          stand: null,
          options: [],
        },
        fetch: null,
        shots,
        share: null,
        onShareChange: () => {},
        back: "/cards",
      })
    )

  it("nach „Disziplin“, vor „Mitzählen“; alle zählen", () => {
    const html = withShots({ choices: [1, 2, 3].map((n) => choice(n)), target: LG_10M })
    expect(html.indexOf("data-card-discipline")).toBeLessThan(html.indexOf("data-card-shots"))
    expect(html.indexOf("data-card-shots")).toBeLessThan(html.indexOf("data-card-counts"))
    expect(rowText(html, "data-card-shots")).toContain(
      "Schüsse Alle 3 Schüsse zählen. Herausnehmen"
    )
    expect(html).toContain('aria-label="Schüsse herausnehmen"')
  })

  it("mit herausgenommenen: Zahl und Zeit, Knopf „Ändern“", () => {
    const html = withShots({
      choices: [choice(1), choice(2, true), choice(3, true)],
      target: LG_10M,
    })
    expect(html).toContain('data-shots-out="2"')
    expect(rowText(html, "data-card-shots")).toContain(
      "2 Schüsse von 20:05 bis 20:06 Uhr herausgenommen. Sie zählen nirgends. Ändern"
    )
    expect(html).toContain('aria-label="Herausgenommene Schüsse ändern"')
  })

  it("ohne gemessene Schüsse keine Zeile", () => {
    expect(withShots(null)).not.toContain("data-card-shots")
    expect(withShots({ choices: [], target: LG_10M })).not.toContain("data-card-shots")
  })
})
