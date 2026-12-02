import type { EmotionKey, EmoticonType } from './types'

/** 2026-12-02 카카오 이모티콘 스튜디오 공개 가이드 기준. [공식]/[가정] 구분은 PRD 2장. */
export const RULESET = {
  id: 'kakao-2026-12-02',
  verifiedAt: '2026-12-02',
  officialUrls: [
    'https://emoticonstudio.kakao.com/guide/image/still',
    'https://emoticonstudio.kakao.com/guide/image/animated',
    'https://emoticonstudio.kakao.com/guide/image/big',
  ],
  captionMaxLength: 7,
  captionCountMode: 'all' as 'all' | 'lettersOnly', // [미결 Q2] 기본: 공백·기호 포함(엄격)
  emotionSet: ['기쁨', '슬픔', '화남', '즐거움', '두려움', '놀람', '사랑', '졸림'] as EmotionKey[],
}

export interface TypeRule {
  key: EmoticonType
  label: string
  count: number
  format: string
  canvas: string
  maxBytes: number // [가정] 1KB=1000B 보수 환산
  minMotion: number
  animator: boolean
  perEmotion: number
  available: boolean
}

export const TYPE_RULES: Record<EmoticonType, TypeRule> = {
  still: { key: 'still', label: '멈춰있는 이모티콘', count: 32, format: 'PNG', canvas: '360×360 px', maxBytes: 150_000, minMotion: 0, animator: false, perEmotion: 4, available: true },
  animated: { key: 'animated', label: '움직이는 이모티콘', count: 24, format: 'WebP (+PNG)', canvas: '360×360 px', maxBytes: 650_000, minMotion: 3, animator: true, perEmotion: 3, available: false },
  big: { key: 'big', label: '큰 이모티콘', count: 16, format: 'WebP (+PNG)', canvas: '540×540 / 300×540 / 540×300 px', maxBytes: 1_000_000, minMotion: 3, animator: true, perEmotion: 2, available: false },
}

export const STILL_CANVAS = 360
export const DPI_PPM = 2835 // 72 dpi

export const GUARD = { maxFileBytes: 25 * 1024 * 1024, maxPixels: 32_000_000, maxAiPages: 20 }

export const COMPOSITION_RULES = { maxFrontRatio: 0.5, minPoseRatio: 0.6, minCompositionTypes: 4, iouWarn: 0.9, minCoverage: 0.4 }
