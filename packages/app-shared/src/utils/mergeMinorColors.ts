import { colorDistance, hexToRgb } from '@wangdandan810012/bead-core'

export interface MinorColorMergePlan {
  fromId: string
  toId: string
  toHex: string
}

export const DEFAULT_MINOR_MERGE_MAX = 2
/** CIEDE2000：同色系拼豆大约在此范围内，超出则退化为最近主色 */
export const DEFAULT_SIMILAR_DELTA_E = 18

type ColorCount = {
  paletteId: string
  hex: string
  count: number
}

function clampMaxCount(maxCount: number): number {
  if (!Number.isFinite(maxCount)) return 0
  return Math.max(0, Math.floor(maxCount))
}

export function countMinorColors(stats: ColorCount[], maxCount: number): number {
  const limit = clampMaxCount(maxCount)
  if (limit <= 0) return 0
  return stats.filter((item) => item.count > 0 && item.count <= limit).length
}

/**
 * 将用量不超过 maxCount 的颜色并入「相近且数量最多」的主色。
 * 主色只从用量高于阈值的颜色里选；没有足够近的色时并入最近主色。
 */
export function planMinorColorMerges(
  stats: ColorCount[],
  maxCount: number,
  similarDeltaE = DEFAULT_SIMILAR_DELTA_E,
): MinorColorMergePlan[] {
  const limit = clampMaxCount(maxCount)
  if (limit <= 0) return []

  const keepers: Array<ColorCount & { rgb: NonNullable<ReturnType<typeof hexToRgb>> }> = []
  const minors: Array<ColorCount & { rgb: NonNullable<ReturnType<typeof hexToRgb>> }> = []

  for (const item of stats) {
    if (item.count <= 0) continue
    const rgb = hexToRgb(item.hex)
    if (!rgb) continue
    const next = { ...item, rgb }
    if (item.count <= limit) minors.push(next)
    else keepers.push(next)
  }

  if (!minors.length || !keepers.length) return []

  const plans: MinorColorMergePlan[] = []
  for (const minor of minors) {
    const ranked = keepers.map((keeper) => ({
      keeper,
      dist: colorDistance(minor.rgb, keeper.rgb),
    }))
    const similar = ranked.filter((item) => item.dist <= similarDeltaE)
    const target = similar.length
      ? similar.sort((a, b) => b.keeper.count - a.keeper.count || a.dist - b.dist)[0]?.keeper
      : ranked.sort((a, b) => a.dist - b.dist || b.keeper.count - a.keeper.count)[0]?.keeper
    if (!target) continue
    plans.push({
      fromId: minor.paletteId,
      toId: target.paletteId,
      toHex: target.hex,
    })
  }
  return plans
}
