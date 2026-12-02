import type { Analysis, Skeleton } from '../types'
import { GUARD } from '../rules'
import { rgbToHex } from './util'

export interface Loaded { kind: 'image'; dataUrl: string; width: number; height: number; format: string; needsMask: boolean }
export interface LoadedPdf { kind: 'pages'; format: 'ai'; pages: { index: number; thumb: string }[]; data: ArrayBuffer }

export class ImportError extends Error {}

export async function loadCharacterFile(file: File): Promise<Loaded | LoadedPdf> {
  if (file.size > GUARD.maxFileBytes) throw new ImportError('파일이 25 MB를 넘어요. 크기를 줄여 다시 저장해 주세요.')
  const buf = await file.arrayBuffer()
  const b = new Uint8Array(buf)
  const name = file.name.toLowerCase()
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    if (hasChunk(b, 'acTL')) throw new ImportError('움직이는 PNG(APNG)는 쓸 수 없어요. 정지 PNG로 다시 저장해 주세요.')
    return fromBitmap(new Blob([buf], { type: 'image/png' }), 'png', false)
  }
  if (b[0] === 0xff && b[1] === 0xd8) return fromBitmap(new Blob([buf], { type: 'image/jpeg' }), 'jpg', true)
  const head = new TextDecoder().decode(b.subarray(0, Math.min(2048, b.length)))
  if (head.includes('%PDF') || name.endsWith('.ai')) {
    if (!head.includes('%PDF')) throw new ImportError('PDF 호환부가 없는 AI 파일이에요. Illustrator에서 "PDF 호환 파일 만들기"를 켜고 다시 저장하거나, 투명 PNG/SVG로 내보내 주세요.')
    return loadPdfPages(buf)
  }
  if (name.endsWith('.svg') || /<svg[\s>]/i.test(head)) {
    const text = new TextDecoder().decode(b)
    return fromSvg(text)
  }
  throw new ImportError('PNG, JPG, SVG, AI 파일만 불러올 수 있어요.')
}

function hasChunk(b: Uint8Array, type: string): boolean {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let p = 8
  while (p + 8 <= b.length) {
    const len = dv.getUint32(p)
    const t = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7])
    if (t === type) return true
    if (t === 'IDAT' || t === 'IEND') return false
    p += 12 + len
  }
  return false
}

async function fromBitmap(blob: Blob, format: string, needsMask: boolean): Promise<Loaded> {
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' })
  } catch {
    throw new ImportError('이미지를 읽지 못했어요. 파일이 손상됐을 수 있어요.')
  }
  if (bmp.width * bmp.height > GUARD.maxPixels) throw new ImportError('이미지가 너무 커요(3,200만 화소 초과). 크기를 줄여 주세요.')
  const c = canvasOf(bmp.width, bmp.height)
  c.getContext('2d')!.drawImage(bmp, 0, 0)
  bmp.close()
  const out = trimCanvas(c)
  return { kind: 'image', dataUrl: out.toDataURL('image/png'), width: out.width, height: out.height, format, needsMask }
}

// ---------- SVG: 허용 목록 기반 정리 ----------
const SVG_ALLOWED = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'defs', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'use', 'symbol', 'title', 'desc', 'style'])

