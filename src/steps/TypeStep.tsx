import { useProject } from '../store'
import { TYPE_RULES } from '../rules'
import type { EmoticonType } from '../types'

export function TypeStep() {
  const { p, update } = useProject()
  const choose = (t: EmoticonType) => update((x) => ({ ...x, type: t, step: 'sheet', sheet: x.type !== t && x.sheet ? null : x.sheet, cuts: x.type !== t ? [] : x.cuts }))
  return (
    <div className="step">
      <h2>5. 유형 선택</h2>
      <div className="type-cards">
        {Object.values(TYPE_RULES).map((r) => (
          <button key={r.key} className={`type-card ${p.type === r.key ? 'on' : ''}`} disabled={!r.available} onClick={() => choose(r.key)}>
            <h3>{r.label}</h3>
            <dl>
              <dt>이미지 수</dt><dd>{r.count}개</dd>
              <dt>캔버스</dt><dd>{r.canvas}</dd>
              <dt>형식</dt><dd>{r.format}</dd>
              <dt>이미지당 용량</dt><dd>{(r.maxBytes / 1000).toLocaleString()} KB 이하</dd>
              <dt>최소 모션</dt><dd>{r.minMotion ? `움직이는 WebP ${r.minMotion}개` : '없음'}</dd>
              <dt>Animator 작업</dt><dd>{r.animator ? '필요 (Kakao WebP Animator)' : '필요 없음'}</dd>
            </dl>
            {!r.available && <span className="badge">다음 단계에서 지원</span>}
          </button>
        ))}
      </div>
      <p className="hint">카카오 이모티콘 스튜디오 공개 가이드(2026-12-02 확인) 기준이에요. 용량은 1 KB = 1,000바이트로 보수적으로 계산해요.</p>
    </div>
  )
}
