import { useEffect, useState } from 'react'
import { useProject } from '../store'
import type { LifeState, Persona, PersonaField } from '../types'
import { FIELD_ORDER, generateField, isFieldEmpty, personaWarnings, selectedPoint } from '../lib/concept'
import { composeCharacter, ensureProjectImages, imageFor } from '../lib/render'
import { canvasOf } from '../lib/image'
import { downloadBlob } from '../lib/util'
import { OriginBadge, Pill, StepFooter } from '../ui/common'
import { rr } from './PointStep'

const EMPTY: Persona = { name: '', nameOrigin: '', personality: [], personalityNote: '', items: [], quirks: '', lifeStory: '' }
const LABEL: Record<PersonaField, string> = { name: '이름', personality: '성격', items: '아이템', quirks: '특이사항', lifeStory: '인생 스토리' }

export function emptyLife(): LifeState {
  return { persona: EMPTY, origins: { name: null, personality: null, items: null, quirks: null, lifeStory: null }, seed: { name: 0, personality: 0, items: 0, quirks: 0, lifeStory: 0 }, confirmed: false }
}

export function fillEmpty(life: LifeState, ctx: { a: any; point: any }, force?: PersonaField): LifeState {
  let persona = { ...life.persona }
  const origins = { ...life.origins }
  const seed = { ...life.seed }
  for (const f of FIELD_ORDER) {
    if (force ? f !== force : !isFieldEmpty(persona, f)) continue
    if (force) seed[f] = seed[f] + 1
    persona = { ...persona, ...generateField(f, ctx.a, ctx.point, persona, seed[f]) }
    origins[f] = 'auto'
  }
  return { ...life, persona, origins, seed, confirmed: false }
}

