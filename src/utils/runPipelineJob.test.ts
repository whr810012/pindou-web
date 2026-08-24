import { DEFAULT_IMAGE_ADJUST, DEFAULT_PHOTO_OPTIMIZE } from '@wangdandan810012/bead-core'
import { describe, expect, it } from 'vitest'
import { runPipelineJob } from './runPipelineJob'

describe('runPipelineJob', () => {
  it('falls back to the main thread and returns a grid', async () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255])
    const result = await runPipelineJob({
      pixels,
      width: 2,
      height: 1,
      flatTile: true,
      imageAdjust: { ...DEFAULT_IMAGE_ADJUST },
      photoOptimize: { ...DEFAULT_PHOTO_OPTIMIZE },
      options: {
        gridWidth: 2,
        mode: 'dominant',
        mergeThreshold: 0,
        maxColors: 0,
        backgroundPaletteIds: [],
        excludedPaletteIds: [],
        palette: [
          { id: 'red', hex: '#FF0000', codes: { MARD: 'R1', COCO: 'R1', MANMAN: 'R1', PANPAN: 'R1', MIXIAOWO: 'R1' } },
          { id: 'blue', hex: '#0000FF', codes: { MARD: 'B1', COCO: 'B1', MANMAN: 'B1', PANPAN: 'B1', MIXIAOWO: 'B1' } },
        ],
        flatTile: true,
      },
    })
    expect(result.width).toBe(2)
    expect(result.height).toBe(1)
    expect(result.grid[0]?.[0]?.paletteId).toBe('red')
    expect(result.grid[0]?.[1]?.paletteId).toBe('blue')
  })
})
