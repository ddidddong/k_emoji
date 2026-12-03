import type { Look, Analysis, CaptionStyle, CompositionKey, Cut, EffectKey, EmotionKey, EmotionSheet, LifeState, PointCandidate, Scene, SheetCell, Variant, ViewKey } from '../types'
import { COMPOSITION_RULES, RULESET, TYPE_RULES } from '../rules'
import { captionOk } from './caption'
import { LEXICONS, isStateWord } from './lexicon'
import { pick, rng, shuffle, uid } from './util'

export const EMOTIONS = RULESET.emotionSet

export interface PosePreset { name: string; manual: boolean; x?: number; y?: number; rot?: number; scale?: number; squash?: number; flip?: boolean }
export const POSES: PosePreset[] = [
  { name: '기본 서기', manual: false },
  { name: '고개 기울이기', manual: false, rot: 12 },
  { name: '반대로 기울이기', manual: false, rot: -12 },
  { name: '점프', manual: false, y: -0.08, squash: 1.06 },
  { name: '웅크리기', manual: false, y: 0.06, squash: 0.84 },
  { name: '고개 숙이기', manual: false, rot: 8, y: 0.04, squash: 0.94 },
  { name: '꾸벅', manual: false, rot: 20, y: 0.05 },
  { name: '기대기', manual: false, rot: -16, x: 0.04 },
  { name: '들썩들썩', manual: false, rot: -8, y: -0.04 },
  { name: '움츠리기', manual: false, scale: 0.86, squash: 0.92 },
  { name: '뒤로 물러나기', manual: false, scale: 0.78, x: 0.1 },
  { name: '누워 뒹굴기', manual: false, rot: 90, y: 0.12, scale: 0.85 },
  { name: '쿵쿵 구르기', manual: false, squash: 0.9, y: 0.03 },
  { name: '만세', manual: true },
  { name: '손 모으기', manual: true },
  { name: '주먹 쥐기', manual: true },
  { name: '뒤돌기', manual: true, flip: true },
  { name: '엎드리기', manual: true, rot: 90, y: 0.12 },
  { name: '벽 짚기', manual: true },
  { name: '양반다리 앉기', manual: true, squash: 0.85, y: 0.05 },
]
export const poseOf = (n: string) => POSES.find((p) => p.name === n) ?? POSES[0]

const POSE_BY: Record<EmotionKey, string[]> = {
  기쁨: ['고개 기울이기', '점프', '손 모으기', '만세'],
  슬픔: ['고개 숙이기', '웅크리기', '엎드리기', '들썩들썩'],
  화남: ['기본 서기', '뒤돌기', '주먹 쥐기', '쿵쿵 구르기'],
  즐거움: ['고개 기울이기', '들썩들썩', '반대로 기울이기', '점프'],
  두려움: ['움츠리기', '뒤로 물러나기', '웅크리기', '벽 짚기'],
  놀람: ['기본 서기', '점프', '만세', '뒤로 물러나기'],
  사랑: ['기대기', '손 모으기', '고개 기울이기', '점프'],
  졸림: ['꾸벅', '기대기', '누워 뒹굴기', '웅크리기'],
}

const EXPRESSION: Record<EmotionKey, string[]> = {
  기쁨: ['살짝 눈웃음', '입 크게 벌린 함박웃음', '볼 빨개진 포근한 미소', '눈 질끈 감고 소리치는 얼굴'],
  슬픔: ['처진 눈썹, 입 삐죽', '눈물 한 줄 흐르는 얼굴', '입 크게 벌리고 엉엉', '눈물 범벅인데 웃는 얼굴'],
  화남: ['반쯤 감긴 눈, 일자 입', '볼 부풀린 삐진 얼굴', '눈썹 치켜뜬 극대노', '이 악문 씩씩 얼굴'],
  즐거움: ['감은 눈 웃음', '입 벌리고 활짝', '눈 반짝 흥분한 얼굴', '신나서 눈 감고 리듬 타는 얼굴'],
  두려움: ['눈동자 흔들림', '입 꾹 다문 덜덜 얼굴', '눈 커지고 입 벌린 비명', '눈 가리고 떠는 얼굴'],
  놀람: ['눈 동그래짐', '눈·입 동그랗게', '동공 지진', '입 떡 벌어진 얼음'],
  사랑: ['볼 붉어진 미소', '눈이 하트', '녹아내리는 표정', '윙크하며 뽀뽀 입'],
  졸림: ['반쯤 감긴 눈', '눈 감고 입 벌린 하품', '침 흘리며 숙면', '베개에 얼굴 파묻음'],
}

