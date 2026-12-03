import type { Cut, EffectKey, Project, Stamp } from '../types'
import { STILL_CANVAS } from '../rules'
import { captionShown, poseOf } from './scenario'
import { canvasOf, loadImg } from './image'
import { setPngDpi } from './png'
import { BEHIND_PROPS, drawArms, drawBackground, drawBlush, drawExpression, drawProp, faceInfo } from './variation'

const imgCache = new Map<string, HTMLImageElement>()
export async function imageFor(src: string): Promise<HTMLImageElement> {
  const hit = imgCache.get(src)
  if (hit) return hit
  const img = await loadImg(src)
  imgCache.set(src, img)
  return img
}

export async function ensureProjectImages(p: Project): Promise<void> {
  const srcs = p.assets.map((a) => a.dataUrl)
  if (p.point?.brushDataUrl) srcs.push(p.point.brushDataUrl)
  await Promise.all(srcs.map(imageFor))
}
const cached = (src: string | null | undefined) => (src ? imgCache.get(src) ?? null : null)

// ---------- 포인트 스탬프 ----------
export function drawStamp(ctx: CanvasRenderingContext2D, s: Stamp | Omit<Stamp, 'id'>, w: number, h: number) {
  const cx = s.x * w, cy = s.y * h, r = (s.size * Math.min(w, h)) / 2
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate((s.rot * Math.PI) / 180)
  ctx.fillStyle = s.color
  ctx.strokeStyle = '#2b2b2b'
  ctx.lineWidth = Math.max(2, r * 0.08)
  ctx.lineJoin = 'round'
  switch (s.kind) {
    case 'spot':
      ctx.beginPath()
      ctx.ellipse(0, 0, r, r * 0.8, 0.3, 0, Math.PI * 2)
      ctx.ellipse(r * 0.6, r * 0.35, r * 0.6, r * 0.5, 0, 0, Math.PI * 2)
      ctx.ellipse(-r * 0.5, r * 0.4, r * 0.45, r * 0.4, 0, 0, Math.PI * 2)
      ctx.fill()
      break
    case 'dot':
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); break
    case 'cheeks':
      ctx.globalAlpha = 0.8
      ctx.beginPath(); ctx.ellipse(-r * 0.85, 0, r * 0.2, r * 0.13, 0, 0, Math.PI * 2); ctx.ellipse(r * 0.85, 0, r * 0.2, r * 0.13, 0, 0, Math.PI * 2); ctx.fill()
      break
    case 'heart':
      heartPath(ctx, 0, 0, r); ctx.fill(); break
    case 'star':
      starPath(ctx, 0, 0, r, 5); ctx.fill(); break
    case 'sprout':
      ctx.strokeStyle = '#2b2b2b'
      ctx.beginPath(); ctx.moveTo(0, r); ctx.lineTo(0, -r * 0.1); ctx.stroke()
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.ellipse(d * r * 0.45, -r * 0.35, r * 0.5, r * 0.28, d * -0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      }
      break
    case 'ribbon':
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(d * r, -r * 0.6); ctx.lineTo(d * r, r * 0.6); ctx.closePath(); ctx.fill(); ctx.stroke()
      }
      ctx.beginPath(); ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      break
  }
  ctx.restore()
}

const CLIPPED = new Set(['spot', 'dot', 'cheeks', 'heart', 'star'])

