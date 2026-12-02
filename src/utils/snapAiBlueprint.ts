/**
 * AI 拼豆图纸本地后处理：
 * 1) 将生图重采样到目标网格（长边 = gridSize，短边等比，白底留白）
 * 2) 每格取区域均色
 * 3) 先按簇数量化到 ≤ maxColors，再交给流水线做色卡映射（flatTile）
 */

export interface SnapAiBlueprintOptions {
  gridSize?: number
  maxColors?: number
}

export interface SnapAiBlueprintResult {
  dataUrl: string
  pixels: Uint8ClampedArray
  width: number
  height: number
  gridWidth: number
  gridHeight: number
  colorCount: number
}

type Rgb = [number, number, number]

function loadImage(path: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('无法读取 AI 结果图'))
    img.src = path
  })
}

function colorDist(a: Rgb, b: Rgb): number {
  const dr = a[0] - b[0]
  const dg = a[1] - b[1]
  const db = a[2] - b[2]
  return dr * dr + dg * dg + db * db
}

function averageRegion(
  pixels: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Rgb {
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  const left = Math.max(0, Math.floor(x0))
  const top = Math.max(0, Math.floor(y0))
  const right = Math.min(srcW, Math.ceil(x1))
  const bottom = Math.min(srcH, Math.ceil(y1))
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const i = (y * srcW + x) * 4
      r += pixels[i]
      g += pixels[i + 1]
      b += pixels[i + 2]
      n++
    }
  }
  if (!n) return [255, 255, 255]
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)]
}

/** 贪心合并最近色，直到 palette ≤ maxColors */
export function quantizeRgbGrid(cells: Rgb[], maxColors: number): { mapped: Rgb[]; colorCount: number } {
  const limit = Math.max(1, Math.floor(maxColors))
  const uniq: Rgb[] = []
  const key = (c: Rgb) => `${c[0]},${c[1]},${c[2]}`
  const seen = new Set<string>()
  for (const c of cells) {
    const k = key(c)
    if (!seen.has(k)) {
      seen.add(k)
      uniq.push([c[0], c[1], c[2]])
    }
  }

  while (uniq.length > limit) {
    let bestI = 0
    let bestJ = 1
    let bestD = Infinity
    for (let i = 0; i < uniq.length; i++) {
      for (let j = i + 1; j < uniq.length; j++) {
        const d = colorDist(uniq[i], uniq[j])
        if (d < bestD) {
          bestD = d
          bestI = i
          bestJ = j
        }
      }
    }
    const a = uniq[bestI]
    const b = uniq[bestJ]
    const merged: Rgb = [
      Math.round((a[0] + b[0]) / 2),
      Math.round((a[1] + b[1]) / 2),
      Math.round((a[2] + b[2]) / 2),
    ]
    uniq.splice(bestJ, 1)
    uniq.splice(bestI, 1)
    uniq.push(merged)
  }

  const mapped = cells.map((c) => {
    let best = uniq[0]
    let bestD = Infinity
    for (const p of uniq) {
      const d = colorDist(c, p)
      if (d < bestD) {
        bestD = d
        best = p
      }
    }
    return [best[0], best[1], best[2]] as Rgb
  })

  return { mapped, colorCount: uniq.length }
}

/**
 * 纯像素路径：便于单测。
 * 长边对齐 gridSize，短边等比；输出宽高即格数（一像素一豆）。
 */
export function snapPixelsToBlueprint(
  source: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  gridSize: number,
  maxColors: number,
): Omit<SnapAiBlueprintResult, 'dataUrl'> {
  const size = Math.max(1, Math.floor(gridSize))
  const scale = size / Math.max(srcW, srcH)
  const gridWidth = Math.max(1, Math.round(srcW * scale))
  const gridHeight = Math.max(1, Math.round(srcH * scale))

  const cells: Rgb[] = []
  for (let gy = 0; gy < gridHeight; gy++) {
    for (let gx = 0; gx < gridWidth; gx++) {
      const x0 = (gx / gridWidth) * srcW
      const x1 = ((gx + 1) / gridWidth) * srcW
      const y0 = (gy / gridHeight) * srcH
      const y1 = ((gy + 1) / gridHeight) * srcH
      cells.push(averageRegion(source, srcW, srcH, x0, y0, x1, y1))
    }
  }

  const { mapped, colorCount } = quantizeRgbGrid(cells, maxColors)
  const pixels = new Uint8ClampedArray(gridWidth * gridHeight * 4)
  for (let i = 0; i < mapped.length; i++) {
    const o = i * 4
    pixels[o] = mapped[i][0]
    pixels[o + 1] = mapped[i][1]
    pixels[o + 2] = mapped[i][2]
    pixels[o + 3] = 255
  }

  return {
    pixels,
    width: gridWidth,
    height: gridHeight,
    gridWidth,
    gridHeight,
    colorCount,
  }
}

function pixelsToDataUrl(pixels: Uint8ClampedArray, width: number, height: number): string {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 不可用')
  ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
  return canvas.toDataURL('image/png')
}

export async function snapAiBlueprint(
  imagePath: string,
  options: SnapAiBlueprintOptions = {},
): Promise<SnapAiBlueprintResult> {
  const gridSize = options.gridSize ?? 32
  const maxColors = options.maxColors ?? 8
  const img = await loadImage(imagePath)
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 不可用')
  ctx.drawImage(img, 0, 0)
  const { data } = ctx.getImageData(0, 0, img.width, img.height)
  const snapped = snapPixelsToBlueprint(data, img.width, img.height, gridSize, maxColors)
  return {
    ...snapped,
    dataUrl: pixelsToDataUrl(snapped.pixels, snapped.width, snapped.height),
  }
}