const BEATS: Record<EmotionKey, [string, string, string][]> = {
  기쁨: [['낮게 웅크림', '한 번 통통', '반짝'], ['고개 갸웃', '방긋', '볼 빨개짐'], ['두 팔 모음', '폴짝', '하트 퐁']],
  슬픔: [['고개 숙임', '눈물 한 방울', '멈춤'], ['입 삐죽', '울컥', '엉엉'], ['훌쩍', '눈물 줄기', '털썩']],
  화남: [['작게 떨림', '앞으로 툭', '정지'], ['팔짱', '홱 돌아섬', '흥'], ['발 구름', '쾅', '김 뿜음']],
  즐거움: [['좌우 까딱', '두 번 흔들림', '미소'], ['둠칫', '둠칫', '포즈'], ['폴짝', '빙글', '착지']],
  두려움: [['뒤로 물러남', '가볍게 떨림', '숨 고름'], ['움찔', '덜덜', '웅크림'], ['두리번', '흠칫', '숨음']],
  놀람: [['위로 움찔', '잠시 정지', '착지'], ['눈 깜빡', '동그래짐', '얼음'], ['헉', '뒤로 휘청', '굳음']],
  사랑: [['몸 기울임', '작은 하트 뜸', '미소'], ['두 손 모음', '눈 하트', '몸 꼬기'], ['다가감', '꼬옥', '하트 뿅']],
  졸림: [['한 번 꾸벅', '눈 감음', '고개 기댐'], ['하품', '눈 비빔', '털썩'], ['꾸벅', '꾸벅', '쿨쿨']],
}

const EFFECTS: Record<EmotionKey, EffectKey[][]> = {
  기쁨: [['sparkles'], ['sparkles', 'blush'], ['hearts', 'blush'], ['sparkles', 'focus']],
  슬픔: [['gloom'], ['tears'], ['tears', 'tearPuddle'], ['tears', 'notes']],
  화남: [['gloom'], ['anger'], ['anger', 'steam', 'shade'], ['anger', 'shake', 'steam']],
  즐거움: [['notes'], ['notes', 'sparkles'], ['notes', 'shake'], ['notes', 'shake', 'sparkles']],
  두려움: [['sweat'], ['shake', 'sweat'], ['shake', 'gloom', 'sweat'], ['shake', 'shade']],
  놀람: [['exclaim'], ['surprise', 'exclaim'], ['surprise', 'focus', 'sweat'], ['surprise', 'shake']],
  사랑: [['blush'], ['hearts', 'blush'], ['heartFrame', 'hearts'], ['hearts', 'heartFrame', 'blush']],
  졸림: [['zzz'], ['zzz', 'gloom'], ['zzz'], ['zzz', 'sweat']],
}

const INTENTS: Record<EmotionKey, string[]> = {
  기쁨: ['좋은 소식 축하', '칭찬 받았을 때', '감사 인사', '대답·리액션(넵)'],
  슬픔: ['속상함 내비칠 때', '서운할 때', '위로가 필요할 때', '사과할 때'],
  화남: ['장난 그만하라고 할 때', '짜증날 때', '거절할 때', '삐졌을 때'],
  즐거움: ['농담에 웃을 때', '신날 때', '응원할 때', '놀자고 할 때'],
  두려움: ['긴장될 때', '망설일 때', '무서운 얘기 들었을 때', '부탁할 때'],
  놀람: ['뜻밖의 소식', '깜짝 놀랐을 때', '대답·리액션(헐)', '확인할 때'],
  사랑: ['고마움 표현', '애정 표현', '인사(안녕)', '응원할 때'],
  졸림: ['잘 자 인사', '피곤할 때', '나중에 얘기하자', '아침 인사'],
}

