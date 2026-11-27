// Zeilen der Ausdrucke. Ein Ausdruck hängt immer an einer Scheibe (`Printout.cardId`, Kaskade beim Löschen); die Datei
// liegt nach sha256 im Upload-Verzeichnis (`files.ts`) und verschwindet über `removeOrphanPrintoutFiles`, sobald keine
// Zeile mehr auf sie zeigt.

import { Prisma } from "@/generated/prisma/client"
import type { Db } from "@/lib/db"

import { VISIBLE_CARD } from "../db/visible"
import { readPrintoutBytes } from "./files"
import type { PrintoutValuesRead, StoredPrintout } from "./store"

/** die Werte, wie der Leser sie fand, als Spalten der Zeile; die Lesung nur bei `ok` */
export function valuesColumns(values: PrintoutValuesRead) {
  return {
    readerVersion: values.readerVersion,
    layout: values.layout,
    reading:
      values.status === "ok" && values.reading !== null
        ? (values.reading as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull,
    valuesStatus: values.status,
  }
}

/**
 * hängt einen gespeicherten Ausdruck an eine Scheibe; derselbe Ausdruck an derselben Scheibe bleibt eine Zeile, deren
 * Werte der Leser dabei neu schreibt (`writePrintoutValues`)
 */
export async function attachPrintout(
  tx: Prisma.TransactionClient | Db,
  file: StoredPrintout,
  cardId: string
): Promise<string> {
  const row = await tx.printout.upsert({
    where: { cardId_sha256: { cardId, sha256: file.sha256 } },
    create: {
      cardId,
      sha256: file.sha256,
      fileName: file.fileName,
      size: file.size,
      footerId: file.hex,
      printedAt: file.printedAt,
      ...valuesColumns(file.values),
    },
    update: {},
    select: { id: true },
  })
  await writePrintoutValues(tx, row.id, file.values)
  return row.id
}

/**
 * die Werte, wie der Leser sie fand, an die Zeile; nur eine stimmige Lesung überschreibt eine stimmige. Ein Lesefehler
 * oder eine Ablehnung (etwa durch eine strengere Version des Lesers) lässt sie stehen, sonst verlöre die Scheibe ihre
 * Werte
 */
export async function writePrintoutValues(
  tx: Prisma.TransactionClient | Db,
  printoutId: string,
  values: PrintoutValuesRead
): Promise<void> {
  const data = valuesColumns(values)
  if (values.status === "ok") {
    await tx.printout.update({ where: { id: printoutId }, data })
    return
  }
  await tx.printout.updateMany({
    where: { id: printoutId, OR: [{ valuesStatus: null }, { valuesStatus: { not: "ok" } }] },
    data,
  })
  // eine stimmige Lesung bleibt; nach einer Ablehnung gilt sie als mit dieser Version gelesen, nach einem Lesefehler
  // (Zeit, Speicher) versucht es ein späterer Lauf noch einmal
  if (values.status !== "unreadable")
    await tx.printout.updateMany({
      where: { id: printoutId, valuesStatus: "ok" },
      data: { readerVersion: values.readerVersion },
    })
}

/**
 * den Status einer gespeicherten Lesung setzen: `inconsistent`, wenn sie nicht zur Disziplin der Scheibe passt
 * (Scheibenbild), `ok`, wenn sie passt. Die Lesung bleibt: Ändert sich die Disziplin, gilt sie vielleicht
 * wieder (`applyPrintoutValues`)
 */
export async function markPrintoutValues(
  tx: Prisma.TransactionClient | Db,
  printoutId: string,
  status: "ok" | "inconsistent"
): Promise<void> {
  await tx.printout.update({ where: { id: printoutId }, data: { valuesStatus: status } })
}

/**
 * die Datei eines Ausdrucks, nur für den Besitzer der Scheibe und nur, wo die Seite der Scheibe sie zeigt: nicht wartend,
 * nicht im Papierkorb, nicht bei ignorierter Disziplin; sonst null
 */
export async function printoutFile(
  db: Db,
  printoutId: string,
  ownerId: string
): Promise<{ bytes: Buffer; fileName: string; hex: string | null } | null> {
  const row = await db.printout.findFirst({
    where: { id: printoutId, card: { is: { ownerId, ...VISIBLE_CARD } } },
    select: { sha256: true, fileName: true, footerId: true },
  })
  if (!row) return null
  const bytes = await readPrintoutBytes(row.sha256)
  if (!bytes) {
    console.error("Ausdruck ohne Datei")
    return null
  }
  return { bytes, fileName: row.fileName, hex: row.footerId }
}
