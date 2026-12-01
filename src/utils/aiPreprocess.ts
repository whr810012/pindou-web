import { compressImageForAi, type CompressImageOptions } from '@/utils/compressImageForAi'
import { getJimengApiKey, getJimengModel, hasJimengApiKey } from '@/utils/aiKeyStorage'
import { assetUrl } from '@/utils/assetUrl'

export type AiPreprocessStyle = 'cartoon' | 'sketch' | 'flat' | 'enhance' | 'matting'

/** 方舟 Seedream 可选模型（需在控制台「视觉模型」里单独开通） */
export const AI_ARK_MODEL_OPTIONS = [
  {
    id: 'doubao-seedream-5-5-261028',
    label: 'Seedream 5.5',
    desc: '效果最好；透明抠图更稳',
    note: '推荐',
  },
  {
    id: 'doubao-seedream-5-0-pro-260628',
    label: 'Seedream 5.0 Pro',
    desc: '编辑强；控制台常推荐',
    note: '',
  },
  {
    id: 'doubao-seedream-5-0-flash-260915',
    label: 'Seedream 5.0 Flash',
    desc: '更快更便宜；输入图通常免费',
    note: '省钱',
  },
  {
    id: 'doubao-seedream-4-0-250828',
    label: 'Seedream 4.0',
    desc: '旧版；部分账号有免费张数',
    note: '免费友好',
  },
] as const

export type AiArkModelId = (typeof AI_ARK_MODEL_OPTIONS)[number]['id']

export const DEFAULT_AI_ARK_MODEL: AiArkModelId = 'doubao-seedream-5-5-261028'

export function resolveAiArkModel(preferred?: string): AiArkModelId {
  const id = (preferred || getJimengModel() || DEFAULT_AI_ARK_MODEL).trim()
  const hit = AI_ARK_MODEL_OPTIONS.find((item) => item.id === id)
  return hit?.id ?? DEFAULT_AI_ARK_MODEL
}

export interface AiPreprocessOptions {
  style: AiPreprocessStyle
  /** 方舟 Seedream 模型 ID；缺省读本机选择 */
  model?: string
}

export type AiPreprocessStage = 'compress' | 'upload' | 'process'

export interface AiPreprocessProgress {
  stage: AiPreprocessStage
  percent: number
  message: string
}

export interface AiPreprocessRunOptions extends AiPreprocessOptions {
  compress?: CompressImageOptions
  onProgress?: (progress: AiPreprocessProgress) => void
  /** 504 时自动用更小图重试一次 */
  autoRetryOnTimeout?: boolean
}

export const AI_MOCK_ENABLED = import.meta.env.VITE_AI_MOCK === 'true'

const ENDPOINT =
  import.meta.env.VITE_AI_PREPROCESS_URL || assetUrl('/api/ai-preprocess')

export const AI_PREPROCESS_ENABLED = Boolean(ENDPOINT) && !AI_MOCK_ENABLED

const STAGE_MESSAGES: Record<AiPreprocessStage, string> = {
  compress: '正在压缩图片…',
  upload: '正在上传…',
  process: 'AI 处理中，约需 10～25 秒…',
}

const AGGRESSIVE_COMPRESS: CompressImageOptions = {
  maxEdge: 512,
  quality: 0.75,
  maxBytes: 2 * 1024 * 1024,
}

export const AI_STYLE_OPTIONS: Array<{ label: string; value: AiPreprocessStyle; desc: string }> = [
  { label: '卡通扁平', value: 'cartoon', desc: '大色块卡通，适合可爱图案' },
  { label: '线稿强化', value: 'sketch', desc: '轮廓清晰，方便填色' },
  { label: '色块简化', value: 'flat', desc: '海报扁平，颜色更少' },
  { label: '清晰增强', value: 'enhance', desc: '贴近原图，锐化边缘' },
  { label: '去背景', value: 'matting', desc: '抠图清底，适合人物/主体图' },
]

export function isAiPreprocessAvailable(credentialsDraft = ''): boolean {
  if (AI_MOCK_ENABLED) return true
  if (!AI_PREPROCESS_ENABLED) return false
  return hasJimengApiKey() || Boolean(credentialsDraft.trim())
}

