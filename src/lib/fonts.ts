import regular from 'pretendard/dist/web/static/woff2/Pretendard-Regular.woff2?url'
import bold from 'pretendard/dist/web/static/woff2/Pretendard-Bold.woff2?url'
import black from 'pretendard/dist/web/static/woff2/Pretendard-Black.woff2?url'

/** 허용 폰트 목록 (PRD FR-07). 라이선스 원문을 확인한 폰트만 등록한다. */
export const FONT_LICENSES = [
  {
    id: 'pretendard', family: 'Pretendard', version: '1.3.9', license: 'SIL Open Font License 1.1',
    sourceUrl: 'https://noonnu.cc/font_page/694', originalLicenseUrl: 'https://github.com/orioncactus/pretendard/blob/main/LICENSE',
    checkedAt: '2026-12-02', allowedUses: { emoticonImage: true, webEmbed: true, modify: true }, status: 'allowed',
  },
]

let loaded: Promise<boolean> | null = null
export function loadFonts(): Promise<boolean> {
  if (loaded) return loaded
  loaded = (async () => {
    const faces = [new FontFace('Pretendard', `url(${regular})`, { weight: '400' }), new FontFace('Pretendard', `url(${bold})`, { weight: '700' }), new FontFace('Pretendard', `url(${black})`, { weight: '900' })]
    const res = await Promise.all(faces.map((f) => f.load().then((ff) => { document.fonts.add(ff); return true }).catch(() => false)))
    return res.every(Boolean)
  })()
  return loaded
}
