import { describe, expect, it } from "vitest"

import { OLD_WORDS } from "../admin/consequences"
import {
  chosenCount,
  foldText,
  pauseText,
  savedToast,
  shotsOutState,
  shotsState,
  SHOTS_TEXTS,
  timeSpan,
} from "./texts"

describe("Texte zu „Schüsse herausnehmen“", () => {
  it("Zustand der Zeile wie im Konzept", () => {
    expect(shotsState(42)).toBe("Alle 42 Schüsse zählen.")
    expect(shotsState(1)).toBe("Der Schuss zählt.")
    expect(shotsOutState(["20:58", "20:58"])).toBe(
      "2 Schüsse von 20:58 Uhr herausgenommen. Sie zählen nirgends."
    )
    expect(shotsOutState(["20:12", "20:58"])).toBe(
      "2 Schüsse von 20:12 bis 20:58 Uhr herausgenommen. Sie zählen nirgends."
    )
    expect(shotsOutState(["20:58"])).toBe(
      "1 Schuss von 20:58 Uhr herausgenommen. Er zählt nirgends."
    )
    expect(shotsOutState([null])).toBe("1 Schuss herausgenommen. Er zählt nirgends.")
  })

  it("Zeit, Pause, Fuß und Meldungen", () => {
    expect(timeSpan([])).toBeNull()
    expect(timeSpan(["20:41", null])).toBeNull()
    expect(pauseText(15 * 60_000)).toBe("15 Minuten Pause")
    expect(pauseText(60_000)).toBe("1 Minute Pause")
    expect(pauseText(20_000)).toBe("Pause")
    expect(foldText(1, 37)).toBe("Schuss 1 bis 37")
    expect(chosenCount(2)).toBe("2 gewählt")
    expect(savedToast({ out: 2, back: 0 })).toBe("2 Schüsse herausgenommen.")
    expect(savedToast({ out: 0, back: 1 })).toBe("1 Schuss wieder aufgenommen.")
    expect(savedToast({ out: 1, back: 1 })).toBe("Herausgenommene Schüsse geändert.")
  })

  it("Schreibregeln: keine alten Wörter, keine Semikolons", () => {
    const all = [
      ...Object.values(SHOTS_TEXTS),
      shotsState(42),
      shotsOutState(["20:12", "20:58"]),
      pauseText(900_000),
      savedToast({ out: 2, back: 0 }),
      savedToast({ out: 1, back: 1 }),
    ]
    for (const text of all) expect(text).not.toMatch(OLD_WORDS)
  })
})
