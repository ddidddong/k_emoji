import { useState } from 'react'
import { unzipSync } from 'fflate'
import { useProject } from '../store'
import type { Provenance } from '../types'
import { TYPE_RULES } from '../rules'
import { buildZip, isUsed, validateProject, type ValidationResult } from '../lib/validate'
import { downloadBlob } from '../lib/util'
import { CutCanvas, StepFooter } from '../ui/common'
import { CompositionBar } from './StoryboardStep'

const PROV: Record<Provenance, string> = { own: '직접 제작 또는 사용 권한 확보, 생성형 AI 미사용', genai: '생성형 AI 사용', unknown: '확인 필요' }

export function ReviewStep({ goSlot }: { goSlot: (n: number) => void }) {
  const { p, update } = useProject()
  const [bg, setBg] = useState<'check' | 'light' | 'dark'>('dark')
  const [res, setRes] = useState<ValidationResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [zipMsg, setZipMsg] = useState<string | null>(null)
  const rule = TYPE_RULES[p.type ?? 'still']

  const run = async () => { setBusy(true); setZipMsg(null); try { setRes(await validateProject(p)) } finally { setBusy(false) } }
  const approve = (idx: number[] | 'all', v: boolean) => {
    if (!res) return
    update((x) => ({ ...x, cuts: x.cuts.map((c, j) => (idx === 'all' || idx.includes(j) ? { ...c, approved: v, approvedHash: v ? res.files[j]?.hash ?? null : null } : c)) }))
  }
  const download = async () => {
    setBusy(true); setZipMsg(null)
    try {
      const r = await validateProject(p)
      setRes(r)
      if (!r.ok) { setZipMsg('검사를 통과하지 못해 ZIP을 만들지 않았어요. 아래 오류를 고쳐 주세요.'); return }
      const zip = buildZip(r.files)
      const back = unzipSync(zip)
      const names = Object.keys(back)
      if (names.length !== r.files.length || names.some((n, k) => n !== r.files[k].name)) throw new Error('ZIP 검증 실패')
      downloadBlob(new Blob([zip as BlobPart], { type: 'application/zip' }), `${p.name || 'emoticon'}-제안용.zip`)
      setZipMsg(`ZIP을 만들었어요. 이미지 ${names.length}개 (${names[0]} ~ ${names[names.length - 1]}).`)
    } catch {
      setZipMsg('ZIP을 만드는 중에 실패했어요. 부분 파일은 내보내지 않았어요. 다시 시도해 주세요.')
    } finally { setBusy(false) }
  }

  const errors = res?.issues.filter((x) => x.severity === 'error') ?? []
  const warns = res?.issues.filter((x) => x.severity === 'warn') ?? []
  const used = p.assets.filter((a) => isUsed(p, a.id) && !a.derivedFrom)
  const locked = used.some((a) => a.provenance !== 'own')
  const approved = p.cuts.filter((c, j) => c.approved && res && c.approvedHash === res.files[j]?.hash).length

  return (
    <div className="step review">
      <h2>9. 검수 · 다운로드</h2>
      <CompositionBar cuts={p.cuts} />
      <div className="row">
        <div className="seg">{(['check', 'light', 'dark'] as const).map((b) => <button key={b} className={bg === b ? 'on' : ''} onClick={() => setBg(b)}>{b === 'check' ? '투명' : b === 'light' ? '밝은 채팅' : '어두운 채팅'}</button>)}</div>
        <button className="primary" disabled={busy} onClick={run}>{busy ? '검사 중…' : '파일 검사 실행'}</button>
        {res && <button className="ghost" onClick={() => approve('all', true)}>검토한 컷 모두 승인</button>}
        {res && <span>대사 있음 {res.captionOn} / 없음 {res.captionOff} · 승인 {approved}/{p.cuts.length}</span>}
      </div>
      <div className="review-grid">
        {p.cuts.map((c, j) => {
          const iss = res?.issues.filter((x) => x.slot === j + 1 && x.code !== 'review') ?? []
          const f = res?.files[j]
          return (
            <div key={c.id} className={`review-cell ${iss.some((x) => x.severity === 'error') ? 'err' : iss.length ? 'warn' : ''}`}>
              <button className="plain" onClick={() => goSlot(j)} title="편집기에서 열기"><CutCanvas p={p} cut={c} size={110} bg={bg} /></button>
              <div className="row"><span>{String(j + 1).padStart(2, '0')}.png</span>{f && <small>{(f.bytes.length / 1000).toFixed(1)} KB</small>}</div>
              {res && <label className="chip"><input type="checkbox" checked={c.approved && c.approvedHash === f?.hash} onChange={(e) => approve([j], e.target.checked)} />승인</label>}
            </div>
          )
        })}
      </div>
      <div className="chat-preview" data-bg={bg}>
        <h3>실사용 크기 미리보기</h3>
        <div className="bubbles">{p.cuts.slice(0, 4).map((c) => <CutCanvas key={c.id} p={p} cut={c} size={100} bg={bg} />)}</div>
      </div>
      {res && (
        <div className="issues">
          <h3>검사 결과 {res.ok ? '✅ 통과' : `— 오류 ${errors.length}건, 경고 ${warns.length}건`}</h3>
          <ul>
            {[...errors, ...warns].slice(0, 120).map((x, k) => (
              <li key={k} className={x.severity}>
                {x.slot ? <button className="plain link" onClick={() => goSlot(x.slot! - 1)}>{String(x.slot).padStart(2, '0')}번</button> : null} {x.severity === 'error' ? '오류' : '경고'}: {x.message}
              </li>
            ))}
          </ul>
          <p className="hint">구도 다양성·수동 제작 경고는 내보내기를 막지 않지만 체크리스트에 남아요.</p>
        </div>
      )}
      <div className="provenance">
        <h3>제작 출처 확인</h3>
        <p className="hint">원화·소품·교체 그림의 사용 권리와 생성형 AI 사용 여부를 직접 확인해 주세요. 앱은 파일만으로 판정하지 않아요. "생성형 AI 사용"이나 "확인 필요"가 남아 있으면 제안 ZIP이 잠겨요(편집·저장은 가능).</p>
        {used.map((a) => (
          <div key={a.id} className="row">
            <img src={a.dataUrl} alt="" className="prov-thumb checker" />
            <span>{a.label}</span>
            <select value={a.provenance} onChange={(e) => update((x) => ({ ...x, assets: x.assets.map((k) => (k.id === a.id ? { ...k, provenance: e.target.value as Provenance } : k)) }))}>
              {(Object.keys(PROV) as Provenance[]).map((k) => <option key={k} value={k}>{PROV[k]}</option>)}
            </select>
          </div>
        ))}
      </div>
      <div className="summary">
        <h3>내보내기 요약</h3>
        <p>{rule.label} · {rule.count}개 · {rule.format} · {rule.canvas} · 이미지당 {(rule.maxBytes / 1000).toLocaleString()} KB 이하 · 72 dpi · 투명 배경</p>
        <p>ZIP에는 <code>01.png</code>~<code>{String(rule.count).padStart(2, '0')}.png</code>만 들어가요. 원본·감정 시트·폰트 파일은 넣지 않아요.</p>
        <p className="hint">'규격 검사 통과'는 앱이 검사한 파일 조건만 뜻해요. 심사 결과는 카카오가 결정해요. 압축을 풀어 <a href="https://emoticonstudio.kakao.com/" target="_blank" rel="noreferrer">카카오 이모티콘 스튜디오</a>에서 직접 제안해 주세요.</p>
      </div>
      <StepFooter>
        <button className="primary" disabled={busy || locked} onClick={download}>{locked ? '🔒 출처 확인 후 ZIP 받기' : '검사 후 ZIP 다운로드'}</button>
        {zipMsg && <span role="status">{zipMsg}</span>}
      </StepFooter>
    </div>
  )
}
