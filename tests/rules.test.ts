import { describe, expect, it } from 'vitest'
import { captionLength, captionOk } from '../src/lib/caption'
import { crc32, readPngInfo, setPngDpi } from '../src/lib/png'
import { applyTone, captionWords, columnsFor, compositionReport, expandStoryboard, buildSheet, rebalance } from '../src/lib/scenario'
import { LEXICONS } from '../src/lib/lexicon'
import { generateField, pointCandidates, personaWarnings } from '../src/lib/concept'
import type { Analysis, LifeState } from '../src/types'

describe('대사 글자 수 (grapheme)', () => {
  it('PRD 예시 대사가 통과', () => {
    expect(captionLength('해—삐')).toBe(3)
    expect(captionLength('뿌에에엥')).toBe(4)
    expect(captionLength('그만 해라')).toBe(5)
    expect(captionLength('ㅎㄷㄷㄷㄷ')).toBe(5)
    for (const s of ['해—삐', '뿌에에엥', '그만 해라', 'ㅎㄷㄷㄷㄷ']) expect(captionOk(s)).toBe(true)
  })
  it('7글자 통과, 8글자 차단, 앞뒤 공백 무시', () => {
    expect(captionOk('가나다라마바사')).toBe(true)
    expect(captionOk('가나다라마바사아')).toBe(false)
    expect(captionOk('  가나다라마바사  ')).toBe(true)
  })
  it('조합형 한글(NFD)도 한 글자', () => {
    expect(captionLength('한'.normalize('NFD'))).toBe(1)
  })
  it('이모지는 한 글자', () => { expect(captionLength('👍🏻좋아')).toBe(3) })
})

describe('PNG 72dpi', () => {
  it('pHYs를 넣는다', () => {
    const ihdr = new Uint8Array([0,0,0,13, 73,72,68,82, 0,0,1,104, 0,0,1,104, 8,6,0,0,0, 0,0,0,0])
    const dv = new DataView(ihdr.buffer); dv.setUint32(21, crc32(ihdr.subarray(4, 21)))
    const iend = new Uint8Array([0,0,0,0, 73,69,78,68, 0xae,0x42,0x60,0x82])
    const png = new Uint8Array([137,80,78,71,13,10,26,10, ...ihdr, ...iend])
    const out = setPngDpi(png)
    const info = readPngInfo(out)!
    expect(info.width).toBe(360)
    expect(info.ppmX).toBe(2835)
    expect(info.hasAlpha).toBe(true)
    expect(readPngInfo(setPngDpi(out))!.ppmX).toBe(2835)
    expect(out.length).toBe(png.length + 21)
  })
})

const A: Analysis = {
  palette: ['#ffffff', '#222222'], outlineColor: '#222222', outlineWidth: 4, silhouette: '', headBodyRatio: '', lineTexture: '', coloring: '', detail: '',
  parts: [], species: '토끼', speechTone: '반말', onomatopoeia: true, intensity: 3, views: { 정면: 'a' }, confirmed: true,
  skeleton: { head: { cx: .5, cy: .3, rx: .3, ry: .3 }, joints: { lShoulder: { x: 0, y: 0 }, rShoulder: { x: 0, y: 0 }, lHand: { x: 0, y: 0 }, rHand: { x: 0, y: 0 }, lFoot: { x: 0, y: 0 }, rFoot: { x: 0, y: 0 } } },
}

