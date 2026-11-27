import { describe, expect, it } from "vitest"

import { fileKind, hasPdfHeader, PDF_HEADER_WINDOW } from "./header"

const withJunk = (length: number) => {
  const head = new TextEncoder().encode("%PDF-1.4\n")
  const bytes = new Uint8Array(length + head.length)
  bytes.fill(0x20, 0, length)
  bytes.set(head, length)
  return bytes
}

describe("hasPdfHeader", () => {
  it("Kopf am Anfang", () => {
    expect(hasPdfHeader(withJunk(0))).toBe(true)
  })

  it("bis Byte 1019 geduldet wie in pdf.js, ab Byte 1020 nicht", () => {
    expect(PDF_HEADER_WINDOW).toBe(1024)
    expect(hasPdfHeader(withJunk(1019))).toBe(true)
    expect(hasPdfHeader(withJunk(1020))).toBe(false)
  })

  it("leerer Puffer und anderer Inhalt", () => {
    expect(hasPdfHeader(new Uint8Array(0))).toBe(false)
    expect(hasPdfHeader(new TextEncoder().encode("<html>"))).toBe(false)
    expect(hasPdfHeader(new TextEncoder().encode("%PDF"))).toBe(false)
  })
})

describe("fileKind", () => {
  const bytes = (...parts: (number[] | string)[]) =>
    Uint8Array.from(
      parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p))
    )

  it("leer und PDF, auch mit Vorspann", () => {
    expect(fileKind(new Uint8Array(0))).toBe("empty")
    expect(fileKind(withJunk(0))).toBe("pdf")
    expect(fileKind(withJunk(500))).toBe("pdf")
  })

  it("Fotos: JPEG, PNG, GIF, WebP, HEIC", () => {
    expect(fileKind(bytes([0xff, 0xd8, 0xff, 0xe0], "JFIF"))).toBe("image")
    expect(fileKind(bytes([0x89], "PNG", [0x0d, 0x0a]))).toBe("image")
    expect(fileKind(bytes("GIF89a"))).toBe("image")
    expect(fileKind(bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 "))).toBe("image")
    expect(fileKind(bytes([0, 0, 0, 24], "ftypheic", [0, 0, 0, 0]))).toBe("image")
    expect(fileKind(bytes([0, 0, 0, 24], "ftypmif1"))).toBe("image")
  })

  it("alles andere", () => {
    expect(fileKind(bytes("<html>"))).toBe("other")
    expect(fileKind(bytes([0, 0, 0, 24], "ftypisom"))).toBe("other")
    expect(fileKind(bytes("RIFF", [0, 0, 0, 0], "WAVE"))).toBe("other")
    expect(fileKind(Uint8Array.from({ length: 64 }, (_, i) => (i * 37) % 256))).toBe("other")
  })
})
