import { describe, expect, it } from 'vitest'
import { computeBlockiness, resolveImportMode, suggestImportMode } from './suggestImportMode.js'

function solid(w: number, h: number, r: number, g: number, b: number): Uint8ClampedArray {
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

function gradient(w: number, h: number): Uint8ClampedArray {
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

function stripes(w: number, h: number, n: number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const band = Math.floor((x / w) * n)
      const i = (y * w + x) * 4
      // 相邻条带亮度接近，避免被当成照片；5bit 分桶仍能分成多种颜色
      pixels[i] = 16 + band * 8
      pixels[i + 1] = 96
      pixels[i + 2] = 160
      pixels[i + 3] = 255
    }
  }
  return pixels
}

function checker(w: number, h: number, cell: number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const on = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0
      pixels[i] = on ? 20 : 220
      pixels[i + 1] = on ? 20 : 40
      pixels[i + 2] = on ? 20 : 40
      pixels[i + 3] = 255
    }
  }
  return pixels
}

describe('suggestImportMode', () => {
  it('recommends bead-prep for noisy photo-like images', () => {
    const pixels = new Uint8ClampedArray(160 * 160 * 4)
    for (let y = 0; y < 160; y++) {
      for (let x = 0; x < 160; x++) {
        const i = (y * 160 + x) * 4
        const n = ((x * 47 + y * 113) % 51) - 25
        pixels[i] = Math.max(0, Math.min(255, Math.round((x / 160) * 255) + n))
        pixels[i + 1] = Math.max(0, Math.min(255, Math.round((y / 160) * 255) + n))
        pixels[i + 2] = Math.max(0, Math.min(255, Math.round(((x + y) / 320) * 255) + n))
        pixels[i + 3] = 255
      }
    }
    const suggestion = suggestImportMode(160, 160, pixels)
    expect(suggestion.mode).toBe('bead-prep')
    expect(suggestion.group).toBe('simplify')
    expect(suggestion.simplifyMode).toBe('bead-prep')
    expect(suggestion.directMode).toBe('direct')
  })

  it('recommends direct for smooth gradients, not bead-prep', () => {
    const pixels = gradient(160, 160)
    expect(suggestImportMode(160, 160, pixels).mode).toBe('direct')
  })

  it('recommends direct for simple flat cartoons', () => {
    const pixels = solid(200, 200, 40, 180, 90)
    expect(suggestImportMode(200, 200, pixels).mode).toBe('direct')
    expect(suggestImportMode(200, 200, pixels).group).toBe('direct')
    expect(suggestImportMode(200, 200, pixels).simplifyMode).toBe('pixel-art')
  })

  it('recommends direct for large two-color graphics, not flat-tile', () => {
    const pixels = checker(240, 240, 120)
    expect(suggestImportMode(240, 240, pixels).mode).toBe('direct')
  })

  it('recommends direct for mid-color non-photo graphics', () => {
    const pixels = stripes(300, 300, 24)
    expect(suggestImportMode(300, 300, pixels).mode).toBe('direct')
  })

  it('recommends flat-tile for small blocky pixel sources', () => {
    const pixels = checker(64, 64, 4)
    expect(computeBlockiness(pixels, 64, 64)).toBeGreaterThan(0.4)
    expect(suggestImportMode(64, 64, pixels).mode).toBe('flat-tile')
    expect(suggestImportMode(64, 64, pixels).group).toBe('direct')
    expect(suggestImportMode(64, 64, pixels).directMode).toBe('flat-tile')
  })

  it('resolves merged groups to the matching concrete mode', () => {
    const cartoon = suggestImportMode(200, 200, solid(200, 200, 40, 180, 90))
    expect(resolveImportMode('direct', cartoon)).toBe('direct')
    expect(resolveImportMode('simplify', cartoon)).toBe('pixel-art')

    const pixel = checker(64, 64, 4)
    const tiled = suggestImportMode(64, 64, pixel)
    expect(resolveImportMode('direct', tiled)).toBe('flat-tile')
  })
})