export function sanitizeSvg(text: string): { svg: string; removed: string[] } {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
  if (doc.querySelector('parsererror')) throw new ImportError('SVG를 해석하지 못했어요. PNG로 내보내 주세요.')
  const removed = new Set<string>()
  const walk = (el: Element) => {
    for (const child of Array.from(el.children)) {
      const tag = child.localName.toLowerCase()
      if (!SVG_ALLOWED.has(tag)) { removed.add(tag); child.remove(); continue }
      for (const attr of Array.from(child.attributes)) {
        const n = attr.name.toLowerCase()
        const v = attr.value.trim().toLowerCase()
        if (n.startsWith('on')) { child.removeAttribute(attr.name); removed.add('이벤트 속성'); continue }
        if ((n === 'href' || n === 'xlink:href') && !v.startsWith('#')) { child.removeAttribute(attr.name); removed.add('외부 링크'); continue }
        if (/url\(\s*['"]?(?!#)/i.test(attr.value)) { child.removeAttribute(attr.name); removed.add('외부 참조'); }
      }
      if (tag === 'style' && /@import|url\(\s*['"]?(?!#)/i.test(child.textContent ?? '')) { child.remove(); removed.add('외부 스타일'); continue }
      walk(child)
    }
  }
  const root = doc.documentElement
  for (const attr of Array.from(root.attributes)) if (attr.name.toLowerCase().startsWith('on')) root.removeAttribute(attr.name)
  walk(root)
  return { svg: new XMLSerializer().serializeToString(root), removed: Array.from(removed) }
}

async function fromSvg(text: string): Promise<Loaded> {
  const { svg } = sanitizeSvg(text)
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
  let w = parseFloat(doc.getAttribute('width') || '0')
  let h = parseFloat(doc.getAttribute('height') || '0')
  const vb = doc.getAttribute('viewBox')?.split(/[\s,]+/).map(Number)
  if ((!w || !h) && vb && vb.length === 4) { w = vb[2]; h = vb[3] }
  if (!w || !h) { w = 512; h = 512 }
  const k = 1000 / Math.max(w, h)
  doc.setAttribute('width', String(w * k))
  doc.setAttribute('height', String(h * k))
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' }))
  try {
    const img = await loadImg(url)
    const c = canvasOf(Math.round(w * k), Math.round(h * k))
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    const out = trimCanvas(c)
    return { kind: 'image', dataUrl: out.toDataURL('image/png'), width: out.width, height: out.height, format: 'svg', needsMask: false }
  } catch {
    throw new ImportError('SVG를 그리지 못했어요. 지원하지 않는 효과가 있으면 PNG로 내보내 주세요.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

// ---------- AI(PDF 호환부) ----------
async function pdfjs() {
  const lib = await import('pdfjs-dist')
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  lib.GlobalWorkerOptions.workerSrc = worker
  return lib
}

async function openPdf(data: ArrayBuffer) {
  const lib = await pdfjs()
  return lib.getDocument({ data: new Uint8Array(data.slice(0)), enableXfa: false, disableAutoFetch: true, stopAtErrors: false }).promise
}

async function loadPdfPages(data: ArrayBuffer): Promise<LoadedPdf> {
  let doc
  try { doc = await openPdf(data) } catch { throw new ImportError('AI 파일의 PDF 호환부를 읽지 못했어요. "PDF 호환 파일 만들기"로 다시 저장하거나 PNG/SVG로 내보내 주세요.') }
  const n = Math.min(doc.numPages, GUARD.maxAiPages)
  const pages: LoadedPdf['pages'] = []
  for (let i = 1; i <= n; i++) {
    const c = await renderPdfPage(doc, i, 220)
    pages.push({ index: i, thumb: c.toDataURL('image/png') })
  }
  return { kind: 'pages', format: 'ai', pages, data }
}

async function renderPdfPage(doc: any, index: number, maxSide: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(index)
  const vp0 = page.getViewport({ scale: 1 })
  const scale = maxSide / Math.max(vp0.width, vp0.height)
  const vp = page.getViewport({ scale })
  const c = canvasOf(Math.ceil(vp.width), Math.ceil(vp.height))
  await page.render({ canvasContext: c.getContext('2d')!, canvas: c, viewport: vp, background: 'rgba(0,0,0,0)' }).promise
  return c
}

export async function rasterizeAiPage(data: ArrayBuffer, index: number): Promise<Loaded> {
  const doc = await openPdf(data)
  const c = await renderPdfPage(doc, index, 1200)
  const out = trimCanvas(c)
  return { kind: 'image', dataUrl: out.toDataURL('image/png'), width: out.width, height: out.height, format: 'ai', needsMask: false }
}

// ---------- 공통 ----------
export function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.max(1, w)
  c.height = Math.max(1, h)
  return c
}

export function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image()
    i.onload = () => res(i)
    i.onerror = () => rej(new Error('image load failed'))
    i.src = src
  })
}

/** 투명 여백을 잘라내고 긴 변을 1000px 이하로 맞춘다. */
export function trimCanvas(c: HTMLCanvasElement, maxSide = 1000): HTMLCanvasElement {
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height)
  let x0 = width, y0 = height, x1 = -1, y1 = -1
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  }
  if (x1 < 0) return c
  const pad = 4
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(width - 1, x1 + pad); y1 = Math.min(height - 1, y1 + pad)
  const w = x1 - x0 + 1, h = y1 - y0 + 1
  const k = Math.min(1, maxSide / Math.max(w, h))
  const out = canvasOf(Math.round(w * k), Math.round(h * k))
  const o = out.getContext('2d')!
  o.imageSmoothingQuality = 'high'
  o.drawImage(c, x0, y0, w, h, 0, 0, out.width, out.height)
  return out
}

/** JPG 배경 제거: 가장자리에서 시작해 배경색과 비슷한 픽셀을 채우기(flood fill)로 투명 처리 */
export async function removeBackground(dataUrl: string, tolerance: number, gapPct = 3): Promise<string> {
  const img = await loadImg(dataUrl)
  const c = canvasOf(img.naturalWidth, img.naturalHeight)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  const id = ctx.getImageData(0, 0, c.width, c.height)
  const { data, width: W, height: H } = id
  const corners = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].map(([x, y]) => (y * W + x) * 4)
  const bg = [0, 1, 2].map((k) => corners.reduce((s, i) => s + data[i + k], 0) / 4)
  const tol2 = (tolerance * 2.55) ** 2 * 3
  const seen = new Uint8Array(W * H)
  // 손그림 외곽선의 작은 틈으로 몸 안까지 지워지지 않게, 어두운 선을 2px 넓혀 벽으로 쓴다
  const R = Math.max(1, Math.round((Math.max(W, H) * gapPct) / 100))
  const dark = new Uint8Array(W * H)
  for (let p = 0; p < W * H; p++) if (data[p * 4] + data[p * 4 + 1] + data[p * 4 + 2] < 300) dark[p] = 1
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!dark[y * W + x]) continue
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const xx = x + dx, yy = y + dy
      if (xx >= 0 && yy >= 0 && xx < W && yy < H) seen[yy * W + xx] = 2
    }
  }
  for (let p = 0; p < W * H; p++) if (seen[p] === 2) seen[p] = dark[p] ? 1 : 3
  const stack: number[] = []
  for (let x = 0; x < W; x++) { stack.push(x, (H - 1) * W + x) }
  for (let y = 0; y < H; y++) { stack.push(y * W, y * W + W - 1) }
  while (stack.length) {
    const p = stack.pop()!
    if (seen[p] === 1 || seen[p] === 4) continue
    if (seen[p] === 3) { seen[p] = 4; continue } // 벽: 지우지 않고 멈춤
    seen[p] = 1
    const i = p * 4
    const d = (data[i] - bg[0]) ** 2 + (data[i + 1] - bg[1]) ** 2 + (data[i + 2] - bg[2]) ** 2
    if (d > tol2) continue
    data[i + 3] = 0
    const x = p % W
    if (x > 0) stack.push(p - 1)
    if (x < W - 1) stack.push(p + 1)
    if (p >= W) stack.push(p - W)
    if (p < W * (H - 1)) stack.push(p + W)
  }
  // 벽(넓힌 선) 중 배경색인 바깥쪽 띠를 R단계까지만 지워 흰 테두리를 없앤다. 틈 안쪽까지는 닿지 않는다.
  let frontier: number[] = []
  for (let p = 0; p < W * H; p++) if (seen[p] === 4) frontier.push(p)
  const isBg = (p: number) => { const i = p * 4; return (data[i] - bg[0]) ** 2 + (data[i + 1] - bg[1]) ** 2 + (data[i + 2] - bg[2]) ** 2 <= tol2 }
  for (let step = 0; step < R && frontier.length; step++) {
    const next: number[] = []
    for (const p of frontier) {
      if (data[p * 4 + 3] === 0 || !isBg(p)) continue
      const x = p % W
      const nb = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]
      if (!nb.some((q) => q >= 0 && q < W * H && data[q * 4 + 3] === 0 && seen[q] === 1)) continue
      data[p * 4 + 3] = 0
      seen[p] = 1
      for (const q of nb) if (q >= 0 && q < W * H && seen[q] === 3) { seen[q] = 4; next.push(q) }
    }
    frontier = next.concat(frontier.filter((p) => data[p * 4 + 3] !== 0 && seen[p] === 4 && step < 1))
  }
  ctx.putImageData(id, 0, 0)
  return trimCanvas(c).toDataURL('image/png')
}

