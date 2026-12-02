import { useEffect, useState } from 'react'
import { useProject } from '../store'
import type { Cut, EmotionSheet, SheetCell } from '../types'
import { TYPE_RULES } from '../rules'
import { LEXICONS } from '../lib/lexicon'
import { buildSheet, captionShown, expandStoryboard, regenerateCell, rebalance, type GenCtx } from '../lib/scenario'
import { selectedPoint } from '../lib/concept'
import { captionOk } from '../lib/caption'
import { canvasOf } from '../lib/image'
import { ensureProjectImages, renderCut } from '../lib/render'
import { downloadBlob } from '../lib/util'
import { CaptionCounter, StepFooter, TriToggle } from '../ui/common'
import { EFFECT_LABEL } from '../ui/labels'

const CHECKS = [
  '인기 캐릭터와 이름이 겹치지 않아요',
  '인기 캐릭터와 포인트(색·무늬·소품)가 겹치지 않아요',
  '대사가 특정 상품의 유행어를 그대로 가져오지 않았어요',
]

export function sigOf(c: SheetCell) {
  const v = c.variants[c.selected]
  return JSON.stringify([c.allocated, v?.id, c.caption, c.captionEnabled])
}

export function SheetStep() {
  const { p, update } = useProject()
  const rule = TYPE_RULES[p.type ?? 'still']
  const ctx: GenCtx = { a: p.analysis!, life: p.life!, point: selectedPoint(p.point), captionsOn: p.captionsEnabled }
  const [open, setOpen] = useState(0)

  useEffect(() => {
    if (!p.sheet) update((x) => ({ ...x, sheet: buildSheet(ctx, rule.perEmotion) }))
  }, [p.sheet])
  const sheet = p.sheet
  if (!sheet) return null

  const setSheet = (fn: (s: EmotionSheet) => EmotionSheet) => update((x) => ({ ...x, sheet: { ...fn(x.sheet!), confirmed: false } }))
  const setCell = (i: number, patch: Partial<SheetCell>) => setSheet((s) => ({ ...s, cells: s.cells.map((c, j) => (j === i ? { ...c, ...patch } : c)) }))
  const cell = sheet.cells[open]
  const allOk = sheet.cells.every((c) => !captionShown({ captionEnabled: c.captionEnabled } as Cut, p.captionsEnabled) || captionOk(c.caption))
  const checksOk = CHECKS.every((_, i) => sheet.checklist[i])

  const confirm = () => {
    const fresh = expandStoryboard(sheet, ctx)
    update((x) => {
      // 바뀐 감정 칸의 컷만 새로 만들고, 그대로인 칸의 컷(수동 편집 포함)은 유지
      const old = x.cuts
      const cuts: Cut[] = []
      for (const c of sheet.cells) {
        const sig = sigOf(c)
        const prev = old.filter((k) => k.emotion === c.emotion)
        if (prev.length === c.allocated && prev.every((k) => k.sig === sig)) cuts.push(...prev)
        else cuts.push(...fresh.filter((k) => k.emotion === c.emotion).map((k) => ({ ...k, sig })))
      }
      return { ...x, sheet: { ...sheet, confirmed: true }, cuts, storyboardConfirmed: false, step: 'storyboard' }
    })
  }

  const exportPng = async () => {
    await ensureProjectImages(p)
    const W = 1920, H = 1080
    const c = canvasOf(W, H)
    const g = c.getContext('2d')!
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H)
    g.strokeStyle = '#111'; g.lineWidth = 4
    g.strokeRect(96, 50, W - 192, 100); g.beginPath(); g.moveTo(W / 2, 50); g.lineTo(W / 2, 150); g.stroke()
    g.fillStyle = '#111'; g.textBaseline = 'middle'; g.textAlign = 'left'
    g.font = '500 30px Pretendard'; g.fillText('이모티콘 제목 :', 120, 100); g.fillText('캐릭터 성격 :', W / 2 + 24, 100)
    g.font = '900 44px Pretendard'; g.fillText(sheet.title, 340, 100); g.fillText(sheet.personality, W / 2 + 220, 100)
    const gx = 96, gy = 182, cw = (W - 192) / 4, chh = (H - 50 - gy) / 2
    g.strokeRect(gx, gy, W - 192, chh * 2)
    sheet.cells.forEach((cl, i) => {
      const x = gx + (i % 4) * cw, y = gy + Math.floor(i / 4) * chh
      g.fillStyle = '#d9d9d9'; g.fillRect(x + 2, y + 2, cw - 4, 84)
      g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(x, y, cw, chh)
      g.setLineDash([6, 6]); g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + 86); g.lineTo(x + cw, y + 86); g.stroke(); g.setLineDash([])
      g.fillStyle = '#111'; g.textAlign = 'center'; g.font = '500 34px Pretendard'; g.fillText(cl.emotion, x + cw / 2, y + 44)
      const cut = p.cuts.find((k) => k.emotion === cl.emotion)
      if (cut) {
        const r = renderCut(p, cut, { captionsOn: p.captionsEnabled }, 320)
        g.drawImage(r, x + cw / 2 - 160, y + 92, 320, 320)
      } else {
        const v = cl.variants[cl.selected]
        g.font = '900 52px Pretendard'
        if (captionShown({ captionEnabled: cl.captionEnabled } as Cut, p.captionsEnabled)) g.fillText(cl.caption, x + cw / 2, y + 170)
        g.font = '500 24px Pretendard'
        ;[v.expression.split(' · ')[0], v.motionBeats.join(' → '), v.effects.map((e) => EFFECT_LABEL[e]).join(', ')].forEach((t, j) => g.fillText(t, x + cw / 2, y + 260 + j * 40))
      }
    })
    c.toBlob((b) => b && downloadBlob(b, `${p.name}-감정시트.png`))
  }

  return (
    <div className="step sheet">
      <h2>6. 감정 시나리오 · 감정 시트</h2>
      <div className="sheet-layout">
        <div className="sheet-board">
          <div className="sheet-top">
            <label>이모티콘 제목 : <input value={sheet.title} onChange={(e) => setSheet((s) => ({ ...s, title: e.target.value }))} /></label>
            <label>캐릭터 성격 : <input value={sheet.personality} onChange={(e) => setSheet((s) => ({ ...s, personality: e.target.value }))} /></label>
          </div>
          <div className="sheet-grid">
            {sheet.cells.map((c, i) => {
              const v = c.variants[c.selected]
              const shown = captionShown({ captionEnabled: c.captionEnabled } as Cut, p.captionsEnabled)
              return (
                <button key={c.emotion} className={`sheet-cell ${open === i ? 'on' : ''}`} onClick={() => setOpen(i)}>
                  <div className="sheet-head">{c.emotion} <small>{c.allocated}컷</small>{LEXICONS[c.emotion].source === 'draft' && <span className="badge">초안 어휘</span>}</div>
                  <div className="sheet-body">
                    {shown ? <div className={`sheet-cap ${captionOk(c.caption) ? '' : 'over'}`}>{c.caption || <em>무문자</em>}</div> : <div className="sheet-cap off">대사 숨김</div>}
                    <div>{v.expression.split(' · ')[0]}</div>
                    <small>{v.motionBeats.join(' → ')}</small>
                    <small>{v.effects.map((e) => EFFECT_LABEL[e]).join(' · ')}</small>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
        <aside className="panel">
          <h3>{cell.emotion} <small>강도 열 {LEXICONS[cell.emotion].source === 'draft' ? '(초안 어휘)' : '(rosie 어휘 사전)'}</small></h3>
          <div className="row">
            <span>컷 배분</span>
            <button className="small" onClick={() => setSheet((s) => ({ ...s, cells: rebalance(s.cells, open, -1, rule.count) }))}>−</button>
            <strong>{cell.allocated}</strong>
            <button className="small" onClick={() => setSheet((s) => ({ ...s, cells: rebalance(s.cells, open, 1, rule.count) }))}>+</button>
            <small className="hint">합계 {sheet.cells.reduce((s, c) => s + c.allocated, 0)}/{rule.count}</small>
          </div>
          <div className="variants">
            {cell.variants.map((v, j) => (
              <button key={v.id} className={`variant ${cell.selected === j ? 'on' : ''}`} onClick={() => setCell(open, { selected: j, caption: v.caption, captionOrigin: 'suggested' })}>
                <div className="row"><strong>{v.caption || '무문자'}</strong><span className="badge">강도 {v.intensity}</span></div>
                <div>표정: {v.expression}</div>
                <div>모션: {v.motionBeats.join(' → ')}</div>
                <div>연출: {v.effects.map((e) => EFFECT_LABEL[e]).join(', ')}</div>
                <div>자세·구도: {v.pose} · {v.composition}</div>
                <div>대화 상황: {v.chatIntent}</div>
                <small className="hint">근거 패턴: {v.pattern} · 어휘 "{v.word}"</small>
              </button>
            ))}
          </div>
          <div className="field">
            <div className="field-head"><span>대사</span><CaptionCounter text={cell.caption} /><span className="badge">{cell.captionOrigin === 'suggested' ? '제안 채택' : cell.captionOrigin === 'edited' ? '제안 수정' : '직접 입력'}</span></div>
            <input value={cell.caption} onChange={(e) => {
              const sug = cell.variants.map((v) => v.caption)
              setCell(open, { caption: e.target.value, captionOrigin: sug.includes(e.target.value) ? 'suggested' : cell.captionOrigin === 'manual' || !cell.caption ? 'manual' : 'edited' })
            }} />
            {!captionOk(cell.caption) && <p className="error">7글자를 넘어요. 줄여야 확정할 수 있어요.</p>}
          </div>
          <TriToggle value={cell.captionEnabled} onChange={(v) => setCell(open, { captionEnabled: v })} />
          <button className="ghost" onClick={() => setSheet((s) => ({ ...s, cells: s.cells.map((c, j) => (j === open ? regenerateCell(c, ctx) : c)) }))}>이 칸 다시 제안</button>
        </aside>
      </div>
      <div className="checklist">
        <strong>차별화 점검</strong>
        {CHECKS.map((t, i) => (
          <label key={i}><input type="checkbox" checked={!!sheet.checklist[i]} onChange={(e) => update((x) => ({ ...x, sheet: { ...x.sheet!, checklist: { ...x.sheet!.checklist, [i]: e.target.checked } } }))} /> {t}</label>
        ))}
      </div>
      <StepFooter>
        <button className="ghost" onClick={() => update((x) => ({ ...x, sheet: buildSheet(ctx, rule.perEmotion, { ...sheet, cells: sheet.cells.map((c) => ({ ...c, seed: c.seed + 1 })) }) }))}>전체 다시 제안</button>
        <button className="ghost" onClick={exportPng}>감정 시트 PNG (1920×1080)</button>
        <button className="primary" disabled={!allOk || !checksOk} onClick={confirm}>감정 시트 확정 → 컷 펼치기</button>
        {!checksOk && <span className="hint">차별화 점검을 체크해 주세요.</span>}
      </StepFooter>
    </div>
  )
}
