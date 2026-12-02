import { describe, expect, it } from 'vitest'
import { quantizeRgbGrid, snapPixelsToBlueprint } from './snapAiBlueprint'

function solidRect(
  width: number,
  height: number,
  fill: (x: number, y: number) => [number, number, number],
): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = fill(x, y)
      const i = (y * width + x) * 4
      pixels[i] = r
      pixels[i + 1] = g
      pixels[i + 2] = b
      pixels[i + 3] = 255
    }
  }
  return pixels
}

describe('snapPixelsToBlueprint', () => {
  it('snaps a two-tone image to target grid and color cap', () => {
    const src = solidRect(64, 64, (x) => (x < 32 ? [255, 0, 0] : [0, 0, 255]))
    const result = snapPixelsToBlueprint(src, 64, 64, 16, 6)
    expect(result.gridWidth).toBe(16)
    expect(result.gridHeight).toBe(16)
    expect(result.width).toBe(16)
    expect(result.height).toBe(16)
    expect(result.colorCount).toBeLessThanOrEqual(6)
    expect(result.colorCount).toBeGreaterThanOrEqual(2)
  })

  it('preserves aspect for non-square sources', () => {
    const src = solidRect(80, 40, () => [10, 20, 30])
    const result = snapPixelsToBlueprint(src, 80, 40, 32, 8)
    expect(Math.max(result.gridWidth, result.gridHeight)).toBe(32)
    expect(result.gridWidth).toBe(32)
    expect(result.gridHeight).toBe(16)
    expect(result.colorCount).toBe(1)
  })
})

describe('quantizeRgbGrid', () => {
  it('reduces many near colors under the cap', () => {
    const cells: Array<[number, number, number]> = []
    for (let i = 0; i < 20; i++) {
      cells.push([i * 12, 40, 80])
    }
    const { mapped, colorCount } = quantizeRgbGrid(cells, 4)
    expect(colorCount).toBeLessThanOrEqual(4)
    expect(mapped).toHaveLength(20)
  })
})