export function isAiTimeoutError(message: string): boolean {
  return /504|超时|timeout|aborted|AbortError/i.test(message)
}

/** 可自动缩图重试的瞬时失败（超时或网关错误） */
export function isAiRetryableError(message: string): boolean {
  return isAiTimeoutError(message) || /502|网关|gateway|AI 服务错误 50[24]/i.test(message)
}

export async function runAiPreprocess(
  imagePath: string,
  options: AiPreprocessRunOptions,
  credentialsOverride?: string,
): Promise<string> {
  if (AI_MOCK_ENABLED) {
    const { runLocalAiMock } = await import('@/utils/aiPreprocessLocal')
    options.onProgress?.({ stage: 'process', percent: 50, message: 'Mock 处理中…' })
    const result = await runLocalAiMock(imagePath, options.style)
    options.onProgress?.({ stage: 'process', percent: 100, message: '完成' })
    return result
  }

  if (!ENDPOINT) {
    throw new Error('AI 预处理未配置，请设置 VITE_AI_PREPROCESS_URL')
  }

  const apiKey = (credentialsOverride ?? getJimengApiKey()).trim()
  if (!apiKey) {
    throw new Error('请先配置火山引擎凭证（API Key 或 AccessKey）')
  }

  const compressOpts = options.compress ?? {}
  const autoRetry = options.autoRetryOnTimeout !== false

  const model = resolveAiArkModel(options.model)

  try {
    return await runOnce(imagePath, options.style, apiKey, model, compressOpts, options.onProgress)
  } catch (error) {
    const message = (error as Error).message || '处理失败'
    if (!autoRetry || !isAiRetryableError(message)) {
      throw error
    }
    options.onProgress?.({
      stage: 'compress',
      percent: 5,
      message: '处理失败，正在缩小图片后重试…',
    })
    return await runOnce(
      imagePath,
      options.style,
      apiKey,
      model,
      AGGRESSIVE_COMPRESS,
      options.onProgress,
    )
  }
}

async function runOnce(
  imagePath: string,
  style: AiPreprocessStyle,
  apiKey: string,
  model: string,
  compressOpts: CompressImageOptions,
  onProgress?: (progress: AiPreprocessProgress) => void,
): Promise<string> {
  onProgress?.({ stage: 'compress', percent: 8, message: STAGE_MESSAGES.compress })
  const image = await compressImageForAi(imagePath, compressOpts)
  onProgress?.({ stage: 'upload', percent: 22, message: STAGE_MESSAGES.upload })

  const stopTick = startProcessTicker(onProgress)

  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image, style, apiKey, model, provider: 'volcengine-ark' }),
      signal: AbortSignal.timeout(30_000),
    })

    const data = (await response.json()) as {
      imageUrl?: string
      image?: string
      error?: string
    }

    if (!response.ok) {
      throw new Error(data.error || `AI 服务错误 ${response.status}`)
    }

    if (data.error) {
      throw new Error(data.error)
    }

    onProgress?.({ stage: 'process', percent: 92, message: '正在下载结果…' })

    if (data.imageUrl) {
      const result = await fetchImageAsDataUrl(data.imageUrl)
      onProgress?.({ stage: 'process', percent: 100, message: '完成' })
      return result
    }

    if (data.image) {
      onProgress?.({ stage: 'process', percent: 100, message: '完成' })
      return data.image.startsWith('data:') ? data.image : `data:image/png;base64,${data.image}`
    }

    throw new Error('AI 服务未返回有效图片')
  } finally {
    stopTick()
  }
}

function startProcessTicker(onProgress?: (progress: AiPreprocessProgress) => void): () => void {
  if (!onProgress) return () => {}

  let percent = 28
  onProgress({ stage: 'process', percent, message: STAGE_MESSAGES.process })

  const timer = window.setInterval(() => {
    percent = Math.min(88, percent + 2)
    onProgress({ stage: 'process', percent, message: STAGE_MESSAGES.process })
  }, 1200)

  return () => window.clearInterval(timer)
}

async function fetchImageAsDataUrl(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('无法下载 AI 处理结果')
  const blob = await response.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}