/** 원본 + 포인트 컨셉(공통 레이어)을 합친 캐릭터 이미지 */
export function composeCharacter(p: Project, assetId?: string | null, withPoint = true, faceless = false): HTMLCanvasElement | null {
  const baseId = p.baseAssetId
  const id = assetId ?? baseId
  const asset = p.assets.find((a) => a.id === id)
  const img = cached(asset?.dataUrl)
  if (!asset || !img) return null
  const W = img.naturalWidth, H = img.naturalHeight
  // 실루엣 밖으로 나가는 스탬프(새싹·리본)가 잘리지 않도록 여백을 둔다
  const pad = Math.round(Math.max(W, H) * PAD)
  const full = canvasOf(W + pad * 2, H + pad * 2)
  const c = canvasOf(W, H)
  const ctx = c.getContext('2d')!
  ctx.drawImage(faceless ? faceInfo(asset.dataUrl, img).erased : img, 0, 0)
  const pt = p.point
  const fctx = full.getContext('2d')!
  // 자동 생성 시점(원본 변형)에도 포인트를 같은 자리에 얹는다. 뒷모습은 좌우가 뒤집힌다.
  const derived = asset.derivedFrom === baseId
  const mirror = derived && asset.label.startsWith('뒷모습')
  if (withPoint && pt && pt.selectedId !== 'none' && (id === baseId || derived)) {
    const clip = canvasOf(W, H)
    const cc = clip.getContext('2d')!
    const mir = <T extends { x: number; rot: number }>(s: T): T => (mirror ? { ...s, x: 1 - s.x, rot: -s.rot } : s)
    for (const s of pt.stamps.filter((s) => CLIPPED.has(s.kind))) drawStamp(cc, mir(s), W, H)
    const brush = cached(pt.brushDataUrl)
    if (brush) { cc.save(); if (mirror) { cc.translate(W, 0); cc.scale(-1, 1) } cc.drawImage(brush, 0, 0, W, H); cc.restore() }
    cc.globalCompositeOperation = 'destination-in'
    cc.drawImage(img, 0, 0)
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(clip, 0, 0); ctx.restore()
    // 멀티플라이로 알파가 바뀌지 않도록 원본 알파로 다시 자른다
    ctx.save(); ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(img, 0, 0); ctx.restore()
    fctx.drawImage(c, pad, pad)
    fctx.save(); fctx.translate(pad, pad)
    for (const s of pt.stamps.filter((s) => !CLIPPED.has(s.kind))) drawStamp(fctx, mir(s), W, H)
    fctx.restore()
    const layer = p.assets.find((a) => a.id === pt.importedLayerId)
    const li = cached(layer?.dataUrl)
    if (li) fctx.drawImage(li, pad, pad, W, H)
  } else fctx.drawImage(c, pad, pad)
  return full
}

/** composeCharacter 결과에서 원본이 차지하는 비율 (여백 제외) */
export const PAD = 0.15
export const innerFrac = 1 / (1 + 2 * PAD)
export function toInner(q: { x: number; y: number }) {
  return { x: (q.x - PAD * innerFrac) / innerFrac, y: (q.y - PAD * innerFrac) / innerFrac }
}

// ---------- 효과 ----------
interface Box { x: number; y: number; w: number; h: number }
const INK = '#2b2b2b'

function heartPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x, y + r * 0.9)
  ctx.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.45)
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.4, y - r * 0.1, x, y + r * 0.9)
  ctx.closePath()
}
function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, inner = 0.45) {
  ctx.beginPath()
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2
    const rr = i % 2 ? r * inner : r
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  ctx.closePath()
}
function stroke(ctx: CanvasRenderingContext2D, w = 4, color = INK) { ctx.lineWidth = w; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke() }
function outlinedText(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, fill = INK) {
  ctx.font = `900 ${size}px Pretendard, sans-serif`
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.lineWidth = size * 0.24; ctx.strokeStyle = '#ffffff'; ctx.lineJoin = 'round'
  ctx.strokeText(t, x, y)
  ctx.fillStyle = fill; ctx.fillText(t, x, y)
}

const BACK_EFFECTS: EffectKey[] = ['focus', 'heartFrame']

