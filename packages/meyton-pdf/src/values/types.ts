// Was ein Meyton-Ausdruck an Werten zeigt, so wie er es zeigt. Jedes Feld ist null, wenn der Ausdruck es nicht trägt
// oder der Leser es nicht erkennt; geraten wird nichts. Zahlen mit einer Nachkommastelle stehen als ganze Zehntel
// (92,7 → 927), Längen in mm wie gedruckt, Lagen im Trefferbild in Koordinaten des PDFs (Punkt, y nach oben).

/** eine gedruckte Zahl in Zehnteln und mit ihrer Schreibweise: „97“ → { tenths: 970, decimals: 0 }, „99.9“ → { 999, 1 } */
export interface PrintedNumber {
  tenths: number
  decimals: 0 | 1
}

/**
 * eine gedruckte Summe roh: „88 (92.7)“, „294.0 (279)“, „343“, „(361.9)“. Was davon Ringe und was Zehntel sind, sagt
 * erst die Deutung (`notation.ts`): Freihand druckt Ringe zuerst, Auflage Zehntel zuerst.
 */
export interface PrintedSum {
  first: PrintedNumber | null
  second: PrintedNumber | null
}

/** ein Teiler mit seiner Schussnummer, „171.4 (10.)“ → { value: 171.4, shot: 10 } */
export interface TeilerRef {
  value: number
  shot: number
}

/** Trefferlage in mm, rechts und hoch positiv */
export interface CenterMm {
  x: number
  y: number
}

/** „Streuwert: 10.88, horizontal: 11.90, vertikal: 9.77“ */
export interface SpreadValue {
  overall: number
  horizontal: number | null
  vertical: number | null
}

/** ein Wert je Schuss in Zehnteln (104 = 10,4), mit Stern für den Innenzehner */
export interface ShotValue {
  series: number
  value: number
  innerTen: boolean
  /** Teiler des Schusses, nur in Layouts, die ihn je Schuss drucken („9.6 912T“) */
  teiler: number | null
}

export interface SeriesValues {
  number: number
  sum: PrintedSum | null
  /** die Werte dieser Serie in der Reihenfolge des Ausdrucks */
  shots: ShotValue[]
  bestTeiler: TeilerRef[] | null
  hitCircleMm: number | null
  centerMm: CenterMm | null
  spread: SpreadValue | null
}

export interface PointPt {
  x: number
  y: number
}

export interface BoxPt {
  left: number
  bottom: number
  right: number
  top: number
}

/** ein gezeichneter Treffer: Mitte des Kreises oder Kreuzes, `index` in der Reihenfolge der Zeichnung (0 = erster) */
export interface DrawnHole extends PointPt {
  index: number
}

/** eine Schussnummer im Trefferbild, Mitte des Textes */
export interface DrawnLabel extends PointPt {
  shot: number
}

/** ein Trefferbild: Scheibe mit Ringen, Treffern und Nummern */
export interface Picture {
  /** Rahmen des Bilds; null, wenn keiner gezeichnet ist */
  frame: BoxPt | null
  /** gemeinsame Mitte der Ringe */
  center: PointPt
  /** Durchmesser der Ringe, absteigend, ohne Doppelte */
  ringDiametersPt: number[]
  /** Größe der Treffer (Kreis im Kaliber oder Kreuz); null ohne Treffer */
  holeDiameterPt: number | null
  holeShape: "circle" | "cross" | null
  holes: DrawnHole[]
  labels: DrawnLabel[]
}

export interface PrintoutValues {
  discipline: string | null
  /** Modus beim Druck, etwa „Probe“, „Wertung“, „Training“ */
  mode: string | null
  /**
   * Name vor der #Nummer im Kopf; nur zum Erkennen, welche Ausdrucke einer Sammlung zum selben Schützen gehören. Nie
   * speichern oder ausgeben (ADR-029).
   */
  shooter: string | null
  /** „StandNr: 10“ → "10" */
  stand: string | null
  /** „initialisiert“ im Fuß als Wanduhr der Anlage ohne Zone, „2026-10-16T18:32“; nur im Layout mit Trefferkreis */
  initialized: string | null
  result: PrintedSum | null
  /** Zeile „Serien:“ roh: ganze Ringe bei Freihand, Zehntel bei Auflage */
  seriesList: PrintedNumber[] | null
  /** Zeile „Zähler:“ */
  counts: number[] | null
  innerTens: number | null
  bestTeiler: TeilerRef[] | null
  widestTeiler: TeilerRef[] | null
  hitCircleMm: number | null
  centerMm: CenterMm | null
  spread: SpreadValue | null
  series: SeriesValues[]
  /** alle Werte je Schuss in der Reihenfolge des Ausdrucks */
  shots: ShotValue[]
  /** Trefferbilder in der Reihenfolge der Zeichnung; meist zuerst die ganze Scheibe, dann je Serie eins */
  pictures: Picture[]
  /** die erkannten Beschriftungen, in der Reihenfolge des Ausdrucks */
  layout: string[]
  /** Seiten, aus denen die Werte stammen */
  pages: number
  /** auf einer späteren Seite steht ein Kopf mit Beschriftungen: ein zweiter Ausdruck in derselben Datei */
  laterPageHead: boolean
}
