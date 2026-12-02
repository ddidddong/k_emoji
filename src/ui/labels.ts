import type { EffectKey } from '../types'
export const EFFECT_LABEL: Record<EffectKey, string> = {
  hearts: '하트', sparkles: '반짝이', tears: '눈물 줄기', tearPuddle: '눈물 웅덩이', sweat: '땀', notes: '음표', shake: '떨림선', focus: '집중선',
  anger: '분노 마크', question: '물음표', exclaim: '느낌표', zzz: 'Zzz', blush: '볼 붉어짐', shade: '어두운 음영', steam: '김', heartFrame: '하트 테두리',
  surprise: '놀람선', gloom: '어두운 세로줄',
}
export const ALL_EFFECTS = Object.keys(EFFECT_LABEL) as EffectKey[]
