import { describe, expect, it } from 'vitest'
import { SourceImageStore } from './sourceImageStore'

describe('SourceImageStore', () => {
  it('round-trips pixels when IndexedDB is unavailable', async () => {
    const id = `mem_${Date.now()}`
    const pixels = new Uint8ClampedArray([12, 34, 56, 255, 78, 90, 12, 255])
    await SourceImageStore.put(id, 2, 1, pixels)
    const loaded = await SourceImageStore.get(id)
    expect(loaded?.width).toBe(2)
    expect(loaded?.height).toBe(1)
    expect(Array.from(loaded?.pixels ?? [])).toEqual([12, 34, 56, 255, 78, 90, 12, 255])

    const copyId = `${id}_copy`
    await SourceImageStore.copy(id, copyId)
    const copied = await SourceImageStore.get(copyId)
    expect(Array.from(copied?.pixels ?? [])).toEqual([12, 34, 56, 255, 78, 90, 12, 255])

    await SourceImageStore.remove(id)
    await SourceImageStore.remove(copyId)
    expect(await SourceImageStore.get(id)).toBeNull()
  })
})
