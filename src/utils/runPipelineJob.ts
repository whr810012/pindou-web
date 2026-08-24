import {
  prepareSourcePixels,
  runPipeline,
  type ImageAdjust,
  type PaletteEntry,
  type PhotoOptimize,
  type PipelineResult,
  type PixelationMode,
} from '@wangdandan810012/bead-core'
import type { PipelineWorkerRequest, PipelineWorkerResponse } from '@/workers/pipelineWorkerTypes'

const WORKER_TIMEOUT_MS = 60_000

export interface RunPipelineJob {
  pixels: Uint8ClampedArray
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

function runOnMainThread(job: RunPipelineJob): PipelineResult {
  const prepared = job.flatTile
    ? job.pixels
    : prepareSourcePixels(job.pixels, job.width, job.height, job.imageAdjust, job.photoOptimize)
  return runPipeline(prepared, job.width, job.height, job.options)
}

export async function runPipelineJob(job: RunPipelineJob): Promise<PipelineResult> {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    return runOnMainThread(job)
  }

  try {
    return await new Promise<PipelineResult>((resolve, reject) => {
      const worker = new Worker(new URL('../workers/pipeline.worker.ts', import.meta.url), {
        type: 'module',
      })
      const copy = job.pixels.slice()
      const payload: PipelineWorkerRequest = {
        pixels: copy.buffer,
        width: job.width,
        height: job.height,
        flatTile: job.flatTile,
        imageAdjust: job.imageAdjust,
        photoOptimize: job.photoOptimize,
        options: job.options,
      }
      const timer = window.setTimeout(() => {
        worker.terminate()
        reject(new Error('图纸生成超时，请缩小格数后重试'))
      }, WORKER_TIMEOUT_MS)
      worker.onmessage = (event: MessageEvent<PipelineWorkerResponse>) => {
        window.clearTimeout(timer)
        worker.terminate()
        const data = event.data
        if (!data.ok) {
          reject(new Error(data.error))
          return
        }
        resolve(data.result)
      }
      worker.onerror = (event) => {
        window.clearTimeout(timer)
        worker.terminate()
        reject(event.error ?? new Error(event.message || '图纸生成失败'))
      }
      worker.postMessage(payload, [copy.buffer])
    })
  } catch (error) {
    if (error instanceof Error && error.message.includes('超时')) throw error
    return runOnMainThread(job)
  }
}
