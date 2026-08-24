import type { MappedGrid } from '@wangdandan810012/bead-core'
import { drawBeadCellVisual } from '@/utils/beadRenderer'

const PREVIEW_MAX = 160

export async function createSourcePreview(path: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const max = Math.max(img.width, img.height)
      const scale = max > PREVIEW_MAX ? PREVIEW_MAX / max : 1
      const w = Math.round(img.width * scale)
      const h = Math.round(img.height * scale)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0, w, h)
      resolve(canvas.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => resolve('')
    img.src = path
  })
}

export async function renderGridThumbnail(
  grid: MappedGrid,
  maxSize = 96,
  beadStyle: 'square' | 'tube' = 'square',
): Promise<string> {
  const rows = grid.length
  const cols = grid[0]?.length ?? 0
  if (!rows || !cols) return ''

  const cell = Math.max(1, Math.floor(maxSize / Math.max(rows, cols)))
  const width = cols * cell
  const height = rows * cell

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cellData = grid[row][col]
      drawBeadCellVisual(ctx, {
        x: col * cell,
        y: row * cell,
        size: cell,
        fill: cellData.hex,
        isExternal: cellData.isExternal,
        beadStyle,
      })
    }
  }
  return canvas.toDataURL('image/png')
}

export function gridMeta(grid: MappedGrid) {
  const rows = grid.length
  const cols = grid[0]?.length ?? 0
  const colors = new Set<string>()
  let beads = 0
  for (const row of grid) {
    for (const cell of row) {
      if (cell.isExternal) continue
      beads++
      colors.add(cell.paletteId)
    }
  }
  return { rows, cols, beads, colorCount: colors.size }
}

export function renderGridFitBox(
  grid: MappedGrid,
  boxWidth: number,
  boxHeight: number,
  showGrid = false,
  beadStyle: 'square' | 'tube' = 'square',
): string {
  const rows = grid.length
  const cols = grid[0]?.length ?? 0
  if (!rows || !cols || boxWidth <= 0 || boxHeight <= 0) return ''

  const cell = Math.min(boxWidth / cols, boxHeight / rows)
  const drawW = cols * cell
  const drawH = rows * cell
  const ox = (boxWidth - drawW) / 2
  const oy = (boxHeight - drawH) / 2

  const canvas = document.createElement('canvas')
  canvas.width = boxWidth
  canvas.height = boxHeight
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, boxWidth, boxHeight)
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cellData = grid[row][col]
      const x = ox + col * cell
      const y = oy + row * cell
      drawBeadCellVisual(ctx, {
        x,
        y,
        size: cell,
        fill: cellData.hex,
        isExternal: cellData.isExternal,
        showGrid,
        beadStyle,
      })
    }
  }
  return canvas.toDataURL('image/png')
}
