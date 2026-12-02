import type { Analysis, Persona, PersonaField, PointCandidate, PointConcept, StampKind } from '../types'
import { hexToRgb, lighten, pick, rng, shuffle } from './util'

const NICK: Record<string, string> = {
  토끼: '바니', 곰: '곰이', 곰돌이: '곰이', 고양이: '냥이', 강아지: '멍이', 개: '멍이', 햄스터: '햄찌', 오리: '덕이', 펭귄: '펭이',
  개구리: '개굴', 꽃: '꽃잎', 병아리: '삐약', 다람쥐: '다람', 판다: '판다', 여우: '폭스', 돼지: '꿀꿀', 양: '메에', 쥐: '찍찍',
  물개: '물범', 고래: '고래', 공룡: '공룡', 감자: '감자', 고구마: '구마', 떡: '말랑', 구름: '뭉게',
}
const ITEM_BY_SPECIES: Record<string, string[]> = {
  토끼: ['당근 쿠션', '당근', '반쭈'], 곰: ['꿀단지', '연어 인형'], 곰돌이: ['꿀단지', '담요'], 고양이: ['털실 뭉치', '츄르'],
  강아지: ['뼈다귀 인형', '공'], 개: ['뼈다귀 인형', '공'], 햄스터: ['해바라기씨', '쳇바퀴'], 오리: ['튜브', '우비'],
  펭귄: ['얼음 조각', '목도리'], 꽃: ['물뿌리개', '화분'], 병아리: ['달걀 껍데기 모자', '모이'],
}
const GENERIC_ITEMS = ['베개', '머그컵', '우산', '목도리', '간식 봉지', '쿠션', '풍선', '반쭈']

export function speciesNick(species: string): string {
  const s = species.trim() || '친구'
  return NICK[s] ?? (s.length <= 2 ? s + '이' : s)
}

interface PointTemplate { keyword: string; prefix: string; element: string; position: string; kind: StampKind; x: number; y: number; size: number; reason: string; tint: 'warm' | 'pink' | 'green' | 'accent' | 'yellow' }
const TEMPLATES: PointTemplate[] = [
  { keyword: '얼룩', prefix: '반', element: '머리 위 얼룩', position: '머리 오른쪽 위', kind: 'spot', x: 0.66, y: 0.16, size: 0.32, reason: '흰 덩어리 몸에 얼룩 하나로 멀리서도 바로 알아볼 수 있어요.', tint: 'warm' },
  { keyword: '볼터치', prefix: '볼', element: '양 볼 분홍 점', position: '양 볼', kind: 'cheeks', x: 0.5, y: 0.36, size: 0.42, reason: '작은 크기 채팅창에서도 표정이 살아 보여요.', tint: 'pink' },
  { keyword: '새싹', prefix: '싹', element: '머리 위 새싹', position: '정수리', kind: 'sprout', x: 0.5, y: 0.03, size: 0.22, reason: '실루엣 위로 튀어나와 감정마다 새싹 모양으로 연출할 수 있어요.', tint: 'green' },
  { keyword: '리본', prefix: '리본', element: '머리 리본', position: '머리 왼쪽 위', kind: 'ribbon', x: 0.3, y: 0.1, size: 0.24, reason: '소품 하나로 성격(꾸안꾸, 공주풍)을 드러내기 좋아요.', tint: 'accent' },
  { keyword: '별', prefix: '별', element: '이마 별 무늬', position: '이마', kind: 'star', x: 0.5, y: 0.2, size: 0.16, reason: '반짝이 효과와 이어져 기쁨·놀람 컷 연출이 쉬워요.', tint: 'yellow' },
  { keyword: '하트', prefix: '하트', element: '배 하트 무늬', position: '배 가운데', kind: 'heart', x: 0.5, y: 0.66, size: 0.18, reason: '사랑 컷에서 무늬가 커지는 연출로 이어져요.', tint: 'pink' },
]

function tintColor(t: PointTemplate['tint'], palette: string[]): string {
  const main = palette[0] ?? '#ffffff'
  const [r, g, b] = hexToRgb(main)
  const light = (r + g + b) / 3 > 200
  switch (t) {
    case 'warm': return light ? '#e8d8c8' : lighten(main, 0.45)
    case 'pink': return '#ffb3c1'
    case 'green': return '#7cc47f'
    case 'yellow': return '#ffd84d'
    case 'accent': return palette.find((c) => { const [a, bb, cc] = hexToRgb(c); return Math.max(a, bb, cc) - Math.min(a, bb, cc) > 60 }) ?? '#ff8fab'
  }
}