function drawEffect(ctx: CanvasRenderingContext2D, e: EffectKey, b: Box, S: number) {
  const top = b.y, left = b.x, right = b.x + b.w, cx = b.x + b.w / 2
  ctx.save()
  switch (e) {
    case 'focus': {
      ctx.strokeStyle = 'rgba(40,40,40,0.35)'
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2
        ctx.beginPath(); ctx.moveTo(S / 2 + Math.cos(a) * S * 0.72, S / 2 + Math.sin(a) * S * 0.72); ctx.lineTo(S / 2 + Math.cos(a) * S * 0.44, S / 2 + Math.sin(a) * S * 0.44)
        ctx.lineWidth = i % 2 ? 2 : 4; ctx.stroke()
      }
      break
    }
    case 'heartFrame':
      heartPath(ctx, S / 2, S / 2 + 6, S * 0.4); stroke(ctx, 18, 'rgba(255,160,180,0.55)')
      heartPath(ctx, S / 2, S / 2 + 6, S * 0.32); stroke(ctx, 8, 'rgba(255,160,180,0.4)')
      break
    case 'hearts':
      for (const [x, y, r] of [[left - 6, top + b.h * 0.25, 20], [right + 4, top + b.h * 0.15, 16], [right - 4, top + b.h * 0.6, 13]] as const) {
        heartPath(ctx, x, y, r); ctx.fillStyle = '#ff9db2'; ctx.fill(); stroke(ctx, 3)
      }
      break
    case 'sparkles':
      for (const [x, y, r] of [[left, top + 8, 16], [right, top + b.h * 0.2, 12], [left + 10, top + b.h * 0.7, 10]] as const) {
        starPath(ctx, x, y, r, 4, 0.32); ctx.fillStyle = '#ffd84d'; ctx.fill(); stroke(ctx, 3)
      }
      break
    case 'tears':
      ctx.strokeStyle = '#7cc8ff'
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(cx + d * b.w * 0.16, top + b.h * 0.36)
        ctx.quadraticCurveTo(cx + d * b.w * 0.42, top + b.h * 0.42, cx + d * b.w * 0.55, top + b.h * 0.62)
        ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.stroke()
      }
      break
    case 'tearPuddle':
      ctx.beginPath(); ctx.ellipse(cx, Math.min(S - 14, b.y + b.h + 4), b.w * 0.6, 12, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(124,200,255,0.75)'; ctx.fill()
      break
    case 'sweat': {
      const x = right - 6, y = top + 18
      ctx.beginPath(); ctx.moveTo(x, y - 16); ctx.quadraticCurveTo(x + 13, y + 4, x, y + 8); ctx.quadraticCurveTo(x - 13, y + 4, x, y - 16)
      ctx.fillStyle = '#9fd8ff'; ctx.fill(); stroke(ctx, 3)
      break
    }
    case 'notes':
      for (const [x, y, s] of [[left - 2, top + 20, 1], [right + 2, top + b.h * 0.45, 0.8]] as const) {
        ctx.fillStyle = INK
        ctx.beginPath(); ctx.ellipse(x, y + 22 * s, 8 * s, 6 * s, -0.4, 0, Math.PI * 2); ctx.fill()
        ctx.beginPath(); ctx.moveTo(x + 7 * s, y + 20 * s); ctx.lineTo(x + 7 * s, y - 10 * s); ctx.lineTo(x + 18 * s, y - 2 * s); stroke(ctx, 4 * s)
      }
      break
    case 'shake':
      for (const d of [-1, 1]) for (let i = 0; i < 3; i++) {
        const x = d < 0 ? left - 8 - i * 7 : right + 8 + i * 7
        const y = top + b.h * (0.35 + i * 0.12)
        ctx.beginPath(); ctx.arc(x, y, 12, d < 0 ? Math.PI * 0.75 : -Math.PI * 0.25, d < 0 ? Math.PI * 1.25 : Math.PI * 0.25); stroke(ctx, 3)
      }
      break
    case 'anger': {
      const x = right - 10, y = top + 14
      ctx.strokeStyle = '#e8453c'
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath(); ctx.moveTo(x + dx * 5, y + dy * 14); ctx.quadraticCurveTo(x + dx * 5, y + dy * 5, x + dx * 14, y + dy * 5); ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke()
      }
      break
    }
    case 'question': outlinedText(ctx, '?', right + 6, top + 10, 52); break
    case 'exclaim': outlinedText(ctx, '!', right + 4, top + 8, 56, '#e8453c'); break
    case 'surprise':
      for (const a of [-0.5, 0, 0.5]) {
        ctx.beginPath(); ctx.moveTo(cx + Math.sin(a) * b.w * 0.42, top - 6 - Math.cos(a) * 4); ctx.lineTo(cx + Math.sin(a) * b.w * 0.55, top - 26 - Math.cos(a) * 10); stroke(ctx, 5)
      }
      break
    case 'zzz':
      outlinedText(ctx, 'Z', right + 4, top + 26, 34); outlinedText(ctx, 'z', right + 26, top + 4, 26); outlinedText(ctx, 'z', right + 42, top - 14, 20)
      break
    case 'blush':
      ctx.fillStyle = 'rgba(255,150,170,0.7)'
      for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + d * b.w * 0.26, top + b.h * 0.42, b.w * 0.08, b.h * 0.035, 0, 0, Math.PI * 2); ctx.fill() }
      break
    case 'steam':
      for (const d of [-1, 1]) {
        ctx.fillStyle = '#f2f2f2'
        ctx.beginPath(); ctx.arc(cx + d * b.w * 0.45, top + 4, 13, 0, Math.PI * 2); ctx.arc(cx + d * b.w * 0.55, top - 12, 10, 0, Math.PI * 2); ctx.fill(); stroke(ctx, 3)
      }
      break
    case 'gloom':
      ctx.strokeStyle = 'rgba(90,80,140,0.75)'
      for (let i = 0; i < 4; i++) { const x = cx - b.w * 0.2 + i * b.w * 0.13; ctx.beginPath(); ctx.moveTo(x, top + b.h * 0.08); ctx.lineTo(x, top + b.h * 0.24); ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.stroke() }
      break
    case 'shade': break
  }
  ctx.restore()
}

