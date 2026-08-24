import { describe, expect, it } from 'vitest'
import type { MappedGrid } from '@wangdandan810012/bead-core'
import { applyColorRemaps, replaceColorInGrid } from './pipeline.js'

const palette = [
  { id: 'a', hex: '#111111' },
  { id: 'b', hex: '#222222' },
  { id: 'c', hex: '#333333' },
]

function gridOf(ids: string[]): MappedGrid {
  return [
    ids.map((id) => ({
      paletteId: id,
      hex: palette.find((entry) => entry.id === id)?.hex ?? '#000000',
    })),
  ]
}

describe('applyColorRemaps', () => {
  it('replaces matching cells and keeps others', () => {
    const next = replaceColorInGrid(gridOf(['a', 'b']), 'a', 'c', '#333333')
    expect(next[0]?.map((cell) => cell.paletteId)).toEqual(['c', 'b'])
    expect(next[0]?.[0]?.hex).toBe('#333333')
  })

  it('applies remaps in order so later targets keep working after grid width rebuilds', () => {
    const next = applyColorRemaps(
      gridOf(['a', 'b']),
      [
        { fromId: 'a', toId: 'b' },
        { fromId: 'b', toId: 'c' },
      ],
      palette,
    )
    expect(next[0]?.map((cell) => cell.paletteId)).toEqual(['c', 'c'])
  })

  it('skips unknown targets', () => {
    const next = applyColorRemaps(gridOf(['a']), [{ fromId: 'a', toId: 'missing' }], palette)
    expect(next[0]?.[0]?.paletteId).toBe('a')
  })
})
