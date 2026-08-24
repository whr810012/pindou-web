import type { ImageAdjust, PhotoOptimize, PixelationMode } from '@wangdandan810012/bead-core'
import {
  DEFAULT_IMAGE_ADJUST,
  DEFAULT_PHOTO_OPTIMIZE,
  analyzeImageContent,
  countDistinctColors,
  computePrepTargetDimensions,
  isDetailSensitiveCartoon,
  suggestPrepColorCount,
  suggestGridWidthForPrepImage,
  suggestPrepMergeThreshold,
  suggestCraftGridWidth,
  clampSuggestGridWidth,
  type ImageContentHints,
  type PrepTargetDimensions,
} from '@wangdandan810012/bead-core'

export type { ImageContentHints, PrepTargetDimensions }

export {
  analyzeImageContent,
  countDistinctColors,
  computePrepTargetDimensions,
  isDetailSensitiveCartoon,
  suggestPrepColorCount,
  suggestGridWidthForPrepImage,
  suggestPrepMergeThreshold,
  suggestCraftGridWidth,
  clampSuggestGridWidth,
}

/**
 * 按 29 拼板分档：小图 29、一般卡通 58、照片 87、线稿/五官 116。
 * 不超过自动建议上限；滑条仍可由 UI 放到 maxGrid。
 */
export function suggestGridWidth(
  imgWidth: number,
  imgHeight: number,
  maxGrid: number,
  isPhotoLike = true,
  detailSensitive = false,
): number {
  return suggestCraftGridWidth(imgWidth, imgHeight, maxGrid, isPhotoLike, detailSensitive)
}

export function suggestModeForImage(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): PixelationMode {
  return analyzeImageContent(pixels, width, height).isPhotoLike ? 'average' : 'dominant'
}

export function suggestMergeThreshold(
  _variance: number,
  _isPhotoLike = false,
  _detailSensitive = false,
): number {
  // 相似色合并会把眼睛、腮红吃进肤色，默认关闭；用户仍可在参数里手动打开。
  return 0
}

export function suggestPalettePresetId(variance: number, isPhotoLike: boolean): string {
  if (isPhotoLike) return 'pindou-full'
  if (variance > 60) return 'pindou-168'
  return 'pindou-96'
}

export function suggestImageAdjust(isPhotoLike: boolean): ImageAdjust {
  if (!isPhotoLike) return { ...DEFAULT_IMAGE_ADJUST }
  return { brightness: 0, contrast: 12, saturation: 0 }
}

export function suggestPhotoOptimize(isPhotoLike: boolean): PhotoOptimize {
  if (!isPhotoLike) return { ...DEFAULT_PHOTO_OPTIMIZE }
  return { denoise: false, sharpen: true }
}

export interface SuggestedProjectParams {
  gridWidth: number
  mode: PixelationMode
  mergeThreshold: number
  maxColors: number
  palettePresetId: string
  imageAdjust: ImageAdjust
  photoOptimize: PhotoOptimize
  flatTile?: boolean
}

export interface PrepImageMeta {
  gridWidth: number
  gridHeight: number
  colorCount?: number
}

export function buildSuggestedParams(
  width: number,
  height: number,
  pixels: Uint8ClampedArray,
  maxGrid: number,
): SuggestedProjectParams {
  const hints = analyzeImageContent(pixels, width, height)
  const detailSensitive = isDetailSensitiveCartoon(pixels, width, height, hints)
  return {
    gridWidth: suggestGridWidth(width, height, maxGrid, hints.isPhotoLike, detailSensitive),
    mode: hints.isPhotoLike ? 'average' : 'dominant',
    mergeThreshold: suggestMergeThreshold(hints.variance, hints.isPhotoLike, detailSensitive),
    maxColors: 0,
    palettePresetId: suggestPalettePresetId(hints.variance, hints.isPhotoLike),
    imageAdjust: suggestImageAdjust(hints.isPhotoLike),
    photoOptimize: suggestPhotoOptimize(hints.isPhotoLike),
    flatTile: false,
  }
}

/** 原图平铺：1 源像素尽量对应 1 格，不做预处理与区域合并 */
export function buildSuggestedParamsForFlatTile(
  width: number,
  height: number,
  maxGrid: number,
): SuggestedProjectParams {
  return {
    gridWidth: clampSuggestGridWidth(width, maxGrid),
    mode: 'average',
    mergeThreshold: 0,
    maxColors: 0,
    palettePresetId: 'pindou-full',
    imageAdjust: { ...DEFAULT_IMAGE_ADJUST },
    photoOptimize: { ...DEFAULT_PHOTO_OPTIMIZE },
    flatTile: true,
  }
}

export function suggestPrepPalettePresetId(colorCount: number): string {
  if (colorCount > 100) return 'pindou-full'
  if (colorCount > 64) return 'pindou-168'
  if (colorCount > 36) return 'pindou-168'
  return 'pindou-96'
}

/** 由拼豆专用图生成图纸时的参数建议 */
export function buildSuggestedParamsForPrepImage(
  width: number,
  height: number,
  pixels: Uint8ClampedArray,
  maxGrid: number,
  meta?: PrepImageMeta,
): SuggestedProjectParams {
  const distinctColors = meta?.colorCount ?? countDistinctColors(pixels, width, height)
  const hints = analyzeImageContent(pixels, width, height)
  const gridWidth = clampSuggestGridWidth(
    meta?.gridWidth ?? suggestGridWidthForPrepImage(width, height, maxGrid),
    maxGrid,
  )

  return {
    gridWidth,
    mode: 'dominant',
    mergeThreshold: suggestPrepMergeThreshold(distinctColors, hints.variance),
    maxColors: 0,
    palettePresetId: suggestPrepPalettePresetId(distinctColors),
    imageAdjust: { ...DEFAULT_IMAGE_ADJUST },
    photoOptimize: { ...DEFAULT_PHOTO_OPTIMIZE },
    flatTile: false,
  }
}
