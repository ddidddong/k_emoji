/**
 * 캐릭터 베리에이션 (생성형 AI 없음): 원본 얼굴(눈·입·볼터치)을 찾아 몸 색으로 지우고,
 * 손그림 느낌의 선으로 새 표정·팔·소품을 그린다. 배경 패널도 여기서 그린다.
 * 단순한 덩어리형 캐릭터(점 눈, 작은 입)에 맞춘 규칙 기반 방식이다.
 */
import { canvasOf } from './image'
import { rng } from './util'

export const EXPRESSIONS: Record<string, string> = {
  keep: '원본 표정', dot: '점눈', smile: '방긋', laugh: '깔깔', tongue: '메롱', angry: '화남', sad: '시무룩', cry: '엉엉',
  surprised: '깜짝', sleepy: '졸림', xx: '> <', wink: '윙크', blank: '멍', smug: '흥', love: '하트눈', kiss: '쪽', shock: '충격',
}
export const ARMS: Record<string, string> = { none: '없음', wave: '손 흔들기', up: '만세', cheeks: '볼 감싸기', chest: '손 모으기', hold: '들기', cover: '눈 가리기' }
export const PROPS: Record<string, string> = { none: '없음', flower: '꽃', heart: '하트', phone: '휴대폰', pillow: '베개', cup: '커피', balloon: '풍선', candy: '별사탕' }
export const BGS: Record<string, string> = { none: '없음 (투명)', sky: '하늘·풀밭', pink: '분홍 반짝', night: '밤하늘', dark: '어두운 패널', yellow: '노랑' }

export interface FaceInfo {
  found: boolean
  erased: HTMLCanvasElement
  W: number; H: number
  cx: number; eyeY: number; eyeDx: number; mouthY: number
  lw: number
  body: string
  sideL: number; sideR: number; sideY: number
  top: number; bottom: number
}

const cache = new Map<string, FaceInfo>()