export const PATTERNS: Record<CompositionKey, string> = {
  전신: '전신 기본 구도 (같은 실루엣, 자세만 변경)',
  클로즈업: '얼굴 클로즈업 (얼굴만 크게 확대)',
  빼꼼: '벽 뒤에서 빼꼼 (화면 가장자리에 잘린 구도)',
  뒷모습: '뒷모습 (돌아선 실루엣)',
  복제: '여러 마리 복제',
  '소품 중심': '생활 소품·상황 소품 연출',
  '배경 패널': '배경 패널로 분위기 전환',
}

const COMP_BY: Record<EmotionKey, CompositionKey[]> = {
  기쁨: ['전신', '클로즈업', '복제', '소품 중심'],
  슬픔: ['클로즈업', '전신', '배경 패널', '뒷모습'],
  화남: ['클로즈업', '뒷모습', '배경 패널', '전신'],
  즐거움: ['전신', '복제', '클로즈업', '전신'],
  두려움: ['빼꼼', '전신', '배경 패널', '클로즈업'],
  놀람: ['클로즈업', '전신', '배경 패널', '빼꼼'],
  사랑: ['전신', '소품 중심', '클로즈업', '복제'],
  졸림: ['전신', '소품 중심', '클로즈업', '빼꼼'],
}

const ACTION_POSE: Record<string, string> = {
  '쾅 쾅 대는': '쿵쿵 구르기', '돌아서는': '뒤돌기', '주먹을 부르는': '주먹 쥐기', '방방뛰기': '점프', '점프': '점프', '둠칫': '들썩들썩',
  '흔들흔들': '들썩들썩', '흔들기': '들썩들썩', '이불 속에 숨는': '웅크리기', '벽 뒤에 숨는': '벽 짚기', '뒷걸음질 치는': '뒤로 물러나기',
  '펄쩍 뛰는': '점프', '뒤로 넘어지는': '누워 뒹굴기', '꾸벅꾸벅 조는': '꾸벅', '기대서 자는': '기대기', '바닥에 녹는': '엎드리기',
  '엎어져 자는': '엎드리기', '뒹굴뒹굴': '누워 뒹굴기', '안아주는': '손 모으기', '꼬옥 안는': '손 모으기', '손하트 하는': '손 모으기',
}

/** 감정 × 강도 열별 기본 베리에이션 (표정·팔·소품·배경) */
export const LOOKS: Record<EmotionKey, Look[]> = {
  기쁨: [{ face: 'smile', blush: true }, { face: 'laugh', arms: 'up' }, { face: 'dot', blush: true, arms: 'hold', prop: 'flower' }, { face: 'tongue', bg: 'yellow' }],
  슬픔: [{ face: 'sad' }, { face: 'cry' }, { face: 'cry', bg: 'night' }, { face: 'sad', prop: 'pillow' }],
  화남: [{ face: 'smug' }, { face: 'angry', bg: 'dark' }, { face: 'angry', arms: 'chest' }, { face: 'shock' }],
  즐거움: [{ face: 'laugh' }, { face: 'tongue' }, { face: 'wink', arms: 'wave' }, { face: 'laugh', bg: 'sky' }],
  두려움: [{ face: 'xx' }, { face: 'surprised', arms: 'cheeks' }, { face: 'cry', arms: 'cover' }, { face: 'shock', bg: 'dark' }],
  놀람: [{ face: 'surprised' }, { face: 'blank' }, { face: 'shock' }, { face: 'surprised', arms: 'up' }],
  사랑: [{ face: 'smile', blush: true, arms: 'chest', prop: 'heart' }, { face: 'love' }, { face: 'kiss', blush: true, bg: 'pink' }, { face: 'wink', arms: 'hold', prop: 'flower' }],
  졸림: [{ face: 'sleepy' }, { face: 'sleepy', prop: 'pillow' }, { face: 'sleepy', bg: 'night' }, { face: 'blank', arms: 'hold', prop: 'cup' }],
}
const POSE_ARMS: Record<string, string> = { 만세: 'up', '손 모으기': 'chest', '주먹 쥐기': 'chest', '벽 짚기': 'wave' }

