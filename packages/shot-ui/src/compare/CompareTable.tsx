"use client"

import { cn } from "@vereinsheim/lib/utils"
import { helpForMetric } from "@vereinsheim/shot-help/lookup"
import { Check, ChevronDown } from "lucide-react"
import { useId, useState, type ReactNode } from "react"

import { formatValue, unitText } from "../format"
import { HelpButton } from "../help/HelpButton"
import { SIDE_COLORS, SideMark } from "./ComparePicture"
import type { CompareModel, CompareRow } from "./model"
import {
  goldSide,
  missingReason,
  positionClear,
  positionValue,
  rowDetail,
  tableNote,
} from "./words"

/** Gold für den klar besseren Wert: getönt mit Rahmen und ✓, die Schrift bleibt in ihrer Farbe */
const GOLD = "rounded-md bg-gold-wash px-1.5 ring-1 ring-gold-line"
/** das ✓ vor einem klaren Unterschied: Gold allein sagt es bei Farbschwäche nicht */
const CLEAR_MARK = (
  <Check aria-hidden="true" strokeWidth={3} className="mr-0.5 inline size-3 align-[-1px]" />
)
/** eine Zelle; die Linie trägt die ganze Zeile, damit sie zwischen den Spalten nicht abreißt */
const CELL = "py-2"
const NUMBER = "text-right font-display text-[15px] font-semibold tabular-nums"

/** die Erklärung der Tabelle: bei zwei Scheiben die des Schussvergleichs, sonst die der Zeiträume */
const rowHelp = (model: Pick<CompareModel, "unit">) =>
  model.unit === "shot" ? "scheibe-vergleich" : "zeitraum-vergleich"

/**
 * eine Zahl ohne Einheit (die steht beim Namen der Zeile, so sind alle Zahlen gleich gebaut), in Gold, wenn sie klar
 * besser ist; ohne Wert „–“ mit Grund, für Screenreader und als Tooltip
 */
function Value({
  row,
  value,
  gold,
  side,
}: {
  row: CompareRow
  value: number | null
  gold: boolean
  /** die Seite der Spalte: Fehlen ihr die Einzelschüsse, steht ihr Grund */
  side: CompareModel["a"]
}) {
  if (value === null) {
    const reason = missingReason(row, side)
    return (
      <span title={reason} className="text-muted-foreground">
        –<span className="sr-only"> {reason}</span>
      </span>
    )
  }
  return (
    <span data-gold={gold || undefined} className={cn(gold && GOLD)}>
      {gold && CLEAR_MARK}
      {formatValue(value, row.decimals)}
      {gold && <span className="sr-only"> (klar besser)</span>}
    </span>
  )
}

/** Kopf einer Spalte: der kurze Name der Seite mit dem Zeichen ihrer Farbe und Form */
function Head({ side, name }: { side: "a" | "b"; name: string }) {
  return (
    <span className="flex items-center justify-end gap-1.5 pb-1.5 text-right text-[12px] leading-tight font-semibold [overflow-wrap:anywhere] text-foreground-2">
      <SideMark side={side} color={SIDE_COLORS[side]} />
      {name}
    </span>
  )
}

/**
 * eine Zeile der Tabelle. Bei Gruppen ist die ganze Zeile ein Knopf, der darunter ein Feld aufklappt: über wie viele
 * Scheiben, der Abstand, das Urteil und das „?“ der Kennzahl (`rowDetail`). Ein Knopf mit `aria-expanded` und
 * `aria-controls` statt `details`: Die Zeile steht im Raster der Tabelle, Enter und Leertaste kommen vom Knopf. Bei zwei
 * Scheiben gibt es nichts aufzuklappen, die Zeile ist nur Text.
 */
