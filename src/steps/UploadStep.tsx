import { useEffect, useState } from 'react'
import { useProject } from '../store'
import { ImportError, analyzeImage, loadCharacterFile, rasterizeAiPage, removeBackground, type Loaded, type LoadedPdf } from '../lib/image'
import { uid } from '../lib/util'
import type { Analysis } from '../types'

export function UploadStep() {
  const { p, update } = useProject()
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [pdf, setPdf] = useState<LoadedPdf | null>(null)
  const [masked, setMasked] = useState<string | null>(null)
  const [tol, setTol] = useState(12)
  const [gap, setGap] = useState(3)
  const [drag, setDrag] = useState(false)

  const onFile = async (f: File | undefined) => {
    if (!f) return
    setErr(null); setBusy(true); setLoaded(null); setPdf(null); setMasked(null)
    try {
      const r = await loadCharacterFile(f)
      if (r.kind === 'pages') { setPdf(r); if (r.pages.length === 1) setLoaded(await rasterizeAiPage(r.data, 1)) }
      else {
        setLoaded(r)
        if (r.needsMask) setMasked(await removeBackground(r.dataUrl, tol, gap))
      }
      if (p.name === '새 이모티콘') update((x) => ({ ...x, name: f.name.replace(/\.[^.]+$/, '').slice(0, 30) }))
    } catch (e) {
      setErr(e instanceof ImportError ? e.message : '파일을 불러오지 못했어요. 다른 파일을 골라 주세요.')
    } finally { setBusy(false) }
  }

  // 복사한 그림을 Ctrl+V / ⌘V로 붙여 넣기 (이미지 파일, 이미지 데이터, SVG 코드)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && !(t as HTMLInputElement).type?.match(/file/)) return
      const dt = e.clipboardData
      if (!dt) return
      const item = Array.from(dt.items).find((i) => i.kind === 'file' && /^image\//.test(i.type))
      const file = item?.getAsFile()
      if (file) {
        e.preventDefault()
        const ext = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/svg+xml' ? 'svg' : 'png'
        onFile(new File([file], file.name && file.name !== 'image.png' ? file.name : `붙여넣은 그림.${ext}`, { type: file.type }))
        return
      }
      const text = dt.getData('text/plain')
      if (/<svg[\s>]/i.test(text)) {
        e.preventDefault()
        onFile(new File([text], '붙여넣은 그림.svg', { type: 'image/svg+xml' }))
        return
      }
      if (dt.types.length) setErr('붙여 넣은 내용에 그림이 없어요. 그림을 "이미지 복사"로 복사한 뒤 다시 붙여 넣어 주세요.')
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  })

  const remask = async (t: number, g = gap) => { setTol(t); setGap(g); if (loaded) setMasked(await removeBackground(loaded.dataUrl, t, g)) }

  const confirm = async () => {
    if (!loaded) return
    setBusy(true)
    const dataUrl = masked ?? loaded.dataUrl
    const id = uid('asset')
    const base = await analyzeImage(dataUrl)
    const img = new Image(); img.src = dataUrl; await img.decode()
    const analysis: Analysis = {
      ...base, species: p.analysis?.species ?? '', speechTone: p.analysis?.speechTone ?? '반말', onomatopoeia: true, intensity: p.analysis?.intensity ?? 3,
      views: { 정면: id }, confirmed: false,
    }
    update((x) => ({
      ...x,
      assets: [...x.assets.filter((a) => a.id !== x.baseAssetId), { id, label: '캐릭터 원본', sourceFormat: loaded.format, dataUrl, width: img.naturalWidth, height: img.naturalHeight, provenance: 'unknown' }],
      baseAssetId: id,
      analysis,
      point: null, life: x.life, sheet: x.sheet ? { ...x.sheet, confirmed: false } : null,
      step: 'analysis',
    }))
    setBusy(false)
  }

  return (
    <div className="step upload">
      <h2>1. 캐릭터 불러오기</h2>
      <p className="hint">직접 그린 캐릭터 파일 하나로 시작해요. 파일은 이 브라우저 안에서만 처리하고 밖으로 보내지 않아요.</p>
      <label className="field"><span>프로젝트 이름</span><input value={p.name} maxLength={30} onChange={(e) => update((x) => ({ ...x, name: e.target.value }))} /></label>
      <label
        className={`dropzone ${drag ? 'drag' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]) }}
      >
        <input type="file" accept=".png,.jpg,.jpeg,.svg,.ai,image/png,image/jpeg,image/svg+xml" onChange={(e) => onFile(e.target.files?.[0])} hidden />
        <strong>파일을 끌어다 놓거나 눌러서 고르기</strong>
        <span>또는 복사한 그림을 <kbd>Ctrl</kbd>+<kbd>V</kbd> (Mac은 <kbd>⌘</kbd>+<kbd>V</kbd>)로 붙여 넣기</span>
        <span>PNG · JPG · SVG · AI(PDF 호환) · 25 MB 이하</span>
      </label>
      {busy && <p className="hint">처리 중…</p>}
      {err && <p className="error" role="alert">⚠ {err}</p>}
      {p.baseAssetId && !loaded && <p className="hint">이미 불러온 캐릭터가 있어요. 새 파일을 고르면 원본만 바뀌고 다른 설정은 그대로예요.</p>}

      {pdf && pdf.pages.length > 1 && (
        <div className="artboards">
          <h3>아트보드 고르기</h3>
          <div className="row wrap">
            {pdf.pages.map((pg) => (
              <button key={pg.index} className="artboard" onClick={async () => setLoaded(await rasterizeAiPage(pdf.data, pg.index))}>
                <img src={pg.thumb} alt={`아트보드 ${pg.index}`} /> <span>{pg.index}</span>
              </button>
            ))}
          </div>
          <p className="hint">레이어·라이브 효과·편집 가능한 텍스트는 복원하지 않고 아트보드 한 장을 그림으로 가져와요. 미리보기가 다르면 투명 PNG로 내보내 주세요.</p>
        </div>
      )}

      {loaded && (
        <div className="preview-row">
          <figure><img className="checker" src={loaded.dataUrl} alt="원본" /><figcaption>원본</figcaption></figure>
          {masked && (
            <figure>
              <img className="checker" src={masked} alt="배경 제거" />
              <figcaption>배경 제거 미리보기</figcaption>
              <label className="field"><span>배경 허용 범위 {tol}</span><input type="range" min={2} max={40} value={tol} onChange={(e) => remask(+e.target.value)} /></label>
              <label className="field"><span>선 틈 메우기 {gap}% (몸 안이 지워지면 올려 주세요)</span><input type="range" min={0} max={10} value={gap} onChange={(e) => remask(tol, +e.target.value)} /></label>
              <button className="ghost" onClick={() => setMasked(null)}>배경 그대로 쓰기</button>
            </figure>
          )}
          <div className="col">
            <p>{loaded.width}×{loaded.height}px · {loaded.format.toUpperCase()}</p>
            {loaded.needsMask && <p className="hint">JPG는 투명 배경이 없어서 가장자리 배경을 지웠어요. 복잡한 배경이면 투명 PNG를 쓰는 편이 정확해요.</p>}
            <button className="primary" disabled={busy} onClick={confirm}>이 캐릭터로 시작</button>
          </div>
        </div>
      )}
    </div>
  )
}