// ---------- 외형 분석 ----------
export async function analyzeImage(dataUrl: string): Promise<Omit<Analysis, 'species' | 'speechTone' | 'onomatopoeia' | 'intensity' | 'views' | 'confirmed'>> {
  const img = await loadImg(dataUrl)
  const S = 240
  const k = S / Math.max(img.naturalWidth, img.naturalHeight)
  const W = Math.max(1, Math.round(img.naturalWidth * k)), H = Math.max(1, Math.round(img.naturalHeight * k))
  const c = canvasOf(W, H)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, W, H)
  const { data } = ctx.getImageData(0, 0, W, H)
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>()
  let opaque = 0, sat = 0
  const rowWidth: number[] = new Array(H).fill(0)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4
    if (data[i + 3] < 128) continue
    opaque++
    rowWidth[y]++
    const r = data[i], g = data[i + 1], b = data[i + 2]
    sat += Math.max(r, g, b) - Math.min(r, g, b)
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5)
    const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 }
    e.n++; e.r += r; e.g += g; e.b += b
    buckets.set(key, e)
  }
  const sorted = [...buckets.values()].sort((a, b) => b.n - a.n)
  const major = sorted.filter((e) => e.n > opaque * 0.01)
  const lum = (e: { n: number; r: number; g: number; b: number }) => (e.r + e.g + e.b) / e.n / 3
  // 몸 색(어둡지 않은 가장 넓은 색)을 맨 앞에 둔다
  const bodyIdx = major.findIndex((e) => lum(e) > 70)
  if (bodyIdx > 0) major.unshift(...major.splice(bodyIdx, 1))
  const palette = major.slice(0, 6).map((e) => rgbToHex(e.r / e.n, e.g / e.n, e.b / e.n))
  const darkest = sorted.filter((e) => e.n > opaque * 0.01).map((e) => ({ hex: rgbToHex(e.r / e.n, e.g / e.n, e.b / e.n), l: (e.r + e.g + e.b) / e.n / 3 })).sort((a, b) => a.l - b.l)[0]
  // 외곽선 굵기: 가로 줄에서 어두운 픽셀 연속 구간 길이의 중앙값
  const runs: number[] = []
  for (let y = 0; y < H; y += 3) {
    let run = 0
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      const dark = data[i + 3] > 128 && data[i] + data[i + 1] + data[i + 2] < 200
      if (dark) run++
      else if (run) { runs.push(run); run = 0 }
    }
  }
  runs.sort((a, b) => a - b)
  const med = runs.length ? runs[Math.floor(runs.length / 2)] / k : 0
  const spread = runs.length ? (runs[Math.floor(runs.length * 0.9)] - runs[Math.floor(runs.length * 0.1)]) / k : 0
  const ratio = H / W
  // 머리-몸 비율: 중간 높이 구간에서 가장 좁아지는 줄을 목으로 본다
  let neck = -1, minW = Infinity
  for (let y = Math.floor(H * 0.35); y < Math.floor(H * 0.75); y++) if (rowWidth[y] > 0 && rowWidth[y] < minW) { minW = rowWidth[y]; neck = y }
  const maxW = Math.max(...rowWidth)
  const hasNeck = neck > 0 && minW < maxW * 0.8
  const heads = hasNeck ? H / neck : 1.6
  const avgSat = opaque ? sat / opaque : 0
  const distinct = sorted.filter((e) => e.n > opaque * 0.003).length
  const skeleton: Skeleton = {
    head: { cx: 0.5, cy: hasNeck ? (neck / H) / 2 : 0.33, rx: 0.36, ry: hasNeck ? (neck / H) / 2 : 0.3 },
    joints: {
      lShoulder: { x: 0.32, y: hasNeck ? neck / H + 0.04 : 0.6 }, rShoulder: { x: 0.68, y: hasNeck ? neck / H + 0.04 : 0.6 },
      lHand: { x: 0.12, y: 0.72 }, rHand: { x: 0.88, y: 0.72 }, lFoot: { x: 0.36, y: 0.96 }, rFoot: { x: 0.64, y: 0.96 },
    },
  }
  return {
    palette: palette.length ? palette : ['#ffffff'],
    outlineColor: darkest && darkest.l < 90 ? darkest.hex : '없음',
    outlineWidth: Math.round(med * 10) / 10,
    silhouette: ratio > 1.25 ? '세로로 긴 실루엣' : ratio < 0.8 ? '가로로 넓은 실루엣' : '동그란 덩어리형 실루엣',
    headBodyRatio: hasNeck ? `약 ${heads.toFixed(1)}등신` : '머리·몸 일체형 (목 구분 없음)',
    lineTexture: darkest && darkest.l < 90 ? (spread > med * 0.9 ? '손그림 선 (굵기 변화 있음)' : '벡터 선 (굵기 일정)') : '선 없음',
    coloring: avgSat < 25 ? '무채색 위주' : distinct > 40 ? '그라데이션·질감 채색' : '평면 채색',
    detail: distinct > 40 ? '디테일 많음' : distinct > 15 ? '디테일 보통' : '디테일 적음 (단순)',
    parts: [
      { name: '얼굴', editable: false }, { name: '눈', editable: false }, { name: '입', editable: false },
      { name: '손', editable: false }, { name: '발', editable: false },
    ],
    skeleton,
  }
}