export interface GenCtx {
  a: Analysis
  life: LifeState
  point: PointCandidate | null
  captionsOn: boolean
}

const LIVELY = ['개구쟁이', '발랄', '장난꾸러기', '텐션왕', '오두방정', '똥꼬발랄']

/** 말투 설정에 따라 어미를 바꾼다. 7글자를 넘으면 원래 말을 쓴다. */
export function applyTone(w: string, tone: '반말' | '존댓말'): string {
  if (tone === '반말') return w
  const m = w.match(/^(.*?)([.!?~…]*)$/)!
  const [, core, tail] = m
  let out = core
  if (/야$/.test(core)) out = core.slice(0, -1) + '예요'
  else if (/[해아어워와줘]$/.test(core)) out = core + '요'
  else return w
  const res = out + tail
  return captionOk(res) ? res : w
}

export function captionWords(e: EmotionKey, col: number): string[] {
  const c = LEXICONS[e].columns[col]
  if (!c || c.kind !== 'caption') return []
  return c.words.filter((w) => !isStateWord(w) && captionOk(w))
}

function stateWords(e: EmotionKey, col: number): string[] {
  const c = LEXICONS[e].columns[col]
  return c ? c.words.filter((w) => c.kind === 'action' || isStateWord(w) || !captionOk(w)) : []
}

function gagFor(e: EmotionKey, quirks: string): string | null {
  const q = quirks
  if (e === '놀람' && q.includes('방구')) return '방구 뀌고 깜짝'
  if (e === '즐거움' && q.includes('놀리')) return '친구 놀리며 메롱'
  if (e === '화남' && q.includes('코 파')) return '코 파며 무시'
  if (e === '졸림' && q.includes('낮잠')) return '낮잠 자다 침 흘림'
  return null
}

/** 감정 × 강도 열 하나에서 컷 기획안 하나를 만든다. */
export function makeVariant(e: EmotionKey, col: number, seed: number, ctx: GenCtx, compIndex = 0): Variant {
  const r = rng(seed * 31 + col * 7 + e.charCodeAt(0))
  const persona = ctx.life.persona
  const lively = persona.personality.some((k) => LIVELY.includes(k))
  const lex = LEXICONS[e]
  const colDef = lex.columns[col]
  const isAction = colDef.kind === 'action'
  // 대사 후보: 행동 열이면 바로 앞 열에서
  const capCol = isAction ? col - 1 : col
  let caps = captionWords(e, capCol)
  if (!caps.length) caps = captionWords(e, 1)
  let word = pick(r, colDef.words)
  if (e === '슬픔' && isAction && lively) word = pick(r, colDef.words.filter((w) => w.startsWith('슬픈데')))
  const raw = pick(r, caps)
  const caption = ctx.captionsOn ? applyTone(raw, ctx.a.speechTone) : ''
  const states = stateWords(e, col)
  let expression = EXPRESSION[e][col]
  if (states.length && !isAction) expression += ` · "${pick(r, states)}" 느낌`
  const gag = gagFor(e, persona.quirks)
  if (gag && col >= 2) expression += ` · ${gag}`
  if (e === '사랑' && ctx.point) expression += ` · ${ctx.point.keyword}이 분홍색으로 물듦`
  const beats = pick(r, BEATS[e]).slice() as [string, string, string]
  if (isAction) beats[1] = word
  const effects = EFFECTS[e][col].slice()
  let pose = POSE_BY[e][col]
  if (isAction && ACTION_POSE[word]) pose = ACTION_POSE[word]
  const comps = COMP_BY[e]
  const composition = comps[(col + compIndex) % comps.length]
  const intent = INTENTS[e][(col + seed) % 4]
  return {
    id: uid('v'),
    intensity: col + 1,
    word,
    expression,
    motionBeats: beats,
    effects,
    caption,
    chatIntent: col === 2 && e === '기쁨' ? '감사·응원' : intent,
    pose,
    composition,
    pattern: PATTERNS[composition],
    look: { ...LOOKS[e][col], ...(POSE_ARMS[pose] && !LOOKS[e][col].arms ? { arms: POSE_ARMS[pose] } : {}) },
  }
}