function Row({
  row,
  model,
  open,
  onToggle,
  onHelp,
}: {
  row: CompareRow
  model: CompareModel
  open: boolean
  onToggle: () => void
  onHelp: (id: string) => void
}) {
  const fieldId = useId()
  const gold = goldSide(row)
  const detail = rowDetail(row, model)
  const help = helpForMetric(row.key)?.id
  const cells: ReactNode = (
    <>
      <span className={cn(CELL, "flex items-baseline gap-1.5 text-[14px]")}>
        <span>
          {row.label}
          {unitText(row.unit) && (
            <span className="ml-1.5 text-[12px] text-muted-foreground">{unitText(row.unit)}</span>
          )}
        </span>
        {detail !== null && (
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-3.5 shrink-0 self-center text-muted-foreground transition-transform motion-reduce:transition-none",
              open && "rotate-180"
            )}
          />
        )}
      </span>
      <span className={cn(CELL, NUMBER)}>
        <Value row={row} value={row.a} gold={gold === "a"} side={model.a} />
      </span>
      <span className={cn(CELL, NUMBER)}>
        <Value row={row} value={row.b} gold={gold === "b"} side={model.b} />
      </span>
    </>
  )
  return (
    <div
      data-compare-row={row.key}
      className="col-span-3 grid grid-cols-subgrid border-t border-border"
    >
      {detail === null ? (
        cells
      ) : (
        <>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={fieldId}
            onClick={onToggle}
            className="col-span-3 -mx-2 grid cursor-pointer grid-cols-subgrid rounded-md px-2 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {cells}
          </button>
          <div
            id={fieldId}
            data-compare-detail
            hidden={!open}
            className="col-span-3 pb-2 text-[12.5px] text-muted-foreground"
          >
            <p className="flex items-center gap-1.5">
              <span className="tabular-nums">{detail}</span>
              {help && <HelpButton label={row.label} helpId={help} onClick={() => onHelp(help)} />}
            </p>
          </div>
        </>
      )}
    </div>
  )
}

/**
 * Die Zahlen beider Seiten in einer Tabelle: alle Kacheln des Fortschritts und die Lage. Ø je Schuss und Streuung tragen
 * den Vergleich der Seite (bei zwei Scheiben Schuss für Schuss), die übrigen Zahlen bei Gruppen ihren je Scheibe. Ein
 * klar besserer Wert steht in Gold, die Regel dafür einmal unter der Tabelle; liegen die Mitten klar auseinander, der
 * Abstand. Die Spalten heißen nach den Seiten („6 Monate“, „davor“) und sind gleich breit; die Einheit steht beim Namen
 * der Zeile. Die Lage ist eine Zahl für beide Seiten und steht deshalb als eigene Zeile unter den Spalten. Bei Gruppen
 * klappt jede Zeile auf Tipp auf (`Row`); `defaultOpen` öffnet Zeilen nach ihrem Schlüssel von Anfang an.
 */
export function CompareTable({
  model,
  onHelp,
  defaultOpen = [],
  className,
}: {
  model: CompareModel
  onHelp: (id: string) => void
  defaultOpen?: readonly string[]
  className?: string
}) {
  const help = rowHelp(model)
  const rows = model.metrics.map((row) =>
    row.key === model.result.key ? model.result : row.key === model.spread.key ? model.spread : row
  )
  const position = positionValue(model)
  const shifted = positionClear(model)
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(defaultOpen))
  const toggle = (key: string) =>
    setOpen((now) => {
      const next = new Set(now)
      if (!next.delete(key)) next.add(key)
      return next
    })
  return (
    <div data-compare-table className={cn("grid gap-2", className)}>
      <div className="grid grid-cols-[minmax(0,1fr)_6rem_6rem] items-baseline gap-x-4 rounded-2xl border border-border bg-card px-4 pt-3 pb-1">
        <span className="flex items-center gap-1 pb-1.5 text-[12px] font-semibold text-foreground-2">
          Zahlen im Vergleich
          <HelpButton label="Zahlen im Vergleich" helpId={help} onClick={() => onHelp(help)} />
        </span>
        <Head side="a" name={model.a.short} />
        <Head side="b" name={model.b.short} />
        {rows.map((row) => (
          <Row
            key={row.key}
            row={row}
            model={model}
            open={open.has(row.key)}
            onToggle={() => toggle(row.key)}
            onHelp={onHelp}
          />
        ))}
        <div
          data-compare-row="position"
          className="col-span-3 flex items-baseline justify-between gap-3 border-t border-border"
        >
          <span className={cn(CELL, "flex items-center gap-1 text-[14px]")}>
            Lage
            <HelpButton
              label="Lage"
              helpId="lage-vergleich"
              onClick={() => onHelp("lage-vergleich")}
            />
          </span>
          <span className={cn(CELL, "text-right text-[14px] font-semibold tabular-nums")}>
            {position ? (
              <span data-gold={shifted || undefined} className={cn(shifted && GOLD)}>
                {shifted && CLEAR_MARK}
                {position}
                {shifted && <span className="sr-only"> (klar auseinander)</span>}
              </span>
            ) : (
              <span title="Ohne Lage der Schüsse." className="text-muted-foreground">
                –<span className="sr-only"> Ohne Lage der Schüsse.</span>
              </span>
            )}
          </span>
        </div>
      </div>
      <p data-compare-note className="text-[12.5px] text-muted-foreground">
        {tableNote(model)}
      </p>
    </div>
  )
}
