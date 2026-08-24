import type { ImageAdjust, PaletteEntry, PhotoOptimize, PipelineResult, PixelationMode } from '@wangdandan810012/bead-core'

export interface PipelineWorkerRequest {
  pixels: ArrayBuffer
  width: number
  height: number
  flatTile: boolean
  imageAdjust: ImageAdjust
  photoOptimize: PhotoOptimize
  options: {
    gridWidth: number
    mode: PixelationMode
    mergeThreshold: number
    maxColors: number
    backgroundPaletteIds: string[]
    excludedPaletteIds: string[]
    palette: PaletteEntry[]
    flatTile?: boolean
    despeckle?: boolean
  }
}

export type PipelineWorkerResponse =
  | { ok: true; result: PipelineResult }
  | { ok: false; error: string }
