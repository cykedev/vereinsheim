// Prüft nur den Kopf einer PDF-Datei, ohne pdf.js. So kann ein Server Bytes abweisen, bevor er sie liest
// oder einem Kindprozess gibt.

const PDF_HEADER = new TextEncoder().encode("%PDF-")

/** So weit vorne muss der Kopf stehen; pdf.js duldet davor bis zu 1024 Bytes. */
export const PDF_HEADER_WINDOW = 1024

export function hasPdfHeader(bytes: Uint8Array): boolean {
  const last = Math.min(bytes.length, PDF_HEADER_WINDOW) - PDF_HEADER.length
  for (let start = 0; start <= last; start++) {
    if (PDF_HEADER.every((byte, i) => bytes[start + i] === byte)) return true
  }
  return false
}

/** was eine hochgeladene Datei ist, nach ihren ersten Bytes; ein Ausdruck ist eine PDF-Datei */
export type FileKind = "empty" | "pdf" | "image" | "other"

const startsWith = (bytes: Uint8Array, signature: readonly number[], at = 0) =>
  bytes.length >= at + signature.length && signature.every((byte, i) => bytes[at + i] === byte)
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0))

/** Marken der Bildformate, die Telefone und Kameras schreiben (HEIC/HEIF/AVIF über die Marke nach `ftyp`) */
const IMAGE_BRANDS = ["heic", "heix", "hevc", "mif1", "msf1", "avif"].map(ascii)

/**
 * Leer, PDF, Foto oder etwas anderes, ohne die Datei zu lesen: so kann ein Server sagen, was er bekommen hat
 * (SF-83). Ein PDF erkennt er wie `hasPdfHeader`.
 */
export function fileKind(bytes: Uint8Array): FileKind {
  if (bytes.length === 0) return "empty"
  if (hasPdfHeader(bytes)) return "pdf"
  const image =
    startsWith(bytes, [0xff, 0xd8, 0xff]) ||
    startsWith(bytes, [0x89, 0x50, 0x4e, 0x47]) ||
    startsWith(bytes, ascii("GIF8")) ||
    (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) ||
    (startsWith(bytes, ascii("ftyp"), 4) &&
      IMAGE_BRANDS.some((brand) => startsWith(bytes, brand, 8)))
  return image ? "image" : "other"
}