export function faceInfo(key: string, img: CanvasImageSource & { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }): FaceInfo {
  const hit = cache.get(key)
  if (hit) return hit
  const W = (img.naturalWidth ?? img.width) as number, H = (img.naturalHeight ?? img.height) as number
  const c = canvasOf(W, H)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  const id = ctx.getImageData(0, 0, W, H)
  const d = id.data
  const N = W * H
  const A = new Uint8Array(N)
  let top = H, bottom = 0
  for (let p = 0; p < N; p++) if (d[p * 4 + 3] > 128) { A[p] = 1; const y = (p / W) | 0; if (y < top) top = y; if (y > bottom) bottom = y }
  const lum = (p: number) => (d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2]) / 3
  // 외곽선 굵기: 여러 줄에서 왼쪽 가장자리부터 이어지는 어두운 픽셀 수의 중앙값
  const runs: number[] = []
  for (let y = top + ((bottom - top) * 0.2) | 0; y < bottom - (bottom - top) * 0.2; y += 3) {
    let x = 0
    while (x < W && !A[y * W + x]) x++
    let n = 0
    while (x < W && A[y * W + x] && lum(y * W + x) < 110) { n++; x++ }
    if (n) runs.push(n)
  }
  runs.sort((a, b) => a - b)
  const lw = Math.max(2, runs.length ? runs[runs.length >> 1] : Math.max(W, H) / 80)
  // 안쪽 영역: 외곽선보다 충분히 깎은 마스크
  let inner = A
  const er = Math.max(2, Math.round(lw * 2.2))
  for (let it = 0; it < er; it++) {
    const nx = new Uint8Array(N)
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const p = y * W + x; nx[p] = inner[p] & inner[p - 1] & inner[p + 1] & inner[p - W] & inner[p + W] }
    inner = nx
  }
  const isDark = (p: number) => lum(p) < 120
  const isPink = (p: number) => { const r = d[p * 4], g = d[p * 4 + 1], b = d[p * 4 + 2]; return r > 180 && r - g > 10 && r - b > 4 }
  const F = new Uint8Array(N)
  let innerN = 0
  for (let p = 0; p < N; p++) if (inner[p]) { innerN++; if (isDark(p)) F[p] = 1; else if (isPink(p)) F[p] = 2 }
  // 연결 요소
  const comp = new Int32Array(N).fill(-1)
  const comps: { kind: number; n: number; x0: number; x1: number; y0: number; y1: number; sx: number; sy: number }[] = []
  const stack: number[] = []
  for (let p = 0; p < N; p++) {
    if (!F[p] || comp[p] >= 0) continue
    const k = comps.length
    const info = { kind: F[p], n: 0, x0: W, x1: 0, y0: H, y1: 0, sx: 0, sy: 0 }
    comp[p] = k; stack.push(p)
    while (stack.length) {
      const q = stack.pop()!
      const x = q % W, y = (q / W) | 0
      info.n++; info.sx += x; info.sy += y
      if (x < info.x0) info.x0 = x; if (x > info.x1) info.x1 = x; if (y < info.y0) info.y0 = y; if (y > info.y1) info.y1 = y
      for (const r of [q - 1, q + 1, q - W, q + W]) if (r >= 0 && r < N && F[r] === info.kind && comp[r] < 0 && Math.abs((r % W) - x) <= 1) { comp[r] = k; stack.push(r) }
    }
    comps.push(info)
  }
  const feats = comps.filter((c) => c.n > 3 && c.n < innerN * 0.05)
  const bh = bottom - top
  // 눈 후보: 몸 위쪽 15~68% 높이, 가로 가운데 80% 안의 작은 어두운 점
  const darks = feats.filter((c) => c.kind === 1).sort((a, b) => b.n - a.n)
  const eyeCands = darks.filter((c) => { const y = c.sy / c.n, x = c.sx / c.n; return y > top + bh * 0.15 && y < top + bh * 0.68 && x > W * 0.1 && x < W * 0.9 && c.y1 - c.y0 < bh * 0.2 })
  // 몸 색: 안쪽 영역에서 특징이 아닌 픽셀 평균
  let br = 0, bg = 0, bb = 0, bn = 0
  for (let p = 0; p < N; p += 3) if (inner[p] && !F[p]) { br += d[p * 4]; bg += d[p * 4 + 1]; bb += d[p * 4 + 2]; bn++ }
  const body = bn ? `rgb(${Math.round(br / bn)},${Math.round(bg / bn)},${Math.round(bb / bn)})` : '#ffffff'
  // 눈: 크기가 비슷하고 높이가 비슷한 두 점
  let eyes: typeof darks = []
  for (let i = 0; i < eyeCands.length && !eyes.length; i++) for (let j = i + 1; j < eyeCands.length; j++) {
    const a = eyeCands[i], b = eyeCands[j]
    const ay = a.sy / a.n, by = b.sy / b.n, ax = a.sx / a.n, bx = b.sx / b.n
    if (Math.abs(ay - by) < Math.max(4, (a.y1 - a.y0) * 1.5) && Math.abs(ax - bx) > W * 0.08 && Math.min(a.n, b.n) / Math.max(a.n, b.n) > 0.35) { eyes = ax < bx ? [a, b] : [b, a]; break }
  }
  const found = eyes.length === 2
  const cx = found ? (eyes[0].sx / eyes[0].n + eyes[1].sx / eyes[1].n) / 2 : W / 2
  const eyeY = found ? (eyes[0].sy / eyes[0].n + eyes[1].sy / eyes[1].n) / 2 : top + (bottom - top) * 0.42
  const eyeDx = found ? Math.abs(eyes[1].sx / eyes[1].n - eyes[0].sx / eyes[0].n) / 2 : W * 0.14
  const mouths = darks.filter((c) => !eyes.includes(c) && c.sy / c.n > eyeY && c.sy / c.n < eyeY + eyeDx * 1.3 && Math.abs(c.sx / c.n - cx) < eyeDx * 0.8).sort((a, b) => a.sy / a.n - b.sy / b.n)
  const mouthY = mouths.length ? mouths[0].sy / mouths[0].n : eyeY + eyeDx * 0.5
  // 지우기: 얼굴 근처 특징(눈·입·볼터치)을 몸 색으로 덮는다
  const er2 = Math.max(2, Math.round(lw * 0.8))
  const near = (c: (typeof comps)[number]) => Math.abs(c.sx / c.n - cx) < eyeDx * 3.2 && c.sy / c.n > eyeY - eyeDx * 1.2 && c.sy / c.n < mouthY + eyeDx * 1.4
  const kill = new Set(feats.filter(near).map((c) => comps.indexOf(c)))
  const erased = canvasOf(W, H)
  const ectx = erased.getContext('2d')!
  ectx.drawImage(img, 0, 0)
  if (found) {
    const m = /rgb\((\d+),(\d+),(\d+)\)/.exec(body)!
    const out = ectx.getImageData(0, 0, W, H)
    const o = out.data
    for (let p = 0; p < N; p++) {
      if (comp[p] < 0 || !kill.has(comp[p])) continue
      const x = p % W, y = (p / W) | 0
      const rr = comps[comp[p]].kind === 2 ? er2 * 2 : er2
      for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) {
        const xx = x + dx, yy = y + dy
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue
        const q = yy * W + xx
        if (!inner[q] && !(A[q] && lum(q) > 150)) continue
        o[q * 4] = +m[1]; o[q * 4 + 1] = +m[2]; o[q * 4 + 2] = +m[3]; o[q * 4 + 3] = 255
      }
    }
    ectx.putImageData(out, 0, 0)
  }
  // 팔을 붙일 몸 옆구리
  const sideY = Math.min(bottom - lw * 3, Math.round(mouthY + eyeDx * 0.6))
  let sideL = 0, sideR = W - 1
  while (sideL < W && !A[sideY * W + sideL]) sideL++
  while (sideR > 0 && !A[sideY * W + sideR]) sideR--
  const f: FaceInfo = { found, erased, W, H, cx, eyeY, eyeDx, mouthY, lw, body, sideL, sideR, sideY, top, bottom }
  cache.set(key, f)
  return f
}

