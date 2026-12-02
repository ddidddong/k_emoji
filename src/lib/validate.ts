import { zipSync } from 'fflate'
import type { Cut, Project } from '../types'
import { RULESET, STILL_CANVAS, TYPE_RULES } from '../rules'
import { captionLength } from './caption'
import { canvasToPng, ensureProjectImages, needsManual, renderCut } from './render'
import { readPngInfo } from './png'
import { captionShown } from './scenario'
import { sha256Hex } from './util'

export interface Issue { code: string; severity: 'error' | 'warn'; slot?: number; message: string }
export interface OutFile { name: string; slot: number; bytes: Uint8Array; hash: string }
export interface ValidationResult { files: OutFile[]; issues: Issue[]; ok: boolean; captionOn: number; captionOff: number; at: number }

const EMOJI = /\p{Extended_Pictographic}/u

export function captionIssues(cut: Cut, setOn: boolean, slot?: number): Issue[] {
  if (!captionShown(cut, setOn)) return []
  const out: Issue[] = []
  const n = captionLength(cut.caption)
  if (n > RULESET.captionMaxLength) out.push({ code: 'caption-length', severity: 'error', slot, message: `대사 "${cut.caption}"가 ${n}글자예요. ${RULESET.captionMaxLength}글자 이내로 줄여 주세요.` })
  if (EMOJI.test(cut.caption)) out.push({ code: 'glyph', severity: 'error', slot, message: '이모지는 허용 폰트(Pretendard)에 글리프가 없어요. 글자로 바꿔 주세요.' })
  return out
}

export async function renderAll(p: Project): Promise<OutFile[]> {
  await ensureProjectImages(p)
  await document.fonts.ready
  const files: OutFile[] = []
  for (let i = 0; i < p.cuts.length; i++) {
    const c = renderCut(p, p.cuts[i], { captionsOn: p.captionsEnabled })
    const bytes = await canvasToPng(c)
    files.push({ name: `${String(i + 1).padStart(2, '0')}.png`, slot: i + 1, bytes, hash: await sha256Hex(bytes) })
  }
  return files
}

function alphaStats(c: HTMLCanvasElement) {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
  let opaque = 0, clear = 0, border = 0, borderN = 0
  const W = c.width, H = c.height
  for (let i = 0; i < W * H; i++) {
    const a = d[i * 4 + 3]
    if (a > 0) opaque++
    else clear++
    const x = i % W, y = (i / W) | 0
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { borderN++; if (a > 200) border++ }
  }
  return { opaque, clear, borderRatio: border / borderN, coverage: opaque / (W * H) }
}

export async function validateProject(p: Project): Promise<ValidationResult> {
  const rule = TYPE_RULES[p.type ?? 'still']
  const issues: Issue[] = []
  if (p.cuts.length !== rule.count) issues.push({ code: 'count', severity: 'error', message: `${rule.label}는 ${rule.count}개가 필요해요. 지금 ${p.cuts.length}개예요.` })
  const files = await renderAll(p)
  const seen = new Map<string, number>()
  let on = 0, off = 0
  for (let i = 0; i < p.cuts.length; i++) {
    const cut = p.cuts[i]
    const slot = i + 1
    const f = files[i]
    const info = readPngInfo(f.bytes)
    if (!info) { issues.push({ code: 'parse', severity: 'error', slot, message: 'PNG 파일을 만들지 못했어요.' }); continue }
    if (info.width !== STILL_CANVAS || info.height !== STILL_CANVAS) issues.push({ code: 'canvas', severity: 'error', slot, message: `캔버스가 ${info.width}×${info.height}예요. 360×360이어야 해요.` })
    if (f.bytes.length > rule.maxBytes) issues.push({ code: 'bytes', severity: 'error', slot, message: `용량 ${f.bytes.length.toLocaleString()}바이트가 상한 ${rule.maxBytes.toLocaleString()}바이트를 넘어요. 효과·질감을 줄여 주세요.` })
    if (info.ppmX !== 2835) issues.push({ code: 'dpi', severity: 'error', slot, message: '72 dpi 정보가 없어요.' })
    const c = renderCut(p, cut, { captionsOn: p.captionsEnabled })
    const a = alphaStats(c)
    if (a.opaque === 0) issues.push({ code: 'empty', severity: 'error', slot, message: '이미지가 비어 있어요.' })
    else if (a.clear === 0) issues.push({ code: 'opaque', severity: 'error', slot, message: '배경이 투명하지 않아요.' })
    else if (a.borderRatio > 0.5) issues.push({ code: 'border', severity: 'warn', slot, message: '가장자리가 불투명해요. 투명 배경인지 확인해 주세요.' })
    if (a.coverage < 0.12) issues.push({ code: 'small', severity: 'warn', slot, message: '캐릭터가 작아 보여요. 크기를 키워 보세요.' })
    issues.push(...captionIssues(cut, p.captionsEnabled, slot))
    if (captionShown(cut, p.captionsEnabled) && cut.caption.trim()) on++
    else off++
    for (const m of needsManual(p, cut)) issues.push({ code: 'manual', severity: 'warn', slot, message: m })
    const dup = seen.get(f.hash)
    if (dup) issues.push({ code: 'dup', severity: 'warn', slot, message: `${dup}번 슬롯과 완전히 같은 이미지예요.` })
    else seen.set(f.hash, slot)
    if (!cut.approved || cut.approvedHash !== f.hash) issues.push({ code: 'review', severity: 'error', slot, message: '창작자 검토(승인)가 필요해요.' })
  }
  const prov = p.assets.filter((a) => isUsed(p, a.id))
  for (const a of prov) if (!a.derivedFrom && a.provenance !== 'own') issues.push({ code: 'provenance', severity: 'error', message: `"${a.label}"의 제작 출처가 ${a.provenance === 'genai' ? '생성형 AI 사용' : '확인 필요'}예요. 제안 ZIP이 잠겨요.` })
  const ok = !issues.some((i) => i.severity === 'error')
  return { files, issues, ok, captionOn: on, captionOff: off, at: Date.now() }
}

export function isUsed(p: Project, id: string): boolean {
  if (p.baseAssetId === id) return true
  if (p.point?.importedLayerId === id && p.point.selectedId !== 'none') return true
  if (p.analysis && Object.values(p.analysis.views).includes(id)) return p.cuts.some((c) => p.analysis!.views[c.view] === id)
  return p.cuts.some((c) => c.scene.replaceAssetId === id || c.scene.overlayAssetId === id)
}

export function buildZip(files: OutFile[]): Uint8Array {
  const entries: Record<string, Uint8Array> = {}
  for (const f of files) entries[f.name] = f.bytes
  return zipSync(entries, { level: 0 })
}
