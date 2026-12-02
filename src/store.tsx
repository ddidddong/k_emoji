import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { get, set } from 'idb-keyval'
import type { Project } from './types'
import { RULESET } from './rules'
import { uid } from './lib/util'

export function newProject(): Project {
  return {
    version: 1, id: uid('prj'), name: '새 이모티콘', step: 'upload', captionsEnabled: true, type: null, ruleSetId: RULESET.id,
    assets: [], baseAssetId: null, analysis: null, point: null, life: null, sheet: null, cuts: [], storyboardConfirmed: false,
    provenanceChecked: false, createdAt: Date.now(), updatedAt: Date.now(),
  }
}

interface Ctx { p: Project; update: (fn: (p: Project) => Project) => void; replace: (p: Project) => void; saved: 'saving' | 'saved' | 'error' }
const C = createContext<Ctx | null>(null)
const KEY = 'emoticon-project-v1'

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [p, setP] = useState<Project | null>(null)
  const [saved, setSaved] = useState<Ctx['saved']>('saved')
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => {
    get(KEY).then((v) => setP((v as Project) ?? newProject())).catch(() => setP(newProject()))
  }, [])
  const persist = (np: Project) => {
    setSaved('saving')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      set(KEY, np).then(() => setSaved('saved')).catch(() => setSaved('error'))
    }, 400)
  }
  const update = useCallback((fn: (p: Project) => Project) => {
    setP((old) => {
      if (!old) return old
      const np = { ...fn(old), updatedAt: Date.now() }
      persist(np)
      return np
    })
  }, [])
  const replace = useCallback((np: Project) => { setP(np); persist(np) }, [])
  if (!p) return <div className="loading">불러오는 중…</div>
  return <C.Provider value={{ p, update, replace, saved }}>{children}</C.Provider>
}

export function useProject(): Ctx {
  const c = useContext(C)
  if (!c) throw new Error('no provider')
  return c
}
