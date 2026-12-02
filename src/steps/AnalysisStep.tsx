import { useRef, useState } from 'react'
import { useProject } from '../store'
import type { Analysis, Pt, ViewKey } from '../types'
import { deriveView, loadCharacterFile, rasterizeAiPage } from '../lib/image'
import { uid } from '../lib/util'
import { emptyPoint } from '../lib/concept'
import { StepFooter } from '../ui/common'

const VIEWS: ViewKey[] = ['정면', '위에서 본 정면', '3/4', '측면', '뒷모습']
const INTENSITY = ['차분함', '조금 차분', '조금 과장', '과장됨']

export function AnalysisStep() {
  const { p, update } = useProject()
  const a = p.analysis!
  const base = p.assets.find((x) => x.id === p.baseAssetId)
  const set = (patch: Partial<Analysis>) => update((x) => ({ ...x, analysis: { ...x.analysis!, ...patch, confirmed: false } }))
  const [err, setErr] = useState<string | null>(null)

  const addView = async (v: ViewKey, f?: File) => {
    if (!f) return
    try {
      const r = await loadCharacterFile(f)
      const img = r.kind === 'pages' ? await rasterizeAiPage(r.data, 1) : r
      const id = uid('asset')
      update((x) => ({ ...x, assets: [...x.assets, { id, label: `${v} 시점`, sourceFormat: img.format, dataUrl: img.dataUrl, width: img.width, height: img.height, provenance: 'unknown' }], analysis: { ...x.analysis!, views: { ...x.analysis!.views, [v]: id } } }))
      setErr(null)
    } catch (e) { setErr((e as Error).message) }
  }

  const [busy, setBusy] = useState(false)
  /** 사용자가 비워 둔 항목(종, 시점 그림)은 앱이 채운다 */
  const confirm = async () => {
    setBusy(true)
    try {
      const species = a.species.trim() || '말랑이'
      const made: { view: ViewKey; dataUrl: string }[] = []
      for (const v of VIEWS) {
        const cur = p.assets.find((x) => x.id === a.views[v])
        if (v === '정면' || (cur && !cur.derivedFrom)) continue
        made.push({ view: v, dataUrl: await deriveView(base!.dataUrl, v, a.palette[0] ?? '#ffffff', a.outlineWidth) })
      }
      update((x) => {
        const keep = x.assets.filter((k) => !(k.derivedFrom && made.some((m) => x.analysis!.views[m.view] === k.id)))
        const views = { ...x.analysis!.views }
        const added = made.map((m) => {
          const id = uid('asset')
          views[m.view] = id
          return { id, label: `${m.view} 시점 (자동 생성)`, sourceFormat: 'derived', dataUrl: m.dataUrl, width: base!.width, height: base!.height, provenance: base!.provenance, derivedFrom: base!.id }
        })
        const an = { ...x.analysis!, species, views, confirmed: true }
        return { ...x, assets: [...keep, ...added], analysis: an, point: x.point ?? emptyPoint(an), step: 'point' }
      })
    } finally { setBusy(false) }
  }
  const resetView = (v: ViewKey) => update((x) => ({ ...x, analysis: { ...x.analysis!, views: { ...x.analysis!.views, [v]: undefined } } }))

  return (
    <div className="step analysis">
      <h2>2. 캐릭터 분석</h2>
      <p className="hint">원본에서 읽은 초안이에요. 틀린 곳은 고치고, 비워 둔 말투·강도는 스타일에 맞춰 채워요.</p>
      <div className="two-col">
        <div>
          <SkeletonEditor src={base?.dataUrl ?? ''} a={a} onChange={(sk) => set({ skeleton: sk })} />
          <p className="hint">분홍 점을 끌어 머리·어깨·손·발 위치를 맞춰 주세요. 이 뼈대로 컷마다 자세 가이드를 그려요.</p>
        </div>
        <div className="form">
          <label className="field"><span>무엇인가요? (종·사물)</span><input placeholder="예: 토끼, 곰, 꽃 (비우면 '말랑이'로 자동)" value={a.species} onChange={(e) => set({ species: e.target.value })} /></label>
          <div className="field"><span>주요 색상</span>
            <div className="row">{a.palette.map((c, i) => <input key={i} type="color" value={c} aria-label={`색상 ${i + 1}`} onChange={(e) => set({ palette: a.palette.map((x, j) => (j === i ? e.target.value : x)) })} />)}</div>
          </div>
          <div className="grid2">
            <label className="field"><span>외곽선</span><input value={`${a.outlineColor} · 약 ${a.outlineWidth}px`} readOnly /></label>
            <label className="field"><span>실루엣</span><input value={a.silhouette} onChange={(e) => set({ silhouette: e.target.value })} /></label>
            <label className="field"><span>머리·몸 비율</span><input value={a.headBodyRatio} onChange={(e) => set({ headBodyRatio: e.target.value })} /></label>
            <label className="field"><span>선 질감</span><input value={a.lineTexture} onChange={(e) => set({ lineTexture: e.target.value })} /></label>
            <label className="field"><span>채색</span><input value={a.coloring} onChange={(e) => set({ coloring: e.target.value })} /></label>
            <label className="field"><span>디테일</span><input value={a.detail} onChange={(e) => set({ detail: e.target.value })} /></label>
          </div>
          <div className="field"><span>파츠 (분리 레이어가 있으면 체크)</span>
            <div className="row wrap">{a.parts.map((pt, i) => (
              <label key={pt.name} className="chip"><input type="checkbox" checked={pt.editable} onChange={(e) => set({ parts: a.parts.map((x, j) => (j === i ? { ...x, editable: e.target.checked } : x)) })} />{pt.name}</label>
            ))}</div>
          </div>
          <div className="grid2">
            <div className="field"><span>말투</span>
              <div className="seg">{(['반말', '존댓말'] as const).map((t) => <button key={t} className={a.speechTone === t ? 'on' : ''} onClick={() => set({ speechTone: t })}>{t}</button>)}</div>
            </div>
            <label className="field"><span>표현 강도: {INTENSITY[a.intensity - 1]}</span>
              <input type="range" min={1} max={4} value={a.intensity} onChange={(e) => set({ intensity: +e.target.value })} />
            </label>
          </div>
          <div className="field"><span>시점 턴어라운드 (선택). 비워 두면 확정할 때 원본을 변형해 자동으로 만들어요. 직접 그린 그림을 올리면 그걸 써요.</span>
            <div className="views">
              {VIEWS.map((v) => {
                const id = a.views[v]
                const asset = p.assets.find((x) => x.id === id)
                return (
                  <label key={v} className="view-slot">
                    {asset ? <img src={asset.dataUrl} alt={v} /> : <span className="empty">{v === '정면' ? '+' : '자동'}</span>}
                    <small>{v}{asset?.derivedFrom ? ' · 자동' : ''}</small>
                    {asset?.derivedFrom && <button className="plain link small" onClick={(e) => { e.preventDefault(); resetView(v) }}>다시 만들기</button>}
                    {v !== '정면' && <input type="file" hidden accept=".png,.jpg,.jpeg,.svg,.ai" onChange={(e) => addView(v, e.target.files?.[0])} />}
                  </label>
                )
              })}
            </div>
            {err && <p className="error">⚠ {err}</p>}
          </div>
        </div>
      </div>
      <StepFooter>
        <span className="hint">비워 둔 종·시점은 확정할 때 자동으로 채워요.</span>
        <button className="primary" disabled={busy} onClick={confirm}>{busy ? '시점 만드는 중…' : '외형 분석 확정'}</button>
      </StepFooter>
    </div>
  )
}