// ---------- 컷 렌더링 ----------
export interface RenderOpts { guide?: boolean; captionsOn: boolean }

export function renderCut(p: Project, cut: Cut, opts: RenderOpts, size = STILL_CANVAS): HTMLCanvasElement {
  const S = STILL_CANVAS
  const c = canvasOf(size, size)
  const ctx = c.getContext('2d')!
  ctx.scale(size / S, size / S)
  const sc = cut.scene
  const showCap = captionShown(cut, opts.captionsOn) && cut.caption.trim().length > 0
  const viewAsset = p.analysis?.views[cut.view]
  const assetId = sc.replaceAssetId ?? viewAsset ?? p.baseAssetId
  let ch = composeCharacter(p, assetId)
  if (!ch) return c
  // 베리에이션: 표정 교체·볼터치·팔·소품 (직접 그린 교체 그림에는 적용하지 않음)
  const srcAsset = p.assets.find((a) => a.id === assetId)
  const srcImg = cached(srcAsset?.dataUrl)
  const wantFace = !!sc.face && sc.face !== 'keep' && !sc.replaceAssetId
  const arms = sc.arms && sc.arms !== 'none' ? sc.arms : ''
  const prop = sc.prop && sc.prop !== 'none' ? sc.prop : ''
  if (srcAsset && srcImg && !sc.replaceAssetId && (wantFace || arms || prop || sc.blush)) {
    const fi = faceInfo(srcAsset.dataUrl, srcImg)
    const base = (wantFace && fi.found ? composeCharacter(p, assetId, true, true) : ch)!
    const pad = (base.width - fi.W) / 2
    const t = canvasOf(base.width, base.height)
    const tc = t.getContext('2d')!
    tc.translate(pad, pad)
    if (prop && BEHIND_PROPS.has(prop)) drawProp(tc, prop, fi, arms)
    tc.drawImage(base, -pad, -pad)
    if (fi.found) {
      if (sc.blush) drawBlush(tc, fi)
      if (wantFace) drawExpression(tc, sc.face!, fi, cut.id.length + cut.intensity)
    }
    if (arms && arms !== 'cover') drawArms(tc, arms, fi)
    if (prop && !BEHIND_PROPS.has(prop)) drawProp(tc, prop, fi, arms)
    if (arms === 'cover') drawArms(tc, arms, fi)
    ch = t
  }
  if (sc.effects.includes('shade')) {
    const t = canvasOf(ch.width, ch.height)
    const tc = t.getContext('2d')!
    tc.drawImage(ch, 0, 0)
    tc.globalCompositeOperation = 'source-atop'
    tc.fillStyle = 'rgba(70,70,80,0.45)'
    tc.fillRect(0, 0, t.width, t.height * 0.62)
    ch = t
  }
  if (sc.bg && sc.bg !== 'none') drawBackground(ctx, sc.bg, S)
  if (sc.panelColor) {
    ctx.fillStyle = sc.panelColor
    roundRect(ctx, 22, 22, S - 44, S - 44, 46); ctx.fill()
  }
  const capShift = showCap && sc.caption.pos === 'top' && !sc.caption.vertical ? 0.06 : showCap && sc.caption.pos === 'bottom' ? -0.06 : 0
  const fit = (S * 0.76) / (Math.max(ch.width, ch.height) * innerFrac)
  const k = fit * sc.scale
  const w = ch.width * k * innerFrac, h = ch.height * k * sc.squash * innerFrac
  const cx = S / 2 + sc.x * S, cy = S / 2 + (sc.y + capShift) * S + (h * (1 - 1 / Math.max(sc.squash, 0.01))) * 0
  const box: Box = { x: cx - w / 2, y: cy - h / 2, w, h }
  for (const e of sc.effects) if (BACK_EFFECTS.includes(e)) drawEffect(ctx, e, box, S)
  const drawChar = (dx: number, dy: number, kk: number) => {
    ctx.save()
    ctx.translate(cx + dx * S, cy + dy * S)
    ctx.rotate((sc.rot * Math.PI) / 180)
    ctx.scale(sc.flip ? -kk : kk, kk * sc.squash)
    ctx.drawImage(ch!, -ch!.width / 2, -ch!.height / 2)
    ctx.restore()
  }
  if (cut.composition === '복제') {
    drawChar(-0.27, 0.12, k * 0.9); drawChar(0.27, 0.12, k * 0.9); drawChar(0, -0.06, k)
  } else drawChar(0, 0, k)
  // 소품·교체 레이어
  const ov = p.assets.find((a) => a.id === sc.overlayAssetId)
  const oi = cached(ov?.dataUrl)
  if (oi) {
    const ow = S * sc.overlay.scale, oh = (ow * oi.naturalHeight) / oi.naturalWidth
    ctx.save(); ctx.translate(S / 2 + sc.overlay.x * S, S / 2 + sc.overlay.y * S); ctx.rotate((sc.overlay.rot * Math.PI) / 180)
    ctx.drawImage(oi, -ow / 2, -oh / 2, ow, oh); ctx.restore()
  }
  for (const e of sc.effects) if (!BACK_EFFECTS.includes(e)) drawEffect(ctx, e, box, S)
  if (showCap) drawCaption(ctx, cut, S)
  if (opts.guide) drawGuide(ctx, p, cut, box)
  return c
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}

