import { describe, expect, it } from "vitest"

import { separation, weakest } from "./color-vision"

describe("separation", () => {
  it("Referenzwerte: Ringwerte 8 gegen 7 und warning gegen destructive bei Deuteranopie", () => {
    // Ringwerte 8 gegen 7: das knappste Paar der Skala, bei Deuteranopie
    expect(separation("#1fa3c8", "#7c5cd6").deutan).toBeCloseTo(13.5, 1)
    // warning gegen destructive, hell: bei Deuteranopie fast gleich
    expect(separation("#8a6100", "#b8352a").deutan).toBeCloseTo(1.6, 1)
  })

  it("gleiche Farben liegen 0 auseinander, Schwarz und Weiß 100", () => {
    expect(separation("#3fb6ff", "#3fb6ff")).toEqual({ normal: 0, protan: 0, deutan: 0, tritan: 0 })
    expect(separation("#000000", "#ffffff").normal).toBeCloseTo(100, 0)
  })

  it("weakest nimmt die kleinste der drei Schwächen, nicht das normale Sehen", () => {
    expect(weakest({ normal: 1, protan: 9, deutan: 7, tritan: 8 })).toBe(7)
  })

  it("lehnt Farben ab, die nicht #rrggbb sind", () => {
    expect(() => separation("rgba(0,0,0,.5)", "#000000")).toThrow()
  })
})