export function pointCandidates(a: Analysis, seed = 0): PointCandidate[] {
  const species = a.species.trim() || '캐릭터'
  const r = rng(seed + 11)
  const [mr, mg, mb] = hexToRgb(a.palette[0] ?? '#ffffff')
  const lightBody = (mr + mg + mb) / 3 > 200
  // 흰 덩어리형 몸이면 얼룩·볼터치를 우선 (입점 캐릭터 패턴: 포인트 1개)
  const ordered = lightBody ? TEMPLATES : [TEMPLATES[2], TEMPLATES[4], TEMPLATES[3], TEMPLATES[0], TEMPLATES[1], TEMPLATES[5]]
  const list = seed === 0 ? ordered.slice(0, 4) : [ordered[0], ...shuffle(r, ordered.slice(1)).slice(0, 3)]
  return list.map((t, i) => {
    const color = tintColor(t.tint, a.palette)
    return {
      id: `pc_${i}_${t.keyword}`,
      label: `${t.keyword} ${species}`,
      baseLabel: `그냥 ${species}`,
      keyword: t.keyword,
      element: t.element,
      position: t.position,
      color,
      reason: t.reason,
      stamp: { kind: t.kind, x: t.x, y: t.y, size: t.size, color, rot: 0 },
    }
  })
}

export function emptyPoint(a: Analysis): PointConcept {
  const c = pointCandidates(a)
  return { candidates: c, selectedId: null, autoSelected: false, stamps: [], brushDataUrl: null, importedLayerId: null, confirmed: false }
}

export function selectedPoint(p: PointConcept | null): PointCandidate | null {
  if (!p || !p.selectedId || p.selectedId === 'none') return null
  return p.candidates.find((c) => c.id === p.selectedId) ?? null
}

// ---------- 생명 불어넣기 ----------

const PERSONALITY = {
  lively: ['개구쟁이', '발랄', '장난꾸러기', '텐션왕', '오두방정', '똥꼬발랄', '수다쟁이', '먹보'],
  calm: ['느긋', '다정', '수줍음', '순둥', '잠꾸러기', '꼼꼼', '소심', '차분'],
}
const GAGS = ['방구', '코 파기', '놀리기 재밌어', '엉덩이 흔들기', '딸꾹질', '혼잣말', '낮잠', '간식 몰래 먹기', '데굴데굴 구르기']

interface Ctx { a: Analysis; point: PointCandidate | null; persona: Persona }

function genName(c: Ctx, seed: number) {
  const nick = speciesNick(c.a.species)
  const r = rng(seed + 3)
  if (c.point) {
    const t = TEMPLATES.find((x) => x.keyword === c.point!.keyword)
    const prefix = seed % 2 === 0 ? t?.prefix ?? c.point.keyword.slice(0, 1) : c.point.keyword
    const name = (prefix + nick).slice(0, 10)
    return { name, nameOrigin: `(${c.point.keyword}이) ${prefix} + ${nick}(${c.a.species || '캐릭터'})`.slice(0, 40) }
  }
  const pre = pick(r, ['말랑', '꼬마', '몽글', '뽀짝', '통통'])
  return { name: (pre + nick).slice(0, 10), nameOrigin: `${pre} + ${nick}(${c.a.species || '캐릭터'})`.slice(0, 40) }
}

function genPersonality(c: Ctx, seed: number) {
  const r = rng(seed + 7)
  const pool = c.a.intensity >= 3 ? PERSONALITY.lively : PERSONALITY.calm
  const n = 2 + (seed % 2)
  return shuffle(r, pool).slice(0, n)
}

function genItems(c: Ctx, seed: number) {
  const r = rng(seed + 13)
  const base = ITEM_BY_SPECIES[c.a.species.trim()] ?? GENERIC_ITEMS
  const item = pick(r, base)
  const color = c.point ? colorName(c.point.color) : pick(r, ['핑크색', '노란색', '하늘색'])
  return [`${color} ${item}`.slice(0, 15)]
}

function colorName(hex: string): string {
  const [r, g, b] = hexToRgb(hex)
  if (r > 200 && g < 200 && b > 150) return '핑크색'
  if (r > 200 && g > 190 && b < 120) return '노란색'
  if (g > r && g > b) return '초록색'
  if (b > r && b > g) return '하늘색'
  if (r > 200 && g > 190 && b > 170) return '베이지색'
  return '핑크색'
}

function genQuirks(c: Ctx, seed: number) {
  const r = rng(seed + 17)
  const look = c.point ? `${c.point.position.replace(/ (위|가운데)$/, '')}에 ${c.point.keyword}` : '동그란 실루엣'
  const like = `${c.persona.items[0] || genItems(c, seed)[0]} 좋아`
  const gags = shuffle(r, GAGS).slice(0, 2 + (seed % 2))
  return [look, like, ...gags].join(', ').slice(0, 100)
}