export function drawCaption(ctx: CanvasRenderingContext2D, cut: Cut, S: number) {
  const st = cut.scene.caption
  const text = cut.caption.normalize('NFC').trim()
  ctx.save()
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
  let size = st.size
  if (st.vertical) {
    const chars = Array.from(text)
    size = Math.min(size, (S - 40) / Math.max(1, chars.length))
    ctx.font = `${st.weight} ${size}px Pretendard, sans-serif`
    const x = st.pos === 'right' ? S - size * 0.75 - 6 : size * 0.75 + 6
    const y0 = S / 2 - ((chars.length - 1) * size) / 2
    chars.forEach((ch, i) => { ctx.lineWidth = size * 0.26; ctx.strokeStyle = '#fff'; ctx.strokeText(ch, x, y0 + i * size); ctx.fillStyle = st.color; ctx.fillText(ch, x, y0 + i * size) })
  } else {
    ctx.font = `${st.weight} ${size}px Pretendard, sans-serif`
    while (ctx.measureText(text).width > S - 36 && size > 16) { size -= 2; ctx.font = `${st.weight} ${size}px Pretendard, sans-serif` }
    const x = st.pos === 'left' ? S * 0.3 : st.pos === 'right' ? S * 0.7 : S / 2
    const y = st.pos === 'bottom' ? S - size * 0.75 - 4 : st.pos === 'top' ? size * 0.75 + 4 : S / 2
    ctx.lineWidth = size * 0.26; ctx.strokeStyle = '#ffffff'; ctx.strokeText(text, x, y)
    ctx.fillStyle = st.color; ctx.fillText(text, x, y)
  }
  ctx.restore()
}

