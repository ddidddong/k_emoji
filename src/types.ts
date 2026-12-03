export type EmotionKey = '기쁨' | '슬픔' | '화남' | '즐거움' | '두려움' | '놀람' | '사랑' | '졸림'
export type ViewKey = '정면' | '위에서 본 정면' | '3/4' | '측면' | '뒷모습'
export type CompositionKey = '전신' | '클로즈업' | '빼꼼' | '뒷모습' | '복제' | '소품 중심' | '배경 패널'
export type FieldOrigin = 'user' | 'auto' | 'edited'
export type CaptionOrigin = 'suggested' | 'edited' | 'manual'
export type Provenance = 'own' | 'genai' | 'unknown'
export type EmoticonType = 'still' | 'animated' | 'big'
export type StepKey = 'upload' | 'analysis' | 'point' | 'life' | 'type' | 'sheet' | 'storyboard' | 'editor' | 'review'

export interface Asset {
  id: string
  label: string
  sourceFormat: string
  dataUrl: string
  width: number
  height: number
  provenance: Provenance
  derivedFrom?: string
}

export interface Analysis {
  palette: string[]
  outlineColor: string
  outlineWidth: number
  silhouette: string
  headBodyRatio: string
  lineTexture: string
  coloring: string
  detail: string
  parts: { name: string; editable: boolean }[]
  species: string
  speechTone: '반말' | '존댓말'
  onomatopoeia: boolean
  intensity: number // 1 calm ~ 4 exaggerated
  views: Partial<Record<ViewKey, string>> // assetId
  skeleton: Skeleton
  confirmed: boolean
}

export interface Pt { x: number; y: number }
export interface Skeleton {
  head: { cx: number; cy: number; rx: number; ry: number }
  joints: Record<'lShoulder' | 'rShoulder' | 'lHand' | 'rHand' | 'lFoot' | 'rFoot', Pt>
}

export type StampKind = 'spot' | 'dot' | 'cheeks' | 'heart' | 'star' | 'sprout' | 'ribbon'
export interface Stamp { id: string; kind: StampKind; x: number; y: number; size: number; color: string; rot: number }

export interface PointCandidate {
  id: string
  label: string
  baseLabel: string
  keyword: string
  element: string
  position: string
  color: string
  reason: string
  stamp: Omit<Stamp, 'id'>
}

export interface PointConcept {
  candidates: PointCandidate[]
  selectedId: string | null // 'none' for 포인트 없음
  autoSelected: boolean
  stamps: Stamp[]
  brushDataUrl: string | null
  importedLayerId: string | null
  confirmed: boolean
}

export interface Persona {
  name: string
  nameOrigin: string
  personality: string[]
  personalityNote: string
  items: string[]
  quirks: string
  lifeStory: string
}
export type PersonaField = 'name' | 'personality' | 'items' | 'quirks' | 'lifeStory'

export interface LifeState {
  persona: Persona
  origins: Record<PersonaField, FieldOrigin | null>
  seed: Record<PersonaField, number>
  confirmed: boolean
}

export type EffectKey =
  | 'hearts' | 'sparkles' | 'tears' | 'tearPuddle' | 'sweat' | 'notes' | 'shake' | 'focus' | 'anger'
  | 'question' | 'exclaim' | 'zzz' | 'blush' | 'shade' | 'steam' | 'heartFrame' | 'surprise' | 'gloom'

export interface Variant {
  id: string
  intensity: number // 1..4 lexicon column
  word: string
  expression: string
  motionBeats: [string, string, string]
  effects: EffectKey[]
  caption: string
  chatIntent: string
  pose: string
  composition: CompositionKey
  pattern: string
  look?: Look
}

export interface Look { face?: string; blush?: boolean; arms?: string; prop?: string; bg?: string }

export interface SheetCell {
  emotion: EmotionKey
  allocated: number
  variants: Variant[]
  selected: number
  caption: string
  captionOrigin: CaptionOrigin
  captionEnabled: boolean | null
  seed: number
}

export interface EmotionSheet {
  title: string
  personality: string
  cells: SheetCell[]
  checklist: Record<string, boolean>
  confirmed: boolean
}

export interface CaptionStyle { pos: 'top' | 'bottom' | 'left' | 'right'; size: number; weight: 400 | 700 | 900; color: string; vertical: boolean }

export interface Scene {
  x: number; y: number; scale: number; rot: number; flip: boolean; squash: number
  effects: EffectKey[]
  caption: CaptionStyle
  replaceAssetId: string | null
  overlayAssetId: string | null
  overlay: { x: number; y: number; scale: number; rot: number }
  panelColor: string | null
  face?: string
  blush?: boolean
  arms?: string
  prop?: string
  bg?: string
}

export interface Cut {
  id: string
  emotion: EmotionKey
  intensity: number
  chatIntent: string
  expression: string
  pose: string
  view: ViewKey
  composition: CompositionKey
  effects: EffectKey[]
  motionBeats: [string, string, string]
  caption: string
  captionOrigin: CaptionOrigin
  captionEnabled: boolean | null
  fontId: string
  scene: Scene
  edited: boolean
  approved: boolean
  approvedHash: string | null
  sig?: string
}

export interface Project {
  version: 1
  id: string
  name: string
  step: StepKey
  captionsEnabled: boolean
  type: EmoticonType | null
  ruleSetId: string
  assets: Asset[]
  baseAssetId: string | null
  analysis: Analysis | null
  point: PointConcept | null
  life: LifeState | null
  sheet: EmotionSheet | null
  cuts: Cut[]
  storyboardConfirmed: boolean
  provenanceChecked: boolean
  createdAt: number
  updatedAt: number
}