function SkeletonEditor({ src, a, onChange }: { src: string; a: Analysis; onChange: (s: Analysis['skeleton']) => void }) {
  const ref = useRef<SVGSVGElement>(null)
  const [dragKey, setDragKey] = useState<string | null>(null)
  const sk = a.skeleton
  const toLocal = (e: React.PointerEvent): Pt => {
    const r = ref.current!.getBoundingClientRect()
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }
  }
  const move = (e: React.PointerEvent) => {
    if (!dragKey) return
    const q = toLocal(e)
    if (dragKey === 'head') onChange({ ...sk, head: { ...sk.head, cx: q.x, cy: q.y } })
    else onChange({ ...sk, joints: { ...sk.joints, [dragKey]: q } })
  }
  const J = sk.joints
  const neck = { x: sk.head.cx, y: sk.head.cy + sk.head.ry }
  const hip = { x: sk.head.cx, y: 0.88 }
  const L = (p1: Pt, p2: Pt) => <line x1={p1.x * 100} y1={p1.y * 100} x2={p2.x * 100} y2={p2.y * 100} />
  return (
    <div className="skeleton-wrap checker">
      <img src={src} alt="캐릭터 원본" />
      <svg ref={ref} viewBox="0 0 100 100" preserveAspectRatio="none" onPointerMove={move} onPointerUp={() => setDragKey(null)} onPointerLeave={() => setDragKey(null)}>
        <g className="bones">
          <ellipse cx={sk.head.cx * 100} cy={sk.head.cy * 100} rx={sk.head.rx * 100} ry={sk.head.ry * 100} />
          {L(neck, hip)}{L(J.lShoulder, J.rShoulder)}{L(J.lShoulder, J.lHand)}{L(J.rShoulder, J.rHand)}{L(hip, J.lFoot)}{L(hip, J.rFoot)}
        </g>
        <circle className="joint" cx={sk.head.cx * 100} cy={sk.head.cy * 100} r={2.4} onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); setDragKey('head') }} />
        {Object.entries(J).map(([k, q]) => (
          <circle key={k} className="joint" cx={q.x * 100} cy={q.y * 100} r={2.4} onPointerDown={() => setDragKey(k)} />
        ))}
      </svg>
    </div>
  )
}