// ---------- 시점 자동 생성 (생성형 아님: 원본을 기하 변형·채색만) ----------
import type { ViewKey } from '../types'

export async function deriveView(dataUrl: string, view: ViewKey, bodyColor: string, outlineWidth: number): Promise<string> {
  const img = await loadImg(dataUrl)
  const W = img.naturalWidth, H = img.naturalHeight
  const c = canvasOf(W, H)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  if (view === '뒷모습') {
    ctx.drawImage(img, 0, 0)
    const id = ctx.getImageData(0, 0, W, H)
    const d = id.data
    const k = Math.max(2, Math.round(outlineWidth * 1.6) || Math.round(Math.max(W, H) / 60))
    // 알파 마스크를 k px 깎아 내부를 몸 색으로 채우고, 바깥 띠(외곽선)만 원본으로 남긴다 → 얼굴이 사라진 뒷모습
    const inside = new Uint8Array(W * H)
    for (let p = 0; p < W * H; p++) inside[p] = d[p * 4 + 3] > 128 ? 1 : 0
    let cur = inside
    for (let it = 0; it < k; it++) {
      const nx = new Uint8Array(W * H)
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const p = y * W + x
        nx[p] = cur[p] && cur[p - 1] && cur[p + 1] && cur[p - W] && cur[p + W] ? 1 : 0
      }
      cur = nx
    }
    const r = parseInt(bodyColor.slice(1, 3), 16), g = parseInt(bodyColor.slice(3, 5), 16), b = parseInt(bodyColor.slice(5, 7), 16)
    for (let p = 0; p < W * H; p++) if (cur[p]) { d[p * 4] = r; d[p * 4 + 1] = g; d[p * 4 + 2] = b; d[p * 4 + 3] = 255 }
    ctx.putImageData(id, 0, 0)
    const f = canvasOf(W, H)
    const fc = f.getContext('2d')!
    fc.translate(W, 0); fc.scale(-1, 1); fc.drawImage(c, 0, 0)
    return f.toDataURL('image/png')
  }
  ctx.save()
  ctx.imageSmoothingQuality = 'high'
  if (view === '3/4') { ctx.translate(W / 2, 0); ctx.transform(0.86, 0, -0.06, 1, 0, 0); ctx.drawImage(img, -W / 2 + W * 0.03, 0) }
  else if (view === '측면') { ctx.translate(W / 2, 0); ctx.scale(0.7, 1); ctx.drawImage(img, -W / 2, 0) }
  else if (view === '위에서 본 정면') { ctx.translate(0, H); ctx.scale(1, 0.86); ctx.drawImage(img, 0, -H) }
  else ctx.drawImage(img, 0, 0)
  ctx.restore()
  return trimCanvas(c).toDataURL('image/png')
}