function genStory(c: Ctx, seed: number) {
  const item = c.persona.items[0] || genItems(c, seed)[0]
  const pos = c.point?.position.replace(/ (위|가운데)$/, '') ?? '몸'
  const kw = c.point?.keyword
  const r = rng(seed + 23)
  if (!kw) {
    return pick(r, [
      `어느 날 ${item}를 꼭 안고 낮잠을 자다 깼다.\n일어나 보니 세상이 너무 재밌어 보였다.\n그날부터 하루에 한 번은 꼭 친구를 웃기기로 결심!`,
      `${item}를 찾아 동네를 헤매던 아기 ${c.a.species || '캐릭터'}.\n찾고 보니 처음부터 등에 메고 있었다.\n그 뒤로 뭐든 일단 웃고 보기로 했다.`,
    ])
  }
  const stories: Record<string, string[]> = {
    얼룩: [
      `${item}를 사서 돌아오던 길에 돌에 발이 걸려 넘어졌다.\n쏟아진 ${item}가 ${pos}에 다 묻어버림.\n다음 날 털에 물이 들어 지워지지 않음.\n왠지 귀여워서 평생 얼룩을 달고 살기로 결심!`,
      `물감 놀이를 하다 친구가 장난으로 ${pos}을 콕 찍었다.\n씻어도 씻어도 안 지워지는 얼룩.\n거울을 보니 생각보다 멋있어서 그냥 두기로 했다!`,
    ],
    볼터치: [`처음 친구를 사귄 날, 너무 부끄러워 볼이 빨개졌다.\n그런데 다음 날에도, 그다음 날에도 안 돌아왔다.\n이제 볼이 빨간 건 기분 좋다는 뜻!`],
    새싹: [`${item} 옆에서 낮잠을 자다 머리에 씨앗이 떨어졌다.\n자고 일어나니 새싹이 쏙!\n기분 따라 새싹이 춤춰서 숨길 수가 없다.`],
    리본: [`생일 선물 상자에서 ${item}보다 리본이 더 마음에 들었다.\n머리에 묶어 보니 딱 맞음.\n그날 이후 리본 없이는 외출 금지!`],
    별: [`밤하늘 별똥별을 잡으려다 이마에 콩 부딪혔다.\n아침에 보니 이마에 별 모양이 반짝.\n소원은 아직 비밀이다.`],
    하트: [`${item}를 너무 꼭 껴안고 잤더니\n배에 하트 자국이 생겼다.\n좋아하는 걸 보면 하트가 더 진해진다.`],
  }
  return pick(r, stories[kw] ?? stories['얼룩']).slice(0, 300)
}

export function generateField(field: PersonaField, a: Analysis, point: PointCandidate | null, persona: Persona, seed: number): Partial<Persona> {
  const c: Ctx = { a, point, persona }
  switch (field) {
    case 'name': return genName(c, seed)
    case 'personality': return { personality: genPersonality(c, seed), personalityNote: '' }
    case 'items': return { items: genItems(c, seed) }
    case 'quirks': return { quirks: genQuirks(c, seed) }
    case 'lifeStory': return { lifeStory: genStory(c, seed) }
  }
}

export function isFieldEmpty(p: Persona, f: PersonaField): boolean {
  switch (f) {
    case 'name': return !p.name.trim()
    case 'personality': return p.personality.filter((x) => x.trim()).length === 0
    case 'items': return p.items.filter((x) => x.trim()).length === 0
    case 'quirks': return !p.quirks.trim()
    case 'lifeStory': return !p.lifeStory.trim()
  }
}

export const FIELD_ORDER: PersonaField[] = ['name', 'personality', 'items', 'quirks', 'lifeStory']

// 운영 원칙에 걸릴 수 있는 설정 (PRD 3.1, FR-02-3)
const RISKY = ['죽여', '살인', '폭행', '총', '칼부림', '혐오', '장애인', '흑인', '병신', '틀딱', '대통령', '연예인',
  '피카츄', '라이언', '춘식', '어피치', '무지', '뽀로로', '헬로키티', '키티', '미키', '도라에몽', '짱구', '스누피', '산리오', '쿠로미', '마이멜로디', '카카오프렌즈', '라인프렌즈', '브라운']

export function personaWarnings(p: Persona): string[] {
  const w: string[] = []
  const all = [p.name, p.nameOrigin, p.personality.join(' '), p.personalityNote, p.items.join(' '), p.quirks, p.lifeStory].join(' ')
  for (const word of RISKY) if (all.includes(word)) w.push(`"${word}" — 폭력·차별·실존 인물·기존 캐릭터를 연상시킬 수 있어 운영 원칙 심사에서 문제가 될 수 있어요.`)
  const items = p.items.filter((x) => x.trim())
  for (const it of items) {
    const core = it.split(' ').pop() ?? it
    if (core && !p.quirks.includes(core) && !p.lifeStory.includes(core)) w.push(`아이템 "${it}"이(가) 특이사항이나 인생 스토리에 나오지 않아요. 연결하면 캐릭터가 더 단단해져요.`)
  }
  const calm = ['느긋', '차분', '소심', '수줍음', '순둥']
  const loud = ['방구', '놀리기', '텐션', '오두방정']
  if (p.personality.some((k) => calm.includes(k)) && loud.filter((g) => p.quirks.includes(g)).length >= 2) w.push('차분한 성격과 시끄러운 개그 특이사항이 섞여 있어요. 의도한 반전인지 확인해 주세요.')
  return w
}
