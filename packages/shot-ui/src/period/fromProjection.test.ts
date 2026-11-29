import { describe, expect, it } from "vitest"

import { cardProjection, projectCard } from "@vereinsheim/shot-core/projection"
import { LP_10M } from "@vereinsheim/shot-core/targets"

import { fromProjection } from "./fromProjection"
import { periodCard } from "./testSeason"

describe("fromProjection: der Ringverlust geht mit", () => {
  const card = periodCard("a", 3, [100, 98, 95, 101, 97, 99, 96, 102, 94, 100], { spreadUm: 900 })
  const projected = projectCard(card)

  it("mit Ringverlust in der Projektion derselbe am Eintrag", () => {
    const projection = cardProjection(card, LP_10M)
    expect(projection.ringLoss).toMatchObject({ n: 10 })
    expect(fromProjection({ ...projected, projection }).ringLoss).toEqual(projection.ringLoss)
  })

  it("ohne Ringverlust kein Schlüssel: null (kein Scheibenbild) und eine Projektion vor Version 8", () => {
    expect(projected.projection.ringLoss).toBeNull()
    expect(fromProjection(projected)).not.toHaveProperty("ringLoss")
    const { ringLoss: _ringLoss, ...old } = projected.projection
    expect(fromProjection({ ...projected, projection: old })).not.toHaveProperty("ringLoss")
  })
})
