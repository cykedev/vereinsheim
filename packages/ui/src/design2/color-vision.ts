// Wie weit zwei Farben auseinanderliegen, mit normalem Sehen und bei den drei Farbschwächen: Protanopie und
// Deuteranopie (Rot-Grün) und Tritanopie (Blau-Gelb). Simulation nach Machado, Oliveira und Fernandes (2009) bei voller
// Schwere in linearem RGB, Abstand als euklidische Distanz in OKLab × 100. Ab 8 sind zwei Farben gut zu trennen, unter
// 6 fallen sie zusammen. Rein, ohne DOM: für Tests der Tokens.

type Rgb = readonly [number, number, number]
type Matrix = readonly [Rgb, Rgb, Rgb]

const MACHADO: Record<"protan" | "deutan" | "tritan", Matrix> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
}

function linear(hex: string): Rgb {
  const h = hex.replace(/^#/, "")
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`keine Farbe als #rrggbb: ${hex}`)
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return [r, g, b]
}

const clamp = (v: number) => Math.max(0, Math.min(1, v))

function simulate([r, g, b]: Rgb, m: Matrix): Rgb {
  return [0, 1, 2].map((i) => clamp(m[i][0] * r + m[i][1] * g + m[i][2] * b)) as unknown as Rgb
}

function oklab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

const distance = (a: Rgb, b: Rgb) => {
  const [x, y] = [oklab(a), oklab(b)]
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
}

export interface Separation {
  normal: number
  protan: number
  deutan: number
  tritan: number
}

/** der Abstand zweier Farben (#rrggbb) mit normalem Sehen und je Farbschwäche */
export function separation(a: string, b: string): Separation {
  const [x, y] = [linear(a), linear(b)]
  const under = (m: Matrix) => distance(simulate(x, m), simulate(y, m))
  return {
    normal: distance(x, y),
    protan: under(MACHADO.protan),
    deutan: under(MACHADO.deutan),
    tritan: under(MACHADO.tritan),
  }
}

/** der kleinste Abstand über die drei Farbschwächen */
export const weakest = (s: Separation) => Math.min(s.protan, s.deutan, s.tritan)
