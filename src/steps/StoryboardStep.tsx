import { useProject } from '../store'
import type { CompositionKey, Cut, ViewKey } from '../types'
import { POSES, PATTERNS, compositionReport } from '../lib/scenario'
import { needsManual } from '../lib/render'
import { replan } from '../lib/cuts'
import { captionOk } from '../lib/caption'
import { captionIssues } from '../lib/validate'
import { CaptionCounter, CutCanvas, StepFooter, TriToggle } from '../ui/common'
import { ALL_EFFECTS, EFFECT_LABEL } from '../ui/labels'
import { RULESET } from '../rules'
import { EXPRESSIONS, PROPS } from '../lib/variation'

const VIEWS: ViewKey[] = ['정면', '위에서 본 정면', '3/4', '측면', '뒷모습']

export function CompositionBar({ cuts }: { cuts: Cut[] }) {
  const r = compositionReport(cuts)
  return (
    <div className="comp-bar">
      <span className={r.frontOver ? 'warn' : 'ok'}>정면 {r.front}/{r.total}{r.frontOver ? ' ⚠ 50% 초과' : ''}</span>
      <span className={r.poseShort ? 'warn' : 'ok'}>자세·구도 조합 {r.distinctPoses}종{r.poseShort ? ` ⚠ ${Math.ceil(r.total * 0.6)}종 이상 권장` : ''}</span>
      <span className={r.compShort ? 'warn' : 'ok'}>구도 {r.compTypes.length}종{r.compShort ? ` ⚠ 부족: ${r.missingComps.slice(0, 3).join(', ')}` : ''}</span>
      <span className={r.adjacent.length ? 'warn' : 'ok'}>이웃 반복 {r.adjacent.length}{r.adjacent.length ? ` ⚠ ${r.adjacent.map((i) => i + 1).join(', ')}번` : ''}</span>
    </div>
  )
}

