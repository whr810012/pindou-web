import { describe, expect, it } from 'vitest'
import { deserializeSourcePixels, serializeSourcePixels } from './sourcePixelsRecord.js'

describe('sourcePixelsRecord', () => {
  it('round-trips pixels without sharing the original buffer', () => {
    const pixels = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255])
    const serialized = serializeSourcePixels(2, 1, pixels)
    pixels[0] = 99
    const restored = deserializeSourcePixels(serialized)
    expect(restored.width).toBe(2)
    expect(restored.height).toBe(1)
    expect(Array.from(restored.pixels)).toEqual([10, 20, 30, 255, 40, 50, 60, 255])
  })

  it('rejects mismatched buffers', () => {
    expect(() => serializeSourcePixels(2, 2, new Uint8ClampedArray(4))).toThrow()
    expect(() =>
      deserializeSourcePixels({ width: 2, height: 2, buffer: new ArrayBuffer(4) }),
    ).toThrow()
  })
})
