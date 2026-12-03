import type { Cut } from '../types'
import { sceneFor } from './scenario'

/** 기획(자세·구도·시점·효과)이 바뀌면 장면 기본값을 다시 잡되, 대사 스타일과 가져온 레이어는 유지 */
export function replan(cut: Cut, patch: Partial<Cut>): Cut {
  const next = { ...cut, ...patch }
  const base = sceneFor(next.pose, next.composition, next.view)
  return {
    ...next,
    scene: { ...base, face: cut.scene.face, blush: cut.scene.blush, arms: cut.scene.arms, prop: cut.scene.prop, bg: cut.scene.bg, effects: next.effects, caption: cut.scene.caption, replaceAssetId: cut.scene.replaceAssetId, overlayAssetId: cut.scene.overlayAssetId, overlay: cut.scene.overlay },
    approved: false,
  }
}
