import { RULESET } from '../rules'

const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('ko', { granularity: 'grapheme' }) : null

export function normalizeCaption(s: string): string {
  return s.normalize('NFC').trim()
}

export function graphemes(s: string): string[] {
  const n = normalizeCaption(s)
  if (!seg) return Array.from(n)
  return Array.from(seg.segment(n), (x) => x.segment)
}

const LETTER = /[\p{L}\p{N}\p{Extended_Pictographic}]/u

export function captionLength(s: string, mode: 'all' | 'lettersOnly' = RULESET.captionCountMode): number {
  const g = graphemes(s)
  return mode === 'all' ? g.length : g.filter((c) => LETTER.test(c)).length
}

export function captionOk(s: string): boolean {
  return captionLength(s) <= RULESET.captionMaxLength
}
