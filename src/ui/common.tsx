import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Cut, FieldOrigin, Project } from '../types'
import { ensureProjectImages, renderCut } from '../lib/render'
import { captionLength } from '../lib/caption'
import { RULESET } from '../rules'

export function CutCanvas({ p, cut, size = 120, guide = false, bg = 'check', onPointer }: { p: Project; cut: Cut; size?: number; guide?: boolean; bg?: 'check' | 'light' | 'dark'; onPointer?: (e: React.PointerEvent<HTMLCanvasElement>) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => { ensureProjectImages(p).then(() => document.fonts.ready).then(() => setTick((t) => t + 1)) }, [p.assets, p.point?.brushDataUrl])
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const out = renderCut(p, cut, { captionsOn: p.captionsEnabled, guide }, Math.round(size * dpr))
    c.width = out.width; c.height = out.height
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.drawImage(out, 0, 0)
  }, [p, cut, size, guide, tick])
  return <canvas ref={ref} className={`cut-canvas bg-${bg}`} style={{ width: size, height: size }} onPointerDown={onPointer} onPointerMove={onPointer} />
}

export function OriginBadge({ o }: { o: FieldOrigin | null }) {
  if (!o) return null
  const t = o === 'auto' ? '자동 생성' : o === 'edited' ? '직접 수정' : '직접 입력'
  return <span className={`badge badge-${o}`}>{t}</span>
}

export function CaptionCounter({ text }: { text: string }) {
  const n = captionLength(text)
  const over = n > RULESET.captionMaxLength
  return <span className={`counter ${over ? 'over' : ''}`} aria-live="polite">{n}/{RULESET.captionMaxLength}{over ? ' · 초과' : ''}</span>
}

export function TriToggle({ value, onChange, label }: { value: boolean | null; onChange: (v: boolean | null) => void; label?: string }) {
  return (
    <div className="tri" role="group" aria-label={label ?? '대사 표시'}>
      <button className={value === null ? 'on' : ''} onClick={() => onChange(null)}>세트 따름</button>
      <button className={value === true ? 'on' : ''} onClick={() => onChange(true)}>대사 켜기</button>
      <button className={value === false ? 'on' : ''} onClick={() => onChange(false)}>대사 끄기</button>
    </div>
  )
}

export function StepFooter({ children }: { children: ReactNode }) {
  return <div className="step-footer">{children}</div>
}

export function Pill({ children }: { children: ReactNode }) {
  return <div className="pill-title">{children}</div>
}
