import type { EmotionKey } from '../types'

export type ColumnKind = 'caption' | 'action'
export interface LexColumn { label: string; kind: ColumnKind; words: string[] }
export interface Lexicon { emotion: EmotionKey; source: 'user_provided' | 'draft'; columns: LexColumn[] }

/** rosie 제공 희노애락 유사 단어 리스트 (PRD FR-03-2). 왼쪽→오른쪽으로 감정이 세진다. */
export const LEXICON_VERSION = 'lex-2026-12-02'

export const LEXICONS: Record<EmotionKey, Lexicon> = {
  기쁨: { emotion: '기쁨', source: 'user_provided', columns: [
    { label: '약하게', kind: 'caption', words: ['미소', '좋아', '만족', '흐뭇', '부듯', '살짝 웃김', '마음 편함', '히히', '히죽', '씨익'] },
    { label: '중간', kind: 'caption', words: ['함박웃음', '너무 좋아', '대만족', '최고야', '행복해', '너무 웃김', '기분 업', '웃음 터진', '활짝', '헤벌쭉'] },
    { label: '따뜻한 기쁨', kind: 'caption', words: ['행복한', '평온한', '따뜻한', '포근한', '안정감', '위로', '고마운', '사랑스러운', '힐링', '만족'] },
    { label: '폭발하는 기쁨', kind: 'caption', words: ['아주 신난', '우와아', '개신남', '꺄아아', '야호', '텐션 폭발', '흥 폭발', '들뜸', '날아갈듯한', '소리질러'] },
  ] },
  화남: { emotion: '화남', source: 'user_provided', columns: [
    { label: '약하게', kind: 'caption', words: ['짜증', '귀찮아', '피곤해', '성가셔', '못마땅', '시큰둥', '불편', '눈치없냐', '하..', '하 진짜..'] },
    { label: '중간', kind: 'caption', words: ['삐진', '서운해', '토라짐', '시무룩', '삐딱', '혼자 삭히는 중', '말 안해!', '뚱함', '냉랭', '거리두기'] },
    { label: '세게', kind: 'caption', words: ['폭발 직전', '열받아', '으이이이', '분노', '화끈', '참을 수 없어', '극대노', '성질나', '욱함', '터짐'] },
    { label: '표정+행동', kind: 'action', words: ['주먹을 부르는', '발로 찰 정도의 화난', '씩씩 거리는', '쾅 쾅 대는', '돌아서는', '폭주하는', '난동부리는', '으아아아', '다 비켜 느낌'] },
  ] },
  슬픔: { emotion: '슬픔', source: 'user_provided', columns: [
    { label: '약하게', kind: 'caption', words: ['훌쩍', '울컥', '시무룩', '기운 없는', '풀이 죽은', '서글픈', '살짝 슬프네..', '마음 무거운', '기분 다운', '울 것 같은'] },
    { label: '중간', kind: 'caption', words: ['주르륵', '눈물 한줄', '찡한', '서러운', '눈물샘 자극', '찔끔', '마음 아픈', '짠하다', '감정 터진', '먹먹한'] },
    { label: '세게', kind: 'caption', words: ['펑펑', '오열', '대성통곡', '엉엉', '폭풍 눈물', '눈물 바다', '눈물 샤워', '심각한', '감정 폭발', '무너진'] },
    { label: '표정+행동', kind: 'action', words: ['슬픈데 쿨한 척하기', '슬픈데 텐션 높이기', '슬픈데 춤 춰', '난 슬플 때 힙합을 춰', '슬픈데 웃김', '슬픈데 체념 중', '눈물 줄넘기', '눈물 콧물', '눈물 범벅'] },
  ] },
  즐거움: { emotion: '즐거움', source: 'user_provided', columns: [
    { label: '약하게', kind: 'caption', words: ['히히', '흐흐', '괜히 좋아', '웃김', '소소한 재미', '기분 업!', '룰루', '살짝 신난', '웃음 찬기', '재밌다!'] },
    { label: '중간', kind: 'caption', words: ['즐거움', '신나!', '들뜸', '흥 넘침', '텐션 업', '룰루랄라', '기분 최고', '재미 폭발', '설렘', '왁자지껄'] },
    { label: '세게', kind: 'caption', words: ['꺄아아', '소리 질러', '텐션 폭주', '흥 폭발', '미친듯이', '광기의 즐거움', '들썩들썩', '흥분', '파티', '댄스'] },
    { label: '표정+행동', kind: 'action', words: ['춤', '둠칫', '흔들흔들', '방방뛰기', '리듬타기', '점프', '스텝', '퍼포먼스', '흔들기'] },
  ] },
  // 아래 4개는 리스트가 아직 없어 앱이 만든 초안 어휘 (PRD Q8)
  두려움: { emotion: '두려움', source: 'draft', columns: [
    { label: '약하게', kind: 'caption', words: ['긴장', '움찔', '조마조마', '쭈뼛', '떨려…', '어떡해', '흠칫', '머뭇', '쫄림', '살금살금'] },
    { label: '중간', kind: 'caption', words: ['무서워', '덜덜', '오들오들', 'ㅎㄷㄷ', '소름', '식은땀', '겁나', '후덜덜', '심장 쿵', '무서운 걸'] },
    { label: '세게', kind: 'caption', words: ['공포', '으아악', '살려줘', '도망가', '기절 직전', '패닉', '비명', '멘붕', '얼어붙은', 'ㅎㄷㄷㄷㄷ'] },
    { label: '표정+행동', kind: 'action', words: ['이불 속에 숨는', '벽 뒤에 숨는', '덜덜 떠는', '뒷걸음질 치는', '눈 가리는', '도망가는', '몸을 웅크리는', '바들바들 떠는', '기절하는'] },
  ] },
  놀람: { emotion: '놀람', source: 'draft', columns: [
    { label: '약하게', kind: 'caption', words: ['오?', '응?', '어라', '엥', '어머', '헉', '깜짝', '설마', '진짜?', '흠칫'] },
    { label: '중간', kind: 'caption', words: ['헐', '뭐라고?', '대박', '세상에', '말도 안돼', '헉!', '에엥?', '깜놀', '허걱', '엥?!'] },
    { label: '세게', kind: 'caption', words: ['충격', '경악', '띠용', '입 떡', '동공 지진', '심장 멎음', '어안벙벙', '멘붕', '헐 대박', '실화냐'] },
    { label: '표정+행동', kind: 'action', words: ['펄쩍 뛰는', '뒤로 넘어지는', '입이 떡 벌어지는', '얼음 되는', '털이 곤두서는', '소리 지르는', '손으로 입 가리는', '두 번 쳐다보는', '굳어버리는'] },
  ] },
  사랑: { emotion: '사랑', source: 'draft', columns: [
    { label: '약하게', kind: 'caption', words: ['좋아', '헤헤', '고마워', '설렘', '두근', '쑥스', '다정', '뽀뽀', '찡긋', '히힛'] },
    { label: '중간', kind: 'caption', words: ['사랑해', '좋아해', '두근두근', '하트', '내꺼야', '보고싶어', '고마워요', '반했어', '애정', '최고야'] },
    { label: '세게', kind: 'caption', words: ['사랑 폭발', '심쿵', '녹는다', '완전 좋아', '영원히', '사랑둥이', '마음 줄게', '최애', '하트 뿅', '설레'] },
    { label: '표정+행동', kind: 'action', words: ['하트 날리는', '안아주는', '볼 비비는', '손하트 하는', '꼬옥 안는', '뽀뽀하는', '하트 들고 있는', '윙크하는', '몸 꼬는'] },
  ] },
  졸림: { emotion: '졸림', source: 'draft', columns: [
    { label: '약하게', kind: 'caption', words: ['하암', '졸려', '꾸벅', '나른', '피곤', '멍', '잘 자', '굿밤', '쉬자', '눈 감김'] },
    { label: '중간', kind: 'caption', words: ['쿨쿨', '졸려요', '잠와', '드르렁', 'zzz', '5분만', '꿈나라', '잘게', '눕자', '기절각'] },
    { label: '세게', kind: 'caption', words: ['떡실신', '숙면', '방전', '겨울잠', '늦잠', '잠만보', '나 잘게', '완전 방전', '꿀잠', '안 일어나'] },
    { label: '표정+행동', kind: 'action', words: ['베개 안고 자는', '꾸벅꾸벅 조는', '침 흘리는', '이불 덮는', '바닥에 녹는', '엎어져 자는', '하품하는', '눈 비비는', '기대서 자는', '뒹굴뒹굴'] },
  ] },
}

const STATE_END = /(한|진|른|은|운|난|픈|된|는|인|던|된)$/

/** "웃음 터진", "기운 없는"처럼 상태를 나타내는 단어는 대사가 아니라 표정·연출 지시로 쓴다. */
export function isStateWord(w: string): boolean {
  return STATE_END.test(w.replace(/[.!?~…]+$/, ''))
}
