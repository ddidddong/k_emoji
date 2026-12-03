import { useRef, useState } from 'react'
import { useProject } from '../store'
import type { Cut, Scene } from '../types'
import { needsManual } from '../lib/render'
import { replan } from '../lib/cuts'
import { loadCharacterFile, rasterizeAiPage } from '../lib/image'
import { captionShown } from '../lib/scenario'
import { uid } from '../lib/util'
import { CaptionCounter, CutCanvas, StepFooter, TriToggle } from '../ui/common'
import { ALL_EFFECTS, EFFECT_LABEL } from '../ui/labels'
import { CompositionBar } from './StoryboardStep'
import { ARMS, BGS, EXPRESSIONS, PROPS } from '../lib/variation'

export function EditorStep({ slot, setSlot }: { slot: number; setSlot: (n: number) => void }) {
  const { p, update } = useProject()
  const [bg, setBg] = useState<'check' | 'light' | 'dark'>('check')
  const [guide, setGuide] = useState(true)
  const hist = useRef<{ past: Cut[][]; future: Cut[][] }>({ past: [], future: [] })
  const drag = useRef<{ x: number; y: number; sx: number; sy: number } | null>(null)
  const i = Math.min(slot, p.cuts.length - 1)
  const cut = p.cuts[i]
  if (!cut) return <p>컷이 없어요.</p>

  const commit = (fn: (c: Cut) => Cut, record = true) => update((x) => {
    if (record) { hist.current.past.push(x.cuts); hist.current.future = [] ; if (hist.current.past.length > 80) hist.current.past.shift() }
    return { ...x, cuts: x.cuts.map((c, j) => (j === i ? { ...fn(c), edited: true, approved: false } : c)) }
  })
  const scene = (patch: Partial<Scene>, record = true) => commit((c) => ({ ...c, scene: { ...c.scene, ...patch } }), record)
  const undo = () => update((x) => { const prev = hist.current.past.pop(); if (!prev) return x; hist.current.future.push(x.cuts); return { ...x, cuts: prev } })
  const redo = () => update((x) => { const nx = hist.current.future.pop(); if (!nx) return x; hist.current.past.push(x.cuts); return { ...x, cuts: nx } })

  const onPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId)
      hist.current.past.push(p.cuts); hist.current.future = []
      drag.current = { x: e.clientX, y: e.clientY, sx: cut.scene.x, sy: cut.scene.y }
      const up = () => { drag.current = null; window.removeEventListener('pointerup', up) }
      window.addEventListener('pointerup', up)
    } else if (drag.current && e.buttons) {
      scene({ x: drag.current.sx + (e.clientX - drag.current.x) / r.width, y: drag.current.sy + (e.clientY - drag.current.y) / r.height }, false)
    }
  }

  const importAsset = async (f: File | undefined, kind: 'replace' | 'overlay') => {
    if (!f) return
    const r = await loadCharacterFile(f)
    const img = r.kind === 'pages' ? await rasterizeAiPage(r.data, 1) : r
    const id = uid('asset')
    update((x) => ({ ...x, assets: [...x.assets, { id, label: `${String(i + 1).padStart(2, '0')}번 ${kind === 'replace' ? '교체 그림' : '소품 레이어'}`, sourceFormat: img.format, dataUrl: img.dataUrl, width: img.width, height: img.height, provenance: 'unknown' }] }))
    scene(kind === 'replace' ? { replaceAssetId: id } : { overlayAssetId: id })
  }

  const s = cut.scene
  const shown = captionShown(cut, p.captionsEnabled)
  const flags = needsManual(p, cut)
  const replaceAsset = p.assets.find((a) => a.id === s.replaceAssetId)

  return (
    <div className="step editor">
      <h2>8. 시안 편집 <small>원본·파츠·효과·텍스트 합성만 해요 (생성형 이미지 없음)</small></h2>
      <CompositionBar cuts={p.cuts} />
      <div className="editor-layout">
        <div className="slot-list">
          {p.cuts.map((c, j) => (
            <button key={c.id} className={`slot ${j === i ? 'on' : ''}`} onClick={() => setSlot(j)}>
              <CutCanvas p={p} cut={c} size={64} />
              <span>{String(j + 1).padStart(2, '0')} {c.emotion}{c.approved ? ' ✓' : ''}{needsManual(p, c).length ? ' ⚑' : ''}</span>
            </button>
          ))}
        </div>
        <div className="stage">
          <div className="row">
            <div className="seg">{(['check', 'light', 'dark'] as const).map((b) => <button key={b} className={bg === b ? 'on' : ''} onClick={() => setBg(b)}>{b === 'check' ? '투명' : b === 'light' ? '밝은 채팅' : '어두운 채팅'}</button>)}</div>
            <label className="chip"><input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} />뼈대 가이드</label>
            <button className="small" onClick={undo} disabled={!hist.current.past.length}>↶ 실행 취소</button>
            <button className="small" onClick={redo} disabled={!hist.current.future.length}>↷ 다시 실행</button>
          </div>
          <CutCanvas p={p} cut={cut} size={480} guide={guide} bg={bg} onPointer={onPointer} />
          <p className="hint">캔버스를 끌어 캐릭터를 옮겨요. 분홍 뼈대 가이드는 출력 파일에 들어가지 않아요.</p>
          <div className="plan">
            <strong>#{String(i + 1).padStart(2, '0')} {cut.emotion} · 강도 {cut.intensity}</strong> — {cut.chatIntent}
            <div>표정: {cut.expression}</div>
            <div>자세 {cut.pose} · 시점 {cut.view} · 구도 {cut.composition}</div>
            {flags.map((f, j) => <p key={j} className="flag">⚑ {f}</p>)}
          </div>
        </div>
        <aside className="panel">
          <h3>베리에이션</h3>
          <Pick label="표정" map={EXPRESSIONS} v={s.face ?? 'keep'} on={(v) => scene({ face: v })} />
          <label className="chip"><input type="checkbox" checked={!!s.blush} onChange={(e) => scene({ blush: e.target.checked })} />볼터치</label>
          <Pick label="팔·손" map={ARMS} v={s.arms ?? 'none'} on={(v) => scene({ arms: v })} />
          <Pick label="소품" map={PROPS} v={s.prop ?? 'none'} on={(v) => scene({ prop: v })} />
          <Pick label="배경" map={BGS} v={s.bg ?? 'none'} on={(v) => scene({ bg: v, panelColor: v !== 'none' ? null : s.panelColor })} />
          <p className="hint">원본 얼굴을 몸 색으로 지우고 새 표정을 손그림 선으로 그려요. 얼굴을 못 찾으면 원본 표정을 그대로 써요.</p>
          <h3>캐릭터</h3>
          <Slider label="좌우" min={-0.6} max={0.6} step={0.01} v={s.x} on={(v) => scene({ x: v })} />
          <Slider label="위아래" min={-0.6} max={0.6} step={0.01} v={s.y} on={(v) => scene({ y: v })} />
          <Slider label="크기" min={0.3} max={2.4} step={0.01} v={s.scale} on={(v) => scene({ scale: v })} />
          <Slider label="회전" min={-180} max={180} step={1} v={s.rot} on={(v) => scene({ rot: v })} />
          <Slider label="눌림" min={0.6} max={1.3} step={0.01} v={s.squash} on={(v) => scene({ squash: v })} />
          <label className="chip"><input type="checkbox" checked={s.flip} onChange={(e) => scene({ flip: e.target.checked })} />좌우 뒤집기</label>
          <label className="chip"><input type="checkbox" checked={!!s.panelColor} onChange={(e) => scene({ panelColor: e.target.checked ? '#3a3340' : null })} />배경 패널</label>
          {s.panelColor && <input type="color" value={s.panelColor} onChange={(e) => scene({ panelColor: e.target.value })} aria-label="패널 색" />}
          <h3>교체·소품 레이어</h3>
          <label className="chip">직접 그린 표정·포즈로 교체<input type="file" hidden accept=".png,.svg,.ai,.jpg" onChange={(e) => importAsset(e.target.files?.[0], 'replace')} /></label>
          {replaceAsset && <button className="ghost small" onClick={() => scene({ replaceAssetId: null })}>원본으로 되돌리기</button>}
          <label className="chip">소품 레이어 가져오기<input type="file" hidden accept=".png,.svg" onChange={(e) => importAsset(e.target.files?.[0], 'overlay')} /></label>
          {s.overlayAssetId && <>
            <Slider label="소품 좌우" min={-0.5} max={0.5} step={0.01} v={s.overlay.x} on={(v) => scene({ overlay: { ...s.overlay, x: v } })} />
            <Slider label="소품 위아래" min={-0.5} max={0.5} step={0.01} v={s.overlay.y} on={(v) => scene({ overlay: { ...s.overlay, y: v } })} />
            <Slider label="소품 크기" min={0.1} max={1} step={0.01} v={s.overlay.scale} on={(v) => scene({ overlay: { ...s.overlay, scale: v } })} />
            <button className="ghost small" onClick={() => scene({ overlayAssetId: null })}>소품 빼기</button>
          </>}
          <h3>연출 효과</h3>
          <div className="row wrap">{ALL_EFFECTS.map((e) => (
            <label key={e} className="chip"><input type="checkbox" checked={s.effects.includes(e)} onChange={(ev) => { const effects = ev.target.checked ? [...s.effects, e] : s.effects.filter((x) => x !== e); commit((c) => ({ ...c, effects, scene: { ...c.scene, effects } })) }} />{EFFECT_LABEL[e]}</label>
          ))}</div>
          <h3>대사</h3>
          <TriToggle value={cut.captionEnabled} onChange={(v) => commit((c) => ({ ...c, captionEnabled: v }))} />
          <div className="field"><div className="field-head"><span>문구</span><CaptionCounter text={cut.caption} /></div>
            <input value={cut.caption} onChange={(e) => commit((c) => ({ ...c, caption: e.target.value, captionOrigin: c.captionOrigin === 'manual' ? 'manual' : 'edited' }))} />
          </div>
          {shown ? <>
            <div className="seg">{(['top', 'bottom', 'left', 'right'] as const).map((ps) => <button key={ps} className={s.caption.pos === ps ? 'on' : ''} onClick={() => scene({ caption: { ...s.caption, pos: ps } })}>{{ top: '위', bottom: '아래', left: '왼쪽', right: '오른쪽' }[ps]}</button>)}</div>
            <label className="chip"><input type="checkbox" checked={s.caption.vertical} onChange={(e) => scene({ caption: { ...s.caption, vertical: e.target.checked, pos: e.target.checked && (s.caption.pos === 'top' || s.caption.pos === 'bottom') ? 'right' : s.caption.pos } })} />세로쓰기</label>
            <Slider label="글자 크기" min={20} max={90} step={1} v={s.caption.size} on={(v) => scene({ caption: { ...s.caption, size: v } })} />
            <div className="seg">{([400, 700, 900] as const).map((w) => <button key={w} className={s.caption.weight === w ? 'on' : ''} onClick={() => scene({ caption: { ...s.caption, weight: w } })}>{w === 400 ? '보통' : w === 700 ? '굵게' : '아주 굵게'}</button>)}</div>
            <label className="field"><span>글자 색 (흰색 아웃라인 자동)</span><input type="color" value={s.caption.color} onChange={(e) => scene({ caption: { ...s.caption, color: e.target.value } })} /></label>
          </> : (
            <button className="ghost" onClick={() => scene({ scale: s.scale * 1.12, y: 0 })}>레이아웃 다시 맞추기 (대사 자리만큼 캐릭터 키우기)</button>
          )}
          <h3>되돌리기</h3>
          <button className="ghost" onClick={() => commit((c) => ({ ...replan(c, {}), edited: false }))}>이 컷을 기획 기본값으로</button>
        </aside>
      </div>
      <StepFooter>
        <button className="ghost" disabled={i === 0} onClick={() => setSlot(i - 1)}>◀ 이전 컷</button>
        <button className="ghost" disabled={i >= p.cuts.length - 1} onClick={() => setSlot(i + 1)}>다음 컷 ▶</button>
        <button className="primary" onClick={() => update((x) => ({ ...x, step: 'review' }))}>검수로 이동</button>
      </StepFooter>
    </div>
  )
}

function Pick({ label, map, v, on }: { label: string; map: Record<string, string>; v: string; on: (v: string) => void }) {
  return <label className="field inline-pick"><span>{label}</span><select value={v} onChange={(e) => on(e.target.value)}>{Object.entries(map).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
}

function Slider({ label, min, max, step, v, on }: { label: string; min: number; max: number; step: number; v: number; on: (v: number) => void }) {
  return <label className="field slider"><span>{label} <small>{Math.round(v * 100) / 100}</small></span><input type="range" min={min} max={max} step={step} value={v} onChange={(e) => on(+e.target.value)} /></label>
}
