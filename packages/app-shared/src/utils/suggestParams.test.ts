import { describe, expect, it } from 'vitest'
import {
  analyzeImageContent,
  buildSuggestedParams,
  buildSuggestedParamsForPrepImage,
  computePrepTargetDimensions,
  countDistinctColors,
  suggestMergeThreshold,
  suggestGridWidth,
} from './suggestParams.js'

function solidPixels(w: number, h: number, r: number, g: number, b: number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const o = i * 4
    pixels[o] = r
    pixels[o + 1] = g
    pixels[o + 2] = b
    pixels[o + 3] = 255
  }
  return pixels
}

function noisyPhoto(w: number, h: number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const n = ((x * 47 + y * 113) % 51) - 25
      pixels[i] = Math.max(0, Math.min(255, Math.round((x / w) * 255) + n))
      pixels[i + 1] = Math.max(0, Math.min(255, Math.round((y / h) * 255) + n))
      pixels[i + 2] = Math.max(0, Math.min(255, Math.round(((x + y) / (w + h)) * 255) + n))
      pixels[i + 3] = 255
    }
  }
  return pixels
}

function gradientPixels(w: number, h: number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      pixels[i] = Math.round((x / w) * 255)
      pixels[i + 1] = Math.round((y / h) * 255)
      pixels[i + 2] = Math.round(((x + y) / (w + h)) * 255)
      pixels[i + 3] = 255
    }
  }
  return pixels
}

function inkPortrait(w: number, h: number): Uint8ClampedArray {
  const pixels = solidPixels(w, h, 255, 224, 189)
  for (let x = 0; x < w; x++) {
    for (const y of [2, 3, h - 3, h - 4]) {
      const i = (y * w + x) * 4
      pixels[i] = 10
      pixels[i + 1] = 10
      pixels[i + 2] = 20
    }
  }
  for (let y = Math.floor(h * 0.42); y <= Math.floor(h * 0.42) + 1; y++) {
    for (let x = Math.floor(w * 0.28); x < Math.floor(w * 0.42); x++) {
      const i = (y * w + x) * 4
      pixels[i] = 10
      pixels[i + 1] = 10
      pixels[i + 2] = 20
    }
    for (let x = Math.floor(w * 0.58); x < Math.floor(w * 0.72); x++) {
      const i = (y * w + x) * 4
      pixels[i] = 10
      pixels[i + 1] = 10
      pixels[i + 2] = 20
    }
  }
  return pixels
}

describe('suggestParams', () => {
  it('detects photo-like noisy textures, not smooth gradients', () => {
    expect(analyzeImageContent(gradientPixels(128, 128), 128, 128).isPhotoLike).toBe(false)
    const hints = analyzeImageContent(noisyPhoto(128, 128), 128, 128)
    expect(hints.isPhotoLike).toBe(true)
    expect(suggestMergeThreshold(hints.variance, true)).toBe(0)
  })

  it('suggests max grid for photos when within limit', () => {
    const pixels = noisyPhoto(256, 256)
    const params = buildSuggestedParams(256, 256, pixels, 256)
    expect(params.mode).toBe('average')
    expect(params.mergeThreshold).toBe(0)
    expect(params.palettePresetId).toBe('pindou-full')
    expect(params.gridWidth).toBe(87)
    expect(params.photoOptimize.sharpen).toBe(true)
  })

  it('caps photo grid at craft board steps', () => {
    expect(suggestGridWidth(800, 600, 256, true)).toBe(87)
    expect(suggestGridWidth(400, 300, 256, true)).toBe(87)
    expect(suggestGridWidth(200, 200, 256, true)).toBe(87)
    expect(suggestGridWidth(80, 80, 256, false)).toBe(29)
    expect(suggestGridWidth(200, 200, 256, false)).toBe(58)
    expect(suggestGridWidth(200, 200, 256, false, true)).toBe(116)
  })

  it('suggests cartoon-friendly params for flat images', () => {
    const pixels = solidPixels(200, 200, 40, 180, 90)
    const params = buildSuggestedParams(200, 200, pixels, 256)
    expect(params.mode).toBe('dominant')
    expect(params.mergeThreshold).toBe(0)
    expect(params.gridWidth).toBe(58)
    expect(params.palettePresetId).toBe('pindou-96')
  })

  it('uses a finer grid for ink-line portraits so faces survive', () => {
    const pixels = inkPortrait(240, 240)
    const params = buildSuggestedParams(240, 240, pixels, 256)
    expect(params.mode).toBe('dominant')
    expect(params.mergeThreshold).toBe(0)
    expect(params.gridWidth).toBe(116)
  })

  it('suggests 1:1 grid for prep images based on pixel width', () => {
    const pixels = solidPixels(180, 140, 40, 180, 90)
    const params = buildSuggestedParamsForPrepImage(180, 140, pixels, 256)
    expect(params.gridWidth).toBe(116)
    expect(params.mode).toBe('dominant')
    expect(params.photoOptimize.sharpen).toBe(false)
  })

  it('suggests zero merge threshold for prep images with few colors', () => {
    const pixels = solidPixels(160, 120, 40, 180, 90)
    const params = buildSuggestedParamsForPrepImage(160, 120, pixels, 256, {
      gridWidth: 160,
      gridHeight: 120,
      colorCount: 8,
    })
    expect(params.mergeThreshold).toBe(0)
  })

  it('uses prep meta for grid and palette when provided', () => {
    const pixels = solidPixels(160, 120, 40, 180, 90)
    const params = buildSuggestedParamsForPrepImage(160, 120, pixels, 256, {
      gridWidth: 160,
      gridHeight: 120,
      colorCount: 42,
    })
    expect(params.gridWidth).toBe(116)
    expect(params.mergeThreshold).toBe(2)
    expect(params.palettePresetId).toBe('pindou-168')
  })

  it('computes prep target dimensions from source complexity', () => {
    const hints = analyzeImageContent(gradientPixels(800, 600), 800, 600)
    const target = computePrepTargetDimensions(800, 600, hints, 256)
    expect(target.width).toBeLessThanOrEqual(116)
    expect(target.height).toBeLessThanOrEqual(116)
  })

  it('counts distinct colors in flat images', () => {
    const pixels = solidPixels(32, 32, 255, 0, 0)
    expect(countDistinctColors(pixels, 32, 32)).toBe(1)
  })
})
