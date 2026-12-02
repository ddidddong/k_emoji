import { useEffect, useState } from 'react'
import { ProjectProvider, newProject, useProject } from './store'
import type { Project, StepKey } from './types'
import { UploadStep } from './steps/UploadStep'
import { AnalysisStep } from './steps/AnalysisStep'
import { PointStep } from './steps/PointStep'
import { LifeStep } from './steps/LifeStep'
import { TypeStep } from './steps/TypeStep'
import { SheetStep } from './steps/SheetStep'
import { StoryboardStep } from './steps/StoryboardStep'
import { EditorStep } from './steps/EditorStep'
import { ReviewStep } from './steps/ReviewStep'
import { downloadBlob } from './lib/util'
import { loadFonts } from './lib/fonts'

const STEPS: { key: StepKey; label: string; open: (p: Project) => boolean }[] = [
  { key: 'upload', label: '불러오기', open: () => true },
  { key: 'analysis', label: '캐릭터 분석', open: (p) => !!p.analysis },
  { key: 'point', label: '포인트 컨셉', open: (p) => !!p.analysis?.confirmed },
  { key: 'life', label: '생명 불어넣기', open: (p) => !!p.point?.confirmed },
  { key: 'type', label: '유형', open: (p) => !!p.life?.confirmed },
  { key: 'sheet', label: '감정 시트', open: (p) => !!p.life?.confirmed && !!p.type },
  { key: 'storyboard', label: '스토리보드', open: (p) => !!p.sheet?.confirmed && p.cuts.length > 0 },
  { key: 'editor', label: '시안 편집', open: (p) => p.storyboardConfirmed },
  { key: 'review', label: '검수·ZIP', open: (p) => p.storyboardConfirmed },
]

function Shell() {
  const { p, update, replace, saved } = useProject()
  const [slot, setSlot] = useState(0)
  const [fontsOk, setFontsOk] = useState<boolean | null>(null)
  useEffect(() => { loadFonts().then(setFontsOk) }, [])
  const go = (k: StepKey) => update((x) => ({ ...x, step: k }))

  const backup = () => downloadBlob(new Blob([JSON.stringify(p)], { type: 'application/json' }), `${p.name}-작업본.json`)
  const [msg, setMsg] = useState<string | null>(null)
  const [askNew, setAskNew] = useState(false)
  const restore = async (f?: File) => {
    if (!f) return
    try { const j = JSON.parse(await f.text()) as Project; if (j.version !== 1 || !Array.isArray(j.cuts)) throw 0; replace(j); setMsg(null) } catch { setMsg('작업본 파일을 읽지 못했어요.') }
  }
  const fresh = () => { if (!askNew) { setAskNew(true); return } setAskNew(false); replace(newProject()) }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">🐰 이모티콘 생성기 <small>{p.name}</small></div>
        <label className="caption-switch" title="세트 전체 대사 표시. 끄면 내용은 숨김만 하고 지우지 않아요.">
          <input type="checkbox" checked={p.captionsEnabled} onChange={(e) => update((x) => ({ ...x, captionsEnabled: e.target.checked, cuts: x.cuts.map((c) => ({ ...c, approved: false })) }))} />
          <span>대사 {p.captionsEnabled ? 'ON' : 'OFF'}</span>
        </label>
        <span className="save">{saved === 'saving' ? '저장 중…' : saved === 'error' ? '⚠ 저장 실패 (저장 공간 확인)' : '기기에 저장됨'}</span>
        <button className="ghost small" onClick={backup}>작업본 백업</button>
        <label className="ghost small btnlike">불러오기<input type="file" hidden accept=".json" onChange={(e) => restore(e.target.files?.[0])} /></label>
        <button className="ghost small" onClick={fresh} onBlur={() => setAskNew(false)}>{askNew ? '정말 지우고 새로 시작? (한 번 더 누르기)' : '새 프로젝트'}</button>
      </header>
      {msg && <p className="error banner">{msg}</p>}
      {fontsOk === false && <p className="error banner">허용 폰트(Pretendard)를 불러오지 못했어요. 대사가 다른 폰트로 그려질 수 있으니 새로고침해 주세요.</p>}
      <nav className="stepper" aria-label="단계">
        {STEPS.map((s, i) => (
          <button key={s.key} className={p.step === s.key ? 'on' : ''} disabled={!s.open(p)} onClick={() => go(s.key)}>
            <span className="num">{i + 1}</span>{s.label}
          </button>
        ))}
      </nav>
      <main>
        {p.step === 'upload' && <UploadStep />}
        {p.step === 'analysis' && p.analysis && <AnalysisStep />}
        {p.step === 'point' && p.point && <PointStep />}
        {p.step === 'life' && <LifeStep />}
        {p.step === 'type' && <TypeStep />}
        {p.step === 'sheet' && <SheetStep />}
        {p.step === 'storyboard' && <StoryboardStep />}
        {p.step === 'editor' && <EditorStep slot={slot} setSlot={setSlot} />}
        {p.step === 'review' && <ReviewStep goSlot={(n) => { setSlot(n); go('editor') }} />}
      </main>
      <footer className="foot">
        이미지는 브라우저 안에서만 처리돼요. 생성형 이미지 모델을 쓰지 않고 원본 합성·변형만 해요. 규격: 카카오 이모티콘 스튜디오 공개 가이드(2026-12-02 확인). 폰트: Pretendard (SIL OFL 1.1).
      </footer>
    </div>
  )
}

export default function App() {
  return <ProjectProvider><Shell /></ProjectProvider>
}