// ---------- 손그림 선 ----------
const INK = '#2a2a2a'
type Ctx = CanvasRenderingContext2D
function pen(ctx: Ctx, f: FaceInfo, w = 1) { ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = f.lw * w; ctx.lineCap = 'round'; ctx.lineJoin = 'round' }
function wob(ctx: Ctx, pts: [number, number][], j: number, r: () => number) {
  ctx.beginPath()
  pts.forEach(([x, y], i) => { const xx = x + (r() - 0.5) * j, yy = y + (r() - 0.5) * j; if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy) })
  ctx.stroke()
}
function arcPts(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 10): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as [number, number] })
}
function dot(ctx: Ctx, x: number, y: number, r: number) { ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.12, 0, 0, Math.PI * 2); ctx.fill() }
function heart(ctx: Ctx, x: number, y: number, s: number) {
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.9)
  ctx.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.7, y - s * 1.2, x, y - s * 0.45)
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.2, x + s * 1.4, y - s * 0.1, x, y + s * 0.9); ctx.closePath()
}

export function drawBlush(ctx: Ctx, f: FaceInfo) {
  ctx.save(); ctx.fillStyle = 'rgba(255,150,170,0.55)'
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(f.cx + s * f.eyeDx * 1.55, f.eyeY + f.eyeDx * 0.35, f.eyeDx * 0.32, f.eyeDx * 0.22, 0, 0, Math.PI * 2); ctx.fill() }
  ctx.restore()
}

