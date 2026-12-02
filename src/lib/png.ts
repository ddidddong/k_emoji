const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const SIG = [137, 80, 78, 71, 13, 10, 26, 10]

export function isPng(b: Uint8Array): boolean {
  return SIG.every((v, i) => b[i] === v)
}

export interface PngInfo { width: number; height: number; colorType: number; bitDepth: number; ppmX: number | null; hasAlpha: boolean }

export function readPngInfo(b: Uint8Array): PngInfo | null {
  if (!isPng(b)) return null
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let p = 8
  let info: PngInfo | null = null
  while (p + 8 <= b.length) {
    const len = dv.getUint32(p)
    const type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7])
    if (type === 'IHDR') {
      const ct = b[p + 17]
      info = { width: dv.getUint32(p + 8), height: dv.getUint32(p + 12), bitDepth: b[p + 16], colorType: ct, ppmX: null, hasAlpha: ct === 4 || ct === 6 }
    } else if (type === 'pHYs' && info) {
      info.ppmX = dv.getUint32(p + 8)
    } else if (type === 'tRNS' && info) {
      info.hasAlpha = true
    } else if (type === 'IEND') break
    p += 12 + len
  }
  return info
}

/** IHDR 바로 뒤에 pHYs(72dpi)를 넣고 기존 pHYs는 교체한다. */
export function setPngDpi(b: Uint8Array, ppm = 2835): Uint8Array {
  if (!isPng(b)) throw new Error('PNG 아님')
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const chunks: Uint8Array[] = [b.slice(0, 8)]
  let p = 8
  while (p + 8 <= b.length) {
    const len = dv.getUint32(p)
    const type = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7])
    const chunk = b.slice(p, p + 12 + len)
    if (type !== 'pHYs') chunks.push(chunk)
    if (type === 'IHDR') chunks.push(makePhys(ppm))
    p += 12 + len
    if (type === 'IEND') break
  }
  const total = chunks.reduce((s, c) => s + c.length, 0)
  const out = new Uint8Array(total)
  let o = 0
  for (const c of chunks) { out.set(c, o); o += c.length }
  return out
}

function makePhys(ppm: number): Uint8Array {
  const c = new Uint8Array(21)
  const dv = new DataView(c.buffer)
  dv.setUint32(0, 9)
  c.set([112, 72, 89, 115], 4) // pHYs
  dv.setUint32(8, ppm)
  dv.setUint32(12, ppm)
  c[16] = 1
  dv.setUint32(17, crc32(c.subarray(4, 17)))
  return c
}
