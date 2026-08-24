import { prepareSourcePixels, runPipeline } from '@wangdandan810012/bead-core'
import type { PipelineWorkerRequest, PipelineWorkerResponse } from './pipelineWorkerTypes'

self.onmessage = (event: MessageEvent<PipelineWorkerRequest>) => {
  try {
    const { pixels, width, height, flatTile, imageAdjust, photoOptimize, options } = event.data
    const raw = new Uint8ClampedArray(pixels)
    const prepared = flatTile
      ? raw
      : prepareSourcePixels(raw, width, height, imageAdjust, photoOptimize)
    const result = runPipeline(prepared, width, height, options)
    const response: PipelineWorkerResponse = { ok: true, result }
    self.postMessage(response)
  } catch (error) {
    const response: PipelineWorkerResponse = {
      ok: false,
      error: error instanceof Error ? error.message : '图纸生成失败',
    }
    self.postMessage(response)
  }
}
