import { describe, expect, it } from 'vitest'
import { resolveBackgroundPaletteIds } from './backgroundPalette.js'
import type { PaletteEntry } from '@wangdandan810012/bead-core'

const codes = { MARD: '', COCO: '', MANMAN: '', PANPAN: '', MIXIAOWO: '' }

function entry(id: string, hex: string): PaletteEntry {
  return { id, hex, codes }
}

describe('resolveBackgroundPaletteIds', () => {
  it('picks an exact white when present', () => {
    expect(resolveBackgroundPaletteIds([entry('dark', '#111111'), entry('white', '#FFFFFF')])).toEqual([
      'white',
    ])
  })

  it('falls back to the lightest custom color, not the darkest', () => {
    expect(
      resolveBackgroundPaletteIds([entry('navy', '#102040'), entry('cream', '#F2E6C9')]),
    ).toEqual(['cream'])
  })
})
