import { useEffect, useRef, useState } from 'react'
import { useProject } from '../store'
import type { PointConcept, Stamp, StampKind } from '../types'
import { pointCandidates, selectedPoint } from '../lib/concept'
import { composeCharacter, ensureProjectImages, imageFor, toInner, PAD } from '../lib/render'
import { canvasOf, loadCharacterFile } from '../lib/image'
import { downloadBlob, uid } from '../lib/util'
import { Pill, StepFooter } from '../ui/common'

const STAMPS: { kind: StampKind; label: string }[] = [
  { kind: 'spot', label: '얼룩' }, { kind: 'dot', label: '점' }, { kind: 'cheeks', label: '볼터치' }, { kind: 'heart', label: '하트' },
  { kind: 'star', label: '별' }, { kind: 'sprout', label: '새싹' }, { kind: 'ribbon', label: '리본' },
]

export function PointStep() {
  const { p, update } = useProject()
  const pt = p.point!
  const a = p.analysis!
  const [sel, setSel] = useState<string | null>(pt.stamps[0]?.id ?? null)
  const [brush, setBrush] = useState(false)
  const [brushColor, setBrushColor] = useState('#e8d8c8')
  const [brushSize, setBrushSize] = useState(24)
  const [imgs, setImgs] = useState<{ before: string; after: string } | null>(null)
  const [seed, setSeed] = useState(0)
  const brushCanvas = useRef<HTMLCanvasElement | null>(null)
  const drawing = useRef(false)
  const afterRef = useRef<HTMLImageElement>(null)

  const setPt = (fn: (x: PointConcept) => PointConcept) => update((x) => ({ ...x, point: { ...fn(x.point!), confirmed: false } }))

  // 아무것도 고르지 않았으면 최적 후보 1개를 텍스트로 자동 선택 (시각 적용은 사용자가 누름)
  useEffect(() => {
    if (!pt.selectedId) setPt((x) => ({ ...x, selectedId: x.candidates[0].id, autoSelected: true }))
  }, [])

  useEffect(() => {
    let alive = true
    ensureProjectImages(p).then(() => {
      const before = composeCharacter(p, p.baseAssetId, false)
      const after = composeCharacter(p, p.baseAssetId, true)
      if (alive && before && after) setImgs({ before: before.toDataURL(), after: after.toDataURL() })
    })
    return () => { alive = false }
  }, [p.point, p.assets])

  const chosen = selectedPoint(pt)
  const baseAsset = p.assets.find((x) => x.id === p.baseAssetId)!

  const choose = (id: string) => {
    const c = pt.candidates.find((x) => x.id === id)!
    const st: Stamp = { id: uid('st'), ...c.stamp }
    setPt((x) => ({ ...x, selectedId: id, autoSelected: false, stamps: [st] }))
    setSel(st.id)
  }
  const addStamp = (kind: StampKind) => {
    const st: Stamp = { id: uid('st'), kind, x: 0.5, y: 0.25, size: kind === 'cheeks' ? 0.42 : 0.2, color: chosen?.color ?? '#ffb3c1', rot: 0 }
    setPt((x) => ({ ...x, stamps: [...x.stamps, st], selectedId: x.selectedId === 'none' ? x.candidates[0].id : x.selectedId }))
    setSel(st.id)
  }
  const patchStamp = (id: string, patch: Partial<Stamp>) => setPt((x) => ({ ...x, stamps: x.stamps.map((s) => (s.id === id ? { ...s, ...patch } : s)) }))
  const cur = pt.stamps.find((s) => s.id === sel)

  const local = (e: React.PointerEvent) => {
    const r = afterRef.current!.getBoundingClientRect()
    return toInner({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height })
  }
  const ensureBrush = async () => {
    if (brushCanvas.current) return brushCanvas.current
    const c = canvasOf(baseAsset.width, baseAsset.height)
    if (pt.brushDataUrl) c.getContext('2d')!.drawImage(await imageFor(pt.brushDataUrl), 0, 0, c.width, c.height)
    brushCanvas.current = c
    return c
  }
  const onDown = async (e: React.PointerEvent) => {
    const q = local(e)
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    drawing.current = true
    if (brush) { const c = await ensureBrush(); dot(c, q) }
    else if (cur) patchStamp(cur.id, q)
  }
  const onMove = (e: React.PointerEvent) => {
    if (!drawing.current) return
    const q = local(e)
    if (brush && brushCanvas.current) dot(brushCanvas.current, q)
    else if (cur) patchStamp(cur.id, q)
  }
  const onUp = () => {
    if (drawing.current && brush && brushCanvas.current) {
      const url = brushCanvas.current.toDataURL()
      imageFor(url).then(() => setPt((x) => ({ ...x, brushDataUrl: url, selectedId: x.selectedId === 'none' ? x.candidates[0].id : x.selectedId })))
    }
    drawing.current = false
  }
  const dot = (c: HTMLCanvasElement, q: { x: number; y: number }) => {
    const ctx = c.getContext('2d')!
    ctx.fillStyle = brushColor
    ctx.beginPath(); ctx.arc(q.x * c.width, q.y * c.height, (brushSize / 400) * c.width, 0, Math.PI * 2); ctx.fill()
    if (afterRef.current && imgs) {
      // 그리는 동안 빠르게 보여주기
      const after = composeCharacter(p, p.baseAssetId, true)
      if (after) { const pd = Math.round(Math.max(c.width, c.height) * PAD); after.getContext('2d')!.drawImage(c, pd, pd, c.width, c.height); afterRef.current.src = after.toDataURL() }
    }
  }

  const importLayer = async (f?: File) => {
    if (!f) return
    const r = await loadCharacterFile(f)
    if (r.kind !== 'image') return
    const id = uid('asset')
    update((x) => ({ ...x, assets: [...x.assets, { id, label: '포인트 레이어', sourceFormat: r.format, dataUrl: r.dataUrl, width: r.width, height: r.height, provenance: 'unknown' }], point: { ...x.point!, importedLayerId: id, confirmed: false } }))
  }

  const resuggest = () => {
    const s = seed + 1
    setSeed(s)
    setPt((x) => ({ ...x, candidates: pointCandidates(a, s) }))
  }

  const downloadCard = async () => {
    if (!imgs) return
    const W = 1600, H = 1000
    const c = canvasOf(W, H)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#f9dfe5'; ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#fff'; rr(ctx, 80, 140, W - 160, H - 220, 40); ctx.fill()
    ctx.fillStyle = '#ff8fab'; rr(ctx, W / 2 - 300, 50, 600, 70, 35); ctx.fill()
    ctx.fillStyle = '#fff'; ctx.font = '800 34px Pretendard'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText('캐릭터에 포인트 컨셉을 만들어주자!', W / 2, 86)
    const [b, af] = await Promise.all([imageFor(imgs.before), imageFor(imgs.after)])
    const fit = (im: HTMLImageElement, cx: number) => { const k = Math.min(520 / im.naturalWidth, 560 / im.naturalHeight); ctx.drawImage(im, cx - (im.naturalWidth * k) / 2, 330, im.naturalWidth * k, im.naturalHeight * k) }
    fit(b, W * 0.3); fit(af, W * 0.7)
    ctx.fillStyle = '#222'; ctx.font = '900 60px Pretendard'
    ctx.fillText(chosen ? chosen.baseLabel : `그냥 ${a.species}`, W * 0.3, 250)
    const label = chosen ? `${chosen.label}!` : `그냥 ${a.species}`
    ctx.fillText(label, W * 0.7, 250)
    if (chosen) {
      const kw = chosen.keyword
      const full = ctx.measureText(label).width, kwW = ctx.measureText(kw).width
      ctx.strokeStyle = '#ff8fab'; ctx.lineWidth = 6
      ctx.beginPath(); ctx.ellipse(W * 0.7 - full / 2 + kwW / 2, 250, kwW / 2 + 22, 48, 0, 0, Math.PI * 2); ctx.stroke()
    }
    c.toBlob((bl) => bl && downloadBlob(bl, `${p.name}-포인트컨셉.png`))
  }

  const confirm = () => update((x) => ({ ...x, point: { ...x.point!, confirmed: true }, step: 'life' }))

  return (
    <div className="step pink">
      <Pill>캐릭터에 포인트 컨셉을 만들어주자!</Pill>
      <div className="white-card compare">
        <figure>
          <figcaption className="hand">{chosen ? chosen.baseLabel : `그냥 ${a.species}`}</figcaption>
          {imgs && <img src={imgs.before} alt="원본" />}
        </figure>
        <figure>
          <figcaption className="hand">{chosen ? <><span className="circled">{chosen.keyword}</span> {a.species}!</> : `그냥 ${a.species}`}</figcaption>
          {imgs && <img ref={afterRef} src={imgs.after} alt="포인트 적용본" className={brush ? 'brushing' : 'placing'} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} />}
          <small className="hint">{brush ? '그림 위에 문질러 직접 그려요' : cur ? '그림을 눌러 선택한 스탬프를 옮겨요' : '스탬프를 고르거나 후보를 눌러 주세요'}</small>
        </figure>
      </div>

      <div className="two-col">
        <div>
          <h3>포인트 후보 <button className="ghost small" onClick={resuggest}>다시 제안</button></h3>
          <div className="cand-list">
            {pt.candidates.map((c) => (
              <button key={c.id} className={`cand ${pt.selectedId === c.id ? 'on' : ''}`} onClick={() => choose(c.id)}>
                <strong>{c.label}</strong>{pt.selectedId === c.id && pt.autoSelected && <span className="badge badge-auto">자동 선택</span>}
                <span><i className="swatch" style={{ background: c.color }} /> {c.element} · {c.position}</span>
                <small>{c.reason}</small>
              </button>
            ))}
            <button className={`cand ${pt.selectedId === 'none' ? 'on' : ''}`} onClick={() => setPt((x) => ({ ...x, selectedId: 'none', autoSelected: false }))}>
              <strong>포인트 없음</strong><small>원본 그대로 갈게요.</small>
            </button>
          </div>
          {pt.autoSelected && chosen && pt.stamps.length === 0 && <button className="primary small" onClick={() => choose(chosen.id)}>제안 위치에 스탬프 얹기</button>}
        </div>
        <div>
          <h3>직접 적용하기</h3>
          <div className="row wrap">{STAMPS.map((s) => <button key={s.kind} className="chip" onClick={() => addStamp(s.kind)}>+ {s.label}</button>)}</div>
          {pt.stamps.length > 0 && (
            <div className="row wrap">{pt.stamps.map((s, i) => <button key={s.id} className={`chip ${sel === s.id ? 'on' : ''}`} onClick={() => { setSel(s.id); setBrush(false) }}>스탬프 {i + 1}</button>)}</div>
          )}
          {cur && !brush && (
            <div className="grid2">
              <label className="field"><span>크기</span><input type="range" min={0.04} max={0.8} step={0.01} value={cur.size} onChange={(e) => patchStamp(cur.id, { size: +e.target.value })} /></label>
              <label className="field"><span>회전</span><input type="range" min={-180} max={180} value={cur.rot} onChange={(e) => patchStamp(cur.id, { rot: +e.target.value })} /></label>
              <label className="field"><span>색</span><input type="color" value={cur.color} onChange={(e) => patchStamp(cur.id, { color: e.target.value })} /></label>
              <button className="ghost" onClick={() => { setPt((x) => ({ ...x, stamps: x.stamps.filter((s) => s.id !== cur.id) })); setSel(null) }}>스탬프 지우기</button>
            </div>
          )}
          <div className="row wrap">
            <button className={`chip ${brush ? 'on' : ''}`} onClick={() => setBrush(!brush)}>✎ 브러시</button>
            {brush && <><input type="color" value={brushColor} onChange={(e) => setBrushColor(e.target.value)} aria-label="브러시 색" /><input type="range" min={4} max={60} value={brushSize} onChange={(e) => setBrushSize(+e.target.value)} aria-label="브러시 크기" /></>}
            {pt.brushDataUrl && <button className="ghost small" onClick={() => { brushCanvas.current = null; setPt((x) => ({ ...x, brushDataUrl: null })) }}>브러시 지우기</button>}
            <label className="chip">레이어 가져오기<input type="file" hidden accept=".png,.svg" onChange={(e) => importLayer(e.target.files?.[0])} /></label>
          </div>
          <p className="hint">생성형 이미지는 쓰지 않아요. 스탬프·브러시·직접 그린 레이어만 얹어요. 확정한 포인트는 모든 컷의 공통 레이어가 돼요.</p>
        </div>
      </div>
      <StepFooter>
        <button className="ghost" onClick={downloadCard}>비교 카드 PNG 저장</button>
        <button className="primary" onClick={confirm}>{pt.selectedId === 'none' ? '포인트 없이 확정' : '포인트 확정'}</button>
      </StepFooter>
    </div>
  )
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}
export { rr }