/** 분홍 뼈대 가이드 (출력에는 들어가지 않음) */
function drawGuide(ctx: CanvasRenderingContext2D, p: Project, cut: Cut, b: Box) {
  const sk = p.analysis?.skeleton
  if (!sk) return
  const pose = poseOf(cut.pose)
  const J = { ...sk.joints }
  const mv = (k: keyof typeof J, dx: number, dy: number) => (J[k] = { x: J[k].x + dx, y: J[k].y + dy })
  switch (pose.name) {
    case '만세': mv('lHand', 0.05, -0.55); mv('rHand', -0.05, -0.55); break
    case '손 모으기': mv('lHand', 0.32, -0.12); mv('rHand', -0.32, -0.12); break
    case '주먹 쥐기': mv('lHand', 0.12, -0.25); mv('rHand', -0.12, -0.25); break
    case '벽 짚기': mv('rHand', 0.12, -0.3); break
    case '양반다리 앉기': mv('lFoot', 0.12, -0.08); mv('rFoot', -0.12, -0.08); break
  }
  const P = (q: { x: number; y: number }) => [b.x + q.x * b.w, b.y + q.y * b.h] as const
  ctx.save()
  ctx.strokeStyle = 'rgba(255,92,150,0.85)'; ctx.fillStyle = 'rgba(255,92,150,0.85)'; ctx.lineWidth = 3; ctx.setLineDash([6, 4])
  ctx.beginPath(); ctx.ellipse(b.x + sk.head.cx * b.w, b.y + sk.head.cy * b.h, sk.head.rx * b.w, sk.head.ry * b.h, 0, 0, Math.PI * 2); ctx.stroke()
  ctx.setLineDash([])
  const neck = { x: sk.head.cx, y: sk.head.cy + sk.head.ry }
  const hip = { x: sk.head.cx, y: 0.88 }
  const line = (a: { x: number; y: number }, c: { x: number; y: number }) => { const [x1, y1] = P(a), [x2, y2] = P(c); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke() }
  line(neck, hip); line(J.lShoulder, J.rShoulder); line(J.lShoulder, J.lHand); line(J.rShoulder, J.rHand); line(hip, J.lFoot); line(hip, J.rFoot)
  for (const q of Object.values(J)) { const [x, y] = P(q); ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill() }
  ctx.restore()
}

export async function canvasToPng(c: HTMLCanvasElement): Promise<Uint8Array> {
  const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNG 변환 실패'))), 'image/png'))
  return setPngDpi(new Uint8Array(await blob.arrayBuffer()))
}

export function needsManual(p: Project, cut: Cut): string[] {
  const out: string[] = []
  const POSE_OK: Record<string, string> = { 만세: 'up', '손 모으기': 'chest', '주먹 쥐기': 'chest', '벽 짚기': 'wave' }
  if (poseOf(cut.pose).manual && !cut.scene.replaceAssetId && !(POSE_OK[cut.pose] && cut.scene.arms === POSE_OK[cut.pose])) out.push(`'${cut.pose}' 자세는 원본으로 만들 수 없어요 (수동 제작 필요)`)
  const va = p.assets.find((a) => a.id === p.analysis?.views[cut.view])
  if (cut.view !== '정면' && !va && !cut.scene.replaceAssetId) out.push(`${cut.view} 시점 그림이 없어요 (보완 필요)`)
  if (cut.composition === '소품 중심' && !cut.scene.overlayAssetId) out.push('소품 레이어가 없어요 (소품 그림 가져오기)')
  return out
}