export function variantsFor(e: EmotionKey, seed: number, ctx: GenCtx): Variant[] {
  // 캐릭터 표현 강도(1~4)를 기본 열로, 대사가 꺼지면 한 단계 세게 (PRD 대사 ON/OFF 제안 동작)
  const base = Math.min(3, Math.max(0, ctx.a.intensity - 1 + (ctx.captionsOn ? 0 : 1)))
  const cols = [base, (base + 1) % 4, (base + 3) % 4]
  return cols.map((c, i) => makeVariant(e, c, seed + i, ctx, i))
}

export function buildSheet(ctx: GenCtx, perEmotion: number, prev?: EmotionSheet | null): EmotionSheet {
  const cells: SheetCell[] = EMOTIONS.map((e, i) => {
    const old = prev?.cells[i]
    const variants = variantsFor(e, old?.seed ?? 0, ctx)
    return {
      emotion: e,
      allocated: old?.allocated ?? perEmotion,
      variants,
      selected: 0,
      caption: variants[0].caption,
      captionOrigin: 'suggested',
      captionEnabled: old?.captionEnabled ?? null,
      seed: old?.seed ?? 0,
    }
  })
  return {
    title: prev?.title || ctx.life.persona.name,
    personality: prev?.personality || ctx.life.persona.personality.join(', '),
    cells,
    checklist: {},
    confirmed: false,
  }
}

export function regenerateCell(cell: SheetCell, ctx: GenCtx): SheetCell {
  const seed = cell.seed + 1
  const variants = variantsFor(cell.emotion, seed, ctx)
  return { ...cell, seed, variants, selected: 0, caption: variants[0].caption, captionOrigin: 'suggested' }
}

/** 감정당 컷 수에 따라 강도 열을 고른다 (4→1~4열, 3→1·2·3열, 2→2·4열) */
export function columnsFor(n: number): number[] {
  if (n >= 4) return Array.from({ length: n }, (_, i) => i % 4)
  if (n === 3) return [0, 1, 2]
  if (n === 2) return [1, 3]
  if (n === 1) return [1]
  return []
}

const VIEW_CYCLE: ViewKey[] = ['정면', '3/4', '정면', '측면', '위에서 본 정면', '정면', '3/4', '정면']

export function defaultCaptionStyle(): CaptionStyle {
  return { pos: 'top', size: 54, weight: 900, color: '#222222', vertical: false }
}

export function sceneFor(pose: string, comp: CompositionKey, view: ViewKey): Scene {
  const p = poseOf(pose)
  const s: Scene = {
    x: p.x ?? 0, y: p.y ?? 0, scale: p.scale ?? 1, rot: p.rot ?? 0, flip: !!p.flip, squash: p.squash ?? 1,
    effects: [], caption: defaultCaptionStyle(), replaceAssetId: null, overlayAssetId: null,
    overlay: { x: 0.25, y: 0.2, scale: 0.4, rot: 0 }, panelColor: null,
  }
  switch (comp) {
    case '클로즈업': s.scale *= 1.45; s.y += 0.1; break
    case '빼꼼': s.x += 0.36; s.rot += -14; s.scale *= 0.95; s.y += 0.05; break
    case '뒷모습': s.flip = !s.flip; break
    case '복제': s.scale *= 0.62; break
    case '소품 중심': s.scale *= 0.7; s.x -= 0.14; s.y += 0.06; break
    case '배경 패널': s.panelColor = '#3a3340'; s.scale *= 0.85; break
  }
  if (view === '측면' || view === '3/4') s.flip = !s.flip && comp !== '뒷모습' ? false : s.flip
  return s
}

