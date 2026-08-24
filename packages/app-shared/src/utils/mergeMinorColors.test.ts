import { describe, expect, it } from 'vitest'
import { countMinorColors, planMinorColorMerges } from './mergeMinorColors.js'

describe('planMinorColorMerges', () => {
  it('merges rare colors into the similar keeper with the highest count', () => {
    const plans = planMinorColorMerges(
      [
        { paletteId: 'rare-red', hex: '#FF1111', count: 2 },
        { paletteId: 'mid-red', hex: '#FF0000', count: 12 },
        { paletteId: 'main-red', hex: '#EE0000', count: 80 },
        { paletteId: 'blue', hex: '#0000FF', count: 200 },
      ],
      2,
    )

    expect(plans).toEqual([
      { fromId: 'rare-red', toId: 'main-red', toHex: '#EE0000' },
    ])
  })

  it('falls back to the nearest keeper when nothing is similar', () => {
    const plans = planMinorColorMerges(
      [
        { paletteId: 'rare-blue', hex: '#80B0FF', count: 1 },
        { paletteId: 'blue', hex: '#6090FF', count: 20 },
        { paletteId: 'red', hex: '#FF6060', count: 100 },
      ],
      2,
      0,
    )

    expect(plans).toEqual([
      { fromId: 'rare-blue', toId: 'blue', toHex: '#6090FF' },
    ])
  })

  it('does not merge into another rare color', () => {
    const plans = planMinorColorMerges(
      [
        { paletteId: 'a', hex: '#FF1010', count: 1 },
        { paletteId: 'b', hex: '#FF2020', count: 2 },
        { paletteId: 'main', hex: '#E01010', count: 40 },
      ],
      2,
    )

    expect(plans.map((item) => item.fromId).sort()).toEqual(['a', 'b'])
    expect(plans.every((item) => item.toId === 'main')).toBe(true)
  })

  it('returns empty when every color is below the threshold', () => {
    expect(
      planMinorColorMerges(
        [
          { paletteId: 'a', hex: '#FF0000', count: 1 },
          { paletteId: 'b', hex: '#00FF00', count: 2 },
        ],
        2,
      ),
    ).toEqual([])
  })
})

describe('countMinorColors', () => {
  it('counts colors at or below the threshold', () => {
    expect(
      countMinorColors(
        [
          { paletteId: 'a', hex: '#111111', count: 1 },
          { paletteId: 'b', hex: '#222222', count: 2 },
          { paletteId: 'c', hex: '#333333', count: 8 },
        ],
        2,
      ),
    ).toBe(2)
  })
})