describe('기획 엔진', () => {
  const pc = pointCandidates(A)
  it('포인트 후보 3~5개, 흰 몸이면 얼룩 우선', () => {
    expect(pc.length).toBeGreaterThanOrEqual(3); expect(pc.length).toBeLessThanOrEqual(5)
    expect(pc[0].label).toBe('얼룩 토끼'); expect(pc[0].baseLabel).toBe('그냥 토끼')
  })
  it('이름은 포인트 + 종 별명 (반바니)', () => {
    const empty = { name: '', nameOrigin: '', personality: [], personalityNote: '', items: [], quirks: '', lifeStory: '' }
    expect(generateField('name', A, pc[0], empty, 0).name).toBe('반바니')
  })
  it('인생 스토리는 포인트 유래를 담는다', () => {
    const per = { name: '반바니', nameOrigin: '', personality: ['개구쟁이'], personalityNote: '', items: ['핑크색 반쭈'], quirks: '', lifeStory: '' }
    expect(generateField('lifeStory', A, pc[0], per, 0).lifeStory).toMatch(/얼룩|묻어/)
  })
  it('기존 캐릭터 이름 경고', () => {
    expect(personaWarnings({ name: '라이언', nameOrigin: '', personality: [], personalityNote: '', items: [], quirks: '', lifeStory: '' }).length).toBeGreaterThan(0)
  })
  it('대사 후보는 사전에서 나오고 7글자 이하, 상태어 제외', () => {
    for (const e of ['기쁨', '화남', '슬픔', '즐거움'] as const) for (const c of [0, 1, 2]) for (const w of captionWords(e, c)) {
      expect(captionOk(w)).toBe(true)
      expect(LEXICONS[e].columns[c].words).toContain(w)
    }
    expect(captionWords('기쁨', 1)).not.toContain('웃음 터진')
  })
  it('존댓말 변환', () => { expect(applyTone('최고야', '존댓말')).toBe('최고예요'); expect(applyTone('서운해', '존댓말')).toBe('서운해요') })
  it('강도 열 배분', () => { expect(columnsFor(4)).toEqual([0, 1, 2, 3]); expect(columnsFor(3)).toEqual([0, 1, 2]); expect(columnsFor(2)).toEqual([1, 3]) })

  const life: LifeState = { persona: { name: '반바니', nameOrigin: '', personality: ['개구쟁이'], personalityNote: '', items: ['핑크색 반쭈'], quirks: '귀에 얼룩, 방구, 코 파기', lifeStory: '' }, origins: {} as any, seed: {} as any, confirmed: true }
  const ctx = { a: A, life, point: pc[0], captionsOn: true }
  it('감정 시트 8칸 → 32컷, 감정당 4컷이 서로 다른 강도', () => {
    const sheet = buildSheet(ctx, 4)
    expect(sheet.cells.map((c) => c.emotion)).toEqual(['기쁨', '슬픔', '화남', '즐거움', '두려움', '놀람', '사랑', '졸림'])
    expect(sheet.title).toBe('반바니')
    const cuts = expandStoryboard(sheet, ctx)
    expect(cuts.length).toBe(32)
    for (const e of ['기쁨', '슬픔']) expect(new Set(cuts.filter((c) => c.emotion === e).map((c) => c.intensity)).size).toBe(4)
    for (const c of cuts) expect(captionOk(c.caption)).toBe(true)
    const r = compositionReport(cuts)
    expect(r.frontOver).toBe(false)
    expect(r.compTypes.length).toBeGreaterThanOrEqual(4)
  })
  it('대사 OFF면 대사 후보 없이 생성', () => {
    const sheet = buildSheet({ ...ctx, captionsOn: false }, 4)
    expect(sheet.cells.every((c) => c.caption === '')).toBe(true)
  })
  it('정면 17/32면 경고', () => {
    const cuts = expandStoryboard(buildSheet(ctx, 4), ctx).map((c, i) => ({ ...c, view: (i < 17 ? '정면' : '측면') as any }))
    const r = compositionReport(cuts)
    expect(r.front).toBe(17); expect(r.frontOver).toBe(true)
  })
  it('컷 배분 조정 시 합계 유지', () => {
    const s = buildSheet(ctx, 4)
    const n = rebalance(s.cells, 0, 1, 32)
    expect(n.reduce((t, c) => t + c.allocated, 0)).toBe(32); expect(n[0].allocated).toBe(5)
  })
})