export function expandStoryboard(sheet: EmotionSheet, ctx: GenCtx): Cut[] {
  const cuts: Cut[] = []
  let k = 0
  const globalComps: CompositionKey[] = []
  sheet.cells.forEach((cell) => {
    const cols = columnsFor(cell.allocated)
    const sel = cell.variants[cell.selected]
    let jSel = sel ? cols.indexOf(sel.intensity - 1) : 0
    if (jSel < 0) jSel = 0
    cols.forEach((col0, j) => {
      const isSel = j === jSel && !!sel
      const col = isSel ? sel.intensity - 1 : col0
      const v = isSel ? { ...sel } : makeVariant(cell.emotion, col, cell.seed + 100 + j, ctx, j)
      const caption = isSel ? cell.caption : v.caption
      const viewIdx = k % VIEW_CYCLE.length
      let view = VIEW_CYCLE[viewIdx]
      const comp = v.composition
      if (comp === '뒷모습') view = '뒷모습'
      globalComps.push(comp)
      const scene = sceneFor(v.pose, comp, view)
      scene.effects = v.effects
      Object.assign(scene, v.look ?? {})
      if (scene.bg && scene.bg !== 'none') scene.panelColor = null
      cuts.push({
        id: uid('cut'),
        emotion: cell.emotion,
        intensity: col + 1,
        chatIntent: v.chatIntent,
        expression: v.expression,
        pose: v.pose,
        view,
        composition: comp,
        effects: v.effects,
        motionBeats: v.motionBeats,
        caption,
        captionOrigin: isSel ? cell.captionOrigin : 'suggested',
        captionEnabled: cell.captionEnabled,
        fontId: 'pretendard',
        scene,
        edited: false,
        approved: false,
        approvedHash: null,
      })
      k++
    })
  })
  return cuts
}

export function captionShown(cut: Cut, setOn: boolean): boolean {
  return cut.captionEnabled ?? setOn
}

export interface CompositionReport {
  total: number
  front: number
  frontOver: boolean
  distinctPoses: number
  poseShort: boolean
  compTypes: CompositionKey[]
  compShort: boolean
  missingComps: CompositionKey[]
  adjacent: number[]
  frontSlots: number[]
}

export function compositionReport(cuts: Cut[]): CompositionReport {
  const total = cuts.length
  const frontSlots = cuts.map((c, i) => (c.view === '정면' ? i : -1)).filter((i) => i >= 0)
  const front = frontSlots.length
  const poseKeys = new Set(cuts.map((c) => `${c.pose}|${c.composition}|${c.view}`))
  const compTypes = Array.from(new Set(cuts.map((c) => c.composition)))
  const all = Object.keys(PATTERNS) as CompositionKey[]
  const adjacent: number[] = []
  for (let i = 1; i < cuts.length; i++) if (cuts[i].view === cuts[i - 1].view && cuts[i].pose === cuts[i - 1].pose) adjacent.push(i)
  return {
    total,
    front,
    frontOver: total > 0 && front / total > COMPOSITION_RULES.maxFrontRatio,
    distinctPoses: poseKeys.size,
    poseShort: poseKeys.size < Math.ceil(total * COMPOSITION_RULES.minPoseRatio),
    compTypes,
    compShort: compTypes.length < COMPOSITION_RULES.minCompositionTypes,
    missingComps: all.filter((c) => !compTypes.includes(c)),
    adjacent,
    frontSlots,
  }
}

export function perEmotionFor(type: keyof typeof TYPE_RULES) { return TYPE_RULES[type].perEmotion }

export function rebalance(cells: SheetCell[], idx: number, delta: number, total: number): SheetCell[] {
  const next = cells.map((c) => ({ ...c }))
  const target = next[idx]
  const nv = target.allocated + delta
  if (nv < 1 || nv > 6) return cells
  // 전체 수량 유지: 다른 칸에서 하나 빼거나 더한다
  const order = shuffle(rng(idx + delta + 5), next.map((_, i) => i).filter((i) => i !== idx))
  const donor = delta > 0 ? order.sort((a, b) => next[b].allocated - next[a].allocated).find((i) => next[i].allocated > 1) : order.sort((a, b) => next[a].allocated - next[b].allocated)[0]
  if (donor === undefined) return cells
  target.allocated = nv
  next[donor].allocated -= delta
  if (next.reduce((s, c) => s + c.allocated, 0) !== total) return cells
  return next
}
