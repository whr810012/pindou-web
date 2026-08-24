import { analyzeImageContent } from '@wangdandan810012/bead-core'

export type ImportMode = 'direct' | 'bead-prep' | 'pixel-art' | 'flat-tile'
export type ImportModeGroup = 'direct' | 'simplify'

export interface ImportModeSuggestion {
  mode: ImportMode
  group: ImportModeGroup
  /** 直接出图组：插画智能取样 / 像素稿平铺 */
  directMode: 'direct' | 'flat-tile'
  /** 先简化组：照片大色块 / 硬边像素风 */
  simplifyMode: 'bead-prep' | 'pixel-art'
  kind: 'photo' | 'cartoon' | 'pixel-source' | 'graphic'
  reason: string
}

const MODE_REASON: Record<ImportMode, string> = {
  'bead-prep': '这张更像普通照片，建议先简化再生成。',
  direct: '若追求图片还原度，建议直接生成图纸。',
  'pixel-art': '这张不是拼豆原图，建议先简化再生成。',
  'flat-tile': '这张很像拼豆原图，建议直接生成图纸。',
}

export function importModeGroup(mode: ImportMode): ImportModeGroup {
  return mode === 'direct' || mode === 'flat-tile' ? 'direct' : 'simplify'
}

export function resolveImportMode(
  group: ImportModeGroup,
  suggestion: ImportModeSuggestion,
): ImportMode {
  return group === 'direct' ? suggestion.directMode : suggestion.simplifyMode
}

function luminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b
}

/** 2×2 同色块占比：像素稿通常很高，抗锯齿照片/插画较低 */
export function computeBlockiness(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): number {
  if (width < 2 || height < 2) return 1
  const step = Math.max(1, Math.floor(Math.min(width, height) / 48))
  let uniform = 0
  let total = 0
  for (let y = 0; y < height - 1; y += step) {
    for (let x = 0; x < width - 1; x += step) {
      const i0 = (y * width + x) * 4
      const i1 = (y * width + x + 1) * 4
      const i2 = ((y + 1) * width + x) * 4
      const i3 = ((y + 1) * width + x + 1) * 4
      if (pixels[i0 + 3] < 128) continue
      const l0 = luminance(pixels[i0], pixels[i0 + 1], pixels[i0 + 2])
      const l1 = luminance(pixels[i1], pixels[i1 + 1], pixels[i1 + 2])
      const l2 = luminance(pixels[i2], pixels[i2 + 1], pixels[i2 + 2])
      const l3 = luminance(pixels[i3], pixels[i3 + 1], pixels[i3 + 2])
      const spread = Math.max(l0, l1, l2, l3) - Math.min(l0, l1, l2, l3)
      if (spread <= 8) uniform++
      total++
    }
  }
  return total > 0 ? uniform / total : 0
}

/** 采样统计近似色数，避免大图全像素扫描卡住 UI */
export function countSampledColors(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  bits = 5,
): number {
  const shift = 8 - bits
  const seen = new Set<string>()
  const step = Math.max(1, Math.floor(Math.min(width, height) / 128))
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4
      if (pixels[i + 3] < 128) continue
      seen.add(`${pixels[i] >> shift},${pixels[i + 1] >> shift},${pixels[i + 2] >> shift}`)
    }
  }
  return seen.size
}

export function suggestImportMode(
  width: number,
  height: number,
  pixels: Uint8ClampedArray,
): ImportModeSuggestion {
  const hints = analyzeImageContent(pixels, width, height)
  const colors = countSampledColors(pixels, width, height)
  const minEdge = Math.min(width, height)
  const blockiness = computeBlockiness(pixels, width, height)

  const alreadyPixel =
    colors >= 2 &&
    colors <= 64 &&
    blockiness >= 0.42 &&
    (minEdge <= 96 || (minEdge <= 256 && colors >= 8 && blockiness >= 0.5))

  const directMode: 'direct' | 'flat-tile' = alreadyPixel ? 'flat-tile' : 'direct'
  const simplifyMode: 'bead-prep' | 'pixel-art' = hints.isPhotoLike ? 'bead-prep' : 'pixel-art'

  let mode: ImportMode
  let kind: ImportModeSuggestion['kind']
  if (alreadyPixel) {
    mode = 'flat-tile'
    kind = 'pixel-source'
  } else if (!hints.isPhotoLike) {
    if (colors <= 64 && blockiness < 0.28 && minEdge > 256) {
      mode = 'pixel-art'
      kind = 'graphic'
    } else {
      mode = 'direct'
      kind = 'cartoon'
    }
  } else {
    mode = 'bead-prep'
    kind = 'photo'
  }

  return {
    mode,
    group: importModeGroup(mode),
    directMode,
    simplifyMode,
    kind,
    reason: MODE_REASON[mode],
  }
}