export function LifeStep() {
  const { p, update } = useProject()
  const life = p.life ?? emptyLife()
  const per = life.persona
  const point = selectedPoint(p.point)
  const [img, setImg] = useState<string | null>(null)
  useEffect(() => { ensureProjectImages(p).then(() => setImg(composeCharacter(p)?.toDataURL() ?? null)) }, [p.point, p.assets])

  const setLife = (l: LifeState) => update((x) => ({ ...x, life: l }))
  const edit = (f: PersonaField, patch: Partial<Persona>) => {
    const prev = life.origins[f]
    setLife({ ...life, persona: { ...per, ...patch }, origins: { ...life.origins, [f]: prev === 'auto' || prev === 'edited' ? 'edited' : 'user' }, confirmed: false })
  }
  const ctx = { a: p.analysis!, point }
  const fill = () => setLife(fillEmpty(life, ctx))
  const again = (f: PersonaField) => setLife(fillEmpty(life, ctx, f))
  const warnings = personaWarnings(per)
  const anyEmpty = FIELD_ORDER.some((f) => isFieldEmpty(per, f))

  const confirm = () => {
    const l = anyEmpty ? fillEmpty(life, ctx) : life
    update((x) => ({ ...x, life: { ...l, confirmed: true }, step: 'type', sheet: x.sheet ? { ...x.sheet, confirmed: false } : null }))
  }

  const head = (f: PersonaField) => (
    <div className="field-head"><span>{LABEL[f]}</span><OriginBadge o={life.origins[f]} /><button className="ghost small" onClick={() => again(f)}>다시 제안</button></div>
  )

  const downloadCard = async () => {
    const W = 1600, H = 1000
    const c = canvasOf(W, H)
    const g = c.getContext('2d')!
    g.fillStyle = '#f9dfe5'; g.fillRect(0, 0, W, H)
    g.fillStyle = '#ff8fab'; rr(g, W / 2 - 280, 40, 560, 70, 35); g.fill()
    g.fillStyle = '#fff'; g.font = '800 34px Pretendard'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('캐릭터에 생명을 만들어주자!', W / 2, 76)
    g.fillStyle = '#fff'; rr(g, 60, 140, 560, 800, 30); g.fill(); rr(g, 660, 140, 880, 800, 30); g.fill()
    g.fillStyle = '#222'; g.font = '800 34px Pretendard'; g.fillText('캐릭터', 340, 190)
    if (img) { const im = await imageFor(img); const k = Math.min(460 / im.naturalWidth, 620 / im.naturalHeight); g.drawImage(im, 340 - (im.naturalWidth * k) / 2, 250, im.naturalWidth * k, im.naturalHeight * k) }
    g.textAlign = 'left'; g.textBaseline = 'top'
    let y = 180
    const rows: [string, string][] = [['이름', `${per.name}${per.nameOrigin ? ` = ${per.nameOrigin}` : ''}`], ['성격', per.personality.join(', ')], ['아이템', per.items.join(', ')], ['특이사항', per.quirks], ['인생 스토리', per.lifeStory]]
    for (const [k, v] of rows) {
      g.font = '800 28px Pretendard'; g.fillStyle = '#ff6f91'; g.fillText(k, 700, y); y += 40
      g.font = '500 26px Pretendard'; g.fillStyle = '#222'
      for (const line of wrap(g, v, 800)) { g.fillText(line, 700, y); y += 34 }
      y += 18
    }
    c.toBlob((b) => b && downloadBlob(b, `${p.name}-생명불어넣기.png`))
  }

  return (
    <div className="step pink">
      <Pill>캐릭터에 생명을 만들어주자!</Pill>
      <div className="life-cards">
        <div className="white-card"><h3>캐릭터</h3>{img && <img src={img} alt="캐릭터" className="life-img" />}</div>
        <div className="white-card form">
          <p className="hint">채운 칸은 그대로 두고, 빈 칸만 캐릭터에 맞게 채워요.</p>
          <div className="field">{head('name')}
            <div className="grid2">
              <input placeholder="이름 (1~10자)" maxLength={10} value={per.name} onChange={(e) => edit('name', { name: e.target.value })} />
              <input placeholder="이름 유래 (1~40자)" maxLength={40} value={per.nameOrigin} onChange={(e) => edit('name', { nameOrigin: e.target.value })} />
            </div>
          </div>
          <div className="field">{head('personality')}
            <input placeholder="성격 키워드 1~4개, 쉼표로 구분 (예: 개구쟁이)" value={per.personality.join(', ')} onChange={(e) => edit('personality', { personality: e.target.value.split(',').map((s) => s.trim().slice(0, 6)).slice(0, 4) })} />
          </div>
          <div className="field">{head('items')}
            <input placeholder="자주 들고 나오는 소품 1~3개, 쉼표로 구분" value={per.items.join(', ')} onChange={(e) => edit('items', { items: e.target.value.split(',').map((s) => s.trimStart().slice(0, 15)).slice(0, 3) })} />
          </div>
          <div className="field">{head('quirks')}
            <input placeholder="외형 특징, 좋아하는 것, 버릇·개그 (1~100자)" maxLength={100} value={per.quirks} onChange={(e) => edit('quirks', { quirks: e.target.value })} />
          </div>
          <div className="field">{head('lifeStory')}
            <textarea rows={5} maxLength={300} placeholder="포인트 컨셉이 생긴 사연 (1~300자)" value={per.lifeStory} onChange={(e) => edit('lifeStory', { lifeStory: e.target.value })} />
          </div>
          {warnings.length > 0 && <ul className="warn-list">{warnings.map((w, i) => <li key={i}>⚠ {w}</li>)}</ul>}
        </div>
      </div>
      <StepFooter>
        <button className="ghost" onClick={downloadCard}>카드 PNG 저장</button>
        <button className="ghost" disabled={!anyEmpty} onClick={fill}>빈 칸 자동 채우기</button>
        <button className="primary" onClick={confirm}>{anyEmpty ? '빈 칸 채우고 확정' : '다섯 항목 확정'}</button>
      </StepFooter>
    </div>
  )
}

function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const ch of Array.from(para)) {
      if (g.measureText(line + ch).width > max) { out.push(line); line = ch } else line += ch
    }
    out.push(line)
  }
  return out
}