export function drawExpression(ctx: Ctx, key: string, f: FaceInfo, seed = 1) {
  const r = rng(seed)
  const u = f.eyeDx, j = f.lw * 0.35
  const L = f.cx - u, R = f.cx + u, Y = f.eyeY, M = f.mouthY, X = f.cx
  const er = Math.max(f.lw * 0.95, u * 0.13)
  ctx.save(); pen(ctx, f)
  const eyesDot = () => { dot(ctx, L, Y, er); dot(ctx, R, Y, er) }
  const mouthW = () => { wob(ctx, [[X - u * 0.28, M - u * 0.04], [X - u * 0.14, M + u * 0.1], [X, M], [X + u * 0.14, M + u * 0.1], [X + u * 0.28, M - u * 0.04]], j, r) }
  const openMouth = (w: number, h: number, tongue = true) => {
    ctx.beginPath(); ctx.ellipse(X, M + h * 0.4, w, h, 0, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill()
    if (tongue) { ctx.save(); ctx.clip(); ctx.fillStyle = '#f2a0b0'; ctx.beginPath(); ctx.ellipse(X, M + h * 1.1, w * 0.85, h * 0.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore() }
  }
  const happyEyes = (h = 0.22) => { for (const x of [L, R]) wob(ctx, arcPts(x, Y + u * 0.08, u * 0.24, u * h, Math.PI * 1.1, Math.PI * 1.9, 6), j, r) }
  switch (key) {
    case 'dot': eyesDot(); mouthW(); break
    case 'smile': happyEyes(); mouthW(); break
    case 'laugh': for (const [x, s] of [[L, 1], [R, -1]] as const) wob(ctx, [[x - s * u * 0.22, Y - u * 0.16], [x + s * u * 0.12, Y], [x - s * u * 0.22, Y + u * 0.16]], j, r); openMouth(u * 0.32, u * 0.34); break
    case 'tongue': eyesDot(); ctx.beginPath(); ctx.roundRect(X - u * 0.18, M - u * 0.06, u * 0.36, u * 0.95, u * 0.18); ctx.fillStyle = '#f2a0b0'; ctx.fill(); ctx.stroke(); wob(ctx, [[X, M + u * 0.25], [X, M + u * 0.55]], j, r); break
    case 'angry':
      eyesDot()
      for (const s of [-1, 1]) wob(ctx, [[X + s * u * 1.3, Y - u * 0.5], [X + s * u * 0.55, Y - u * 0.25]], j, r)
      wob(ctx, arcPts(X, M + u * 0.18, u * 0.2, u * 0.12, Math.PI * 1.15, Math.PI * 1.85, 6), j, r); break
    case 'smug':
      for (const x of [L, R]) { ctx.lineWidth = f.lw * 1.6; wob(ctx, [[x - u * 0.28, Y], [x + u * 0.28, Y]], j * 0.5, r); ctx.lineWidth = f.lw }
      wob(ctx, [[X - u * 0.12, M], [X + u * 0.12, M]], j, r); break
    case 'sad':
      for (const [x, s] of [[L, -1], [R, 1]] as const) { wob(ctx, [[x - u * 0.24, Y - u * 0.05 * s], [x + u * 0.24, Y + u * 0.05 * s]], j, r); dot(ctx, x, Y + u * 0.14, er * 0.8) }
      wob(ctx, arcPts(X, M + u * 0.16, u * 0.18, u * 0.1, Math.PI * 1.15, Math.PI * 1.85, 6), j, r); break
    case 'cry':
      for (const x of [L, R]) { wob(ctx, [[x - u * 0.26, Y], [x + u * 0.26, Y]], j, r); ctx.save(); ctx.strokeStyle = '#6cc3ff'; ctx.lineWidth = f.lw * 2.2; wob(ctx, [[x, Y + u * 0.1], [x + (x < X ? -1 : 1) * u * 0.06, Y + u * 0.9]], j, r); ctx.restore() }
      openMouth(u * 0.2, u * 0.16, false); break
    case 'surprised': for (const x of [L, R]) { ctx.beginPath(); ctx.arc(x, Y, er * 1.9, 0, Math.PI * 2); ctx.stroke() } ctx.beginPath(); ctx.ellipse(X, M + u * 0.08, u * 0.12, u * 0.16, 0, 0, Math.PI * 2); ctx.stroke(); break
    case 'shock': for (const x of [L, R]) { ctx.beginPath(); ctx.arc(x, Y, er * 2.2, 0, Math.PI * 2); ctx.stroke(); dot(ctx, x, Y, er * 0.6) } openMouth(u * 0.2, u * 0.45, false); break
    case 'sleepy': for (const x of [L, R]) wob(ctx, arcPts(x, Y - u * 0.05, u * 0.24, u * 0.16, Math.PI * 0.1, Math.PI * 0.9, 6), j, r); ctx.beginPath(); ctx.ellipse(X, M + u * 0.05, u * 0.07, u * 0.09, 0, 0, Math.PI * 2); ctx.stroke(); break
    case 'xx': for (const [x, s] of [[L, 1], [R, -1]] as const) wob(ctx, [[x - s * u * 0.2, Y - u * 0.18], [x + s * u * 0.16, Y], [x - s * u * 0.2, Y + u * 0.18]], j, r); wob(ctx, [[X - u * 0.25, M + u * 0.05], [X - u * 0.12, M - u * 0.03], [X, M + u * 0.05], [X + u * 0.12, M - u * 0.03], [X + u * 0.25, M + u * 0.05]], j, r); break
    case 'wink': dot(ctx, L, Y, er); wob(ctx, arcPts(R, Y + u * 0.08, u * 0.24, u * 0.22, Math.PI * 1.1, Math.PI * 1.9, 6), j, r); mouthW(); break
    case 'blank': dot(ctx, L, Y, er * 0.8); dot(ctx, R, Y, er * 0.8); wob(ctx, [[X - u * 0.1, M + u * 0.05], [X + u * 0.1, M + u * 0.05]], j, r); break
    case 'love': ctx.fillStyle = '#ff5c7a'; for (const x of [L, R]) { heart(ctx, x, Y, u * 0.26); ctx.fill() } mouthW(); break
    case 'kiss': eyesDot(); wob(ctx, [[X - u * 0.04, M - u * 0.12], [X + u * 0.12, M - u * 0.04], [X, M + u * 0.02], [X + u * 0.12, M + u * 0.1], [X - u * 0.04, M + u * 0.18]], j, r); break
  }
  ctx.restore()
}

function mitten(ctx: Ctx, f: FaceInfo, x: number, y: number, rot: number, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
  ctx.beginPath(); ctx.ellipse(0, 0, f.eyeDx * 0.36 * s, f.eyeDx * 0.26 * s, 0, 0, Math.PI * 2)
  ctx.fillStyle = f.body; ctx.fill(); pen(ctx, f); ctx.stroke(); ctx.restore()
}

export function handPos(f: FaceInfo, arms: string): [number, number] {
  const u = f.eyeDx
  if (arms === 'hold') return [f.sideR + u * 0.3, f.sideY - u * 0.15]
  if (arms === 'chest') return [f.cx, f.mouthY + u * 0.6]
  return [f.sideR + u * 0.2, f.sideY]
}

export function drawArms(ctx: Ctx, key: string, f: FaceInfo) {
  const u = f.eyeDx
  switch (key) {
    case 'wave': mitten(ctx, f, f.sideR + u * 0.12, f.eyeY - u * 0.45, -1.1); for (const a of [0.2, 0.55]) { ctx.save(); pen(ctx, f, 0.8); ctx.beginPath(); ctx.arc(f.sideR + u * 0.1, f.eyeY - u * 0.45, u * (0.55 + a), -1.6, -0.9); ctx.stroke(); ctx.restore() } break
    case 'up': mitten(ctx, f, f.sideL + u * 0.05, f.eyeY - u * 0.7, 1.0); mitten(ctx, f, f.sideR - u * 0.05, f.eyeY - u * 0.7, -1.0); break
    case 'cheeks': for (const s of [-1, 1]) mitten(ctx, f, f.cx + s * u * 1.7, f.eyeY + u * 0.4, s * 1.3, 0.95); break
    case 'chest': mitten(ctx, f, f.cx - u * 0.22, f.mouthY + u * 0.62, 0.5, 0.85); mitten(ctx, f, f.cx + u * 0.22, f.mouthY + u * 0.62, -0.5, 0.85); break
    case 'hold': mitten(ctx, f, f.sideR + u * 0.3, f.sideY - u * 0.15, -0.3); break
    case 'cover': for (const s of [-1, 1]) mitten(ctx, f, f.cx + s * u, f.eyeY, s * 0.2, 1.15); break
  }
}

/** 몸 뒤에 그릴 소품이면 true */
export const BEHIND_PROPS = new Set(['pillow'])

export function drawProp(ctx: Ctx, key: string, f: FaceInfo, arms: string) {
  const u = f.eyeDx
  const [hx, hy] = handPos(f, arms)
  const held = arms === 'hold' || arms === 'chest'
  ctx.save(); pen(ctx, f)
  switch (key) {
    case 'flower': {
      const x = held ? hx : f.sideR + u * 0.4, y = held ? hy : f.sideY
      wob(ctx, [[x, y], [x + u * 0.15, y - u * 1.0]], f.lw * 0.3, rng(3))
      ctx.fillStyle = '#7cc47f'; ctx.beginPath(); ctx.ellipse(x + u * 0.25, y - u * 0.5, u * 0.18, u * 0.08, -0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#ef8a6a'; ctx.beginPath(); ctx.ellipse(x + u * 0.17, y - u * 1.25, u * 0.3, u * 0.36, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      wob(ctx, arcPts(x + u * 0.17, y - u * 1.45, u * 0.16, u * 0.08, 0, Math.PI, 6), f.lw * 0.2, rng(4))
      break
    }
    case 'heart': { const x = held ? hx : f.cx, y = held ? hy - u * 0.1 : f.mouthY + u * 0.8; ctx.fillStyle = '#f08a5d'; heart(ctx, x, y, u * 0.45); ctx.fill(); ctx.stroke(); break }
    case 'phone': { const x = held ? hx : f.sideR + u * 0.2, y = held ? hy - u * 0.4 : f.sideY - u * 0.3; ctx.fillStyle = '#555'; ctx.beginPath(); ctx.roundRect(x - u * 0.2, y - u * 0.35, u * 0.4, u * 0.7, u * 0.08); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#bde3ff'; ctx.fillRect(x - u * 0.13, y - u * 0.26, u * 0.26, u * 0.46); break }
    case 'pillow': { const x = f.cx, y = f.bottom - u * 0.2; ctx.fillStyle = '#f4b6c2'; ctx.beginPath(); ctx.roundRect(x - u * 2.6, y - u * 0.5, u * 5.2, u * 1.0, u * 0.45); ctx.fill(); ctx.stroke(); break }
    case 'cup': { const x = held ? hx : f.sideR + u * 0.2, y = held ? hy - u * 0.35 : f.sideY - u * 0.2; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(x - u * 0.28, y - u * 0.35); ctx.lineTo(x + u * 0.28, y - u * 0.35); ctx.lineTo(x + u * 0.2, y + u * 0.35); ctx.lineTo(x - u * 0.2, y + u * 0.35); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#b07a4f'; ctx.fillRect(x - u * 0.24, y - u * 0.05, u * 0.47, u * 0.18); break }
    case 'balloon': { const x = held ? hx : f.sideR + u * 0.3, y = held ? hy : f.sideY; wob(ctx, [[x, y], [x + u * 0.3, y - u * 1.2]], f.lw * 0.3, rng(5)); ctx.fillStyle = '#ff9db2'; ctx.beginPath(); ctx.ellipse(x + u * 0.35, y - u * 1.65, u * 0.45, u * 0.55, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); break }
    case 'candy': { const x = held ? hx : f.sideR + u * 0.3, y = held ? hy : f.sideY; wob(ctx, [[x, y], [x + u * 0.1, y - u * 0.9]], f.lw * 0.3, rng(6)); ctx.fillStyle = '#ffd84d'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (Math.PI * i) / 5 - Math.PI / 2, rr = i % 2 ? u * 0.17 : u * 0.38; ctx.lineTo(x + u * 0.1 + Math.cos(a) * rr, y - u * 1.15 + Math.sin(a) * rr) } ctx.closePath(); ctx.fill(); ctx.stroke(); break }
  }
  ctx.restore()
}

/** 360 캔버스 위 배경 패널 (모서리는 투명하게 남긴다) */
export function drawBackground(ctx: Ctx, key: string, S: number) {
  const m = 14, w = S - m * 2, rad = 30
  const panel = () => { ctx.beginPath(); ctx.roundRect(m, m, w, w, rad) }
  ctx.save()
  panel(); ctx.clip()
  switch (key) {
    case 'sky': {
      ctx.fillStyle = '#b9dcff'; ctx.fillRect(0, 0, S, S)
      ctx.fillStyle = '#cfe8a0'; ctx.beginPath(); ctx.moveTo(0, S * 0.52); ctx.quadraticCurveTo(S / 2, S * 0.47, S, S * 0.53); ctx.lineTo(S, S); ctx.lineTo(0, S); ctx.closePath(); ctx.fill()
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke()
      for (const [x, y, k] of [[S * 0.22, S * 0.2, 1], [S * 0.75, S * 0.13, 0.8]]) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - 18 * k, y + 4, 14 * k, 0, Math.PI * 2); ctx.arc(x, y - 4, 20 * k, 0, Math.PI * 2); ctx.arc(x + 20 * k, y + 4, 14 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke() }
      break
    }
    case 'pink': ctx.fillStyle = '#f4a9b8'; ctx.fillRect(0, 0, S, S); ctx.fillStyle = 'rgba(255,255,255,0.7)'; for (const [x, y, r] of [[60, 120, 10], [300, 90, 7], [280, 260, 12], [80, 280, 6], [190, 50, 5]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill() } break
    case 'night': ctx.fillStyle = '#5b6aa8'; ctx.fillRect(0, 0, S, S); ctx.fillStyle = '#fff4c2'; ctx.beginPath(); ctx.arc(S * 0.78, S * 0.2, 22, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#5b6aa8'; ctx.beginPath(); ctx.arc(S * 0.74, S * 0.17, 20, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; for (const [x, y] of [[60, 60], [120, 100], [250, 140], [40, 180]]) { ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill() } ctx.fillStyle = '#8a6f9e'; ctx.fillRect(0, S * 0.78, S, S); break
    case 'dark': ctx.fillStyle = '#3a3340'; ctx.fillRect(0, 0, S, S); break
    case 'yellow': ctx.fillStyle = '#ffe99a'; ctx.fillRect(0, 0, S, S); break
  }
  ctx.restore()
}