export function StoryboardStep() {
  const { p, update } = useProject()
  const setCut = (id: string, fn: (c: Cut) => Cut) => update((x) => ({ ...x, cuts: x.cuts.map((c) => (c.id === id ? fn(c) : c)), storyboardConfirmed: false }))
  const report = compositionReport(p.cuts)
  const bad = p.cuts.some((c) => captionIssues(c, p.captionsEnabled).length > 0)
  const ownedOnly = () => update((x) => ({ ...x, cuts: x.cuts.map((c) => (c.view !== '정면' && !x.analysis?.views[c.view] ? replan(c, { view: '정면' }) : c)) }))
  const moveCut = (i: number, d: number) => update((x) => {
    const j = i + d
    if (j < 0 || j >= x.cuts.length) return x
    const cuts = x.cuts.slice(); [cuts[i], cuts[j]] = [cuts[j], cuts[i]]
    return { ...x, cuts }
  })

  return (
    <div className="step storyboard">
      <h2>7. 컷 스토리보드 <small>{p.cuts.length}컷</small></h2>
      <CompositionBar cuts={p.cuts} />
      {report.frontOver && <p className="hint">정면이 많으면 미승인 사례처럼 보일 수 있어요. 일부 컷을 3/4·측면·뒷모습으로 바꾸고, 그 시점 그림을 캐릭터 분석 단계에서 추가해 주세요.</p>}
      <div className="row"><button className="ghost small" onClick={ownedOnly}>그림이 없는 시점은 정면으로 바꾸기</button></div>
      {p.sheet!.cells.map((cell) => (
        <section key={cell.emotion} className="sb-row">
          <h3>{cell.emotion}</h3>
          <div className="sb-cards">
            {p.cuts.map((c, i) => ({ c, i })).filter(({ c }) => c.emotion === cell.emotion).map(({ c, i }) => {
              const flags = needsManual(p, c)
              return (
                <div key={c.id} className={`sb-card ${report.frontSlots.includes(i) && report.frontOver ? 'hl' : ''} ${report.adjacent.includes(i) ? 'hl2' : ''}`}>
                  <div className="row"><strong>#{String(i + 1).padStart(2, '0')}</strong><span className="badge">강도 {c.intensity}</span>
                    <button className="small ghost" aria-label="앞으로" onClick={() => moveCut(i, -1)}>◀</button><button className="small ghost" aria-label="뒤로" onClick={() => moveCut(i, 1)}>▶</button></div>
                  <CutCanvas p={p} cut={c} size={150} />
                  <label className="field"><span>대화 상황</span><input value={c.chatIntent} onChange={(e) => setCut(c.id, (k) => ({ ...k, chatIntent: e.target.value }))} /></label>
                  <label className="field"><span>표정</span><input value={c.expression} onChange={(e) => setCut(c.id, (k) => ({ ...k, expression: e.target.value }))} /></label>
                  <div className="grid2">
                    <label className="field"><span>얼굴</span><select value={c.scene.face ?? 'keep'} onChange={(e) => setCut(c.id, (k) => ({ ...k, approved: false, scene: { ...k.scene, face: e.target.value } }))}>{Object.entries(EXPRESSIONS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
                    <label className="field"><span>소품</span><select value={c.scene.prop ?? 'none'} onChange={(e) => setCut(c.id, (k) => ({ ...k, approved: false, scene: { ...k.scene, prop: e.target.value, arms: e.target.value !== 'none' && !k.scene.arms ? 'hold' : k.scene.arms } }))}>{Object.entries(PROPS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
                  </div>
                  <div className="grid3">
                    <label className="field"><span>자세</span><select value={c.pose} onChange={(e) => setCut(c.id, (k) => replan(k, { pose: e.target.value }))}>{POSES.map((ps) => <option key={ps.name} value={ps.name}>{ps.name}{ps.manual ? ' (수동)' : ''}</option>)}</select></label>
                    <label className="field"><span>시점</span><select value={c.view} onChange={(e) => setCut(c.id, (k) => replan(k, { view: e.target.value as ViewKey }))}>{VIEWS.map((v) => <option key={v}>{v}</option>)}</select></label>
                    <label className="field"><span>구도</span><select value={c.composition} title={PATTERNS[c.composition]} onChange={(e) => setCut(c.id, (k) => replan(k, { composition: e.target.value as CompositionKey }))}>{(Object.keys(PATTERNS) as CompositionKey[]).map((v) => <option key={v}>{v}</option>)}</select></label>
                  </div>
                  <details><summary>연출 효과 ({c.effects.map((e) => EFFECT_LABEL[e]).join(', ') || '없음'})</summary>
                    <div className="row wrap">{ALL_EFFECTS.map((e) => (
                      <label key={e} className="chip"><input type="checkbox" checked={c.effects.includes(e)} onChange={(ev) => setCut(c.id, (k) => { const effects = ev.target.checked ? [...k.effects, e] : k.effects.filter((x) => x !== e); return { ...k, effects, scene: { ...k.scene, effects }, approved: false } })} />{EFFECT_LABEL[e]}</label>
                    ))}</div>
                  </details>
                  <small>모션: {c.motionBeats.join(' → ')} (정지 유형은 강조 장면 한 장)</small>
                  <div className="field"><div className="field-head"><span>대사</span><CaptionCounter text={c.caption} /></div>
                    <input value={c.caption} onChange={(e) => setCut(c.id, (k) => ({ ...k, caption: e.target.value, captionOrigin: k.captionOrigin === 'manual' ? 'manual' : 'edited', approved: false }))} />
                  </div>
                  <TriToggle value={c.captionEnabled} onChange={(v) => setCut(c.id, (k) => ({ ...k, captionEnabled: v, approved: false }))} />
                  <small className="hint">폰트: Pretendard (허용 목록)</small>
                  {flags.map((f, j) => <p key={j} className="flag">⚑ {f}</p>)}
                  {!captionOk(c.caption) && (c.captionEnabled ?? p.captionsEnabled) && <p className="error">대사가 {RULESET.captionMaxLength}글자를 넘어요.</p>}
                </div>
              )
            })}
          </div>
        </section>
      ))}
      <StepFooter>
        <button className="primary" disabled={bad} onClick={() => update((x) => ({ ...x, storyboardConfirmed: true, step: 'editor' }))}>스토리보드 확정 → 시안 편집</button>
        {bad && <span className="hint">대사 글자 수·글리프 오류를 먼저 고쳐 주세요.</span>}
      </StepFooter>
    </div>
  )
}
