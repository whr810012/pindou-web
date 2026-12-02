import { compressImageForAi, type CompressImageOptions } from '@/utils/compressImageForAi'
import { getJimengApiKey, getJimengModel, hasJimengApiKey } from '@/utils/aiKeyStorage'
import { assetUrl } from '@/utils/assetUrl'

export type AiPreprocessStyle = 'blueprint' | 'simplify' | 'enhance' | 'matting'
export type AiBlueprintGridSize = 16 | 32 | 48
export type AiBlueprintMaxColors = 6 | 8 | 12
export type AiBlueprintMode = 'direct' | 'refine'

export const AI_BLUEPRINT_GRID_OPTIONS: AiBlueprintGridSize[] = [16, 32, 48]
export const AI_BLUEPRINT_COLOR_OPTIONS: AiBlueprintMaxColors[] = [6, 8, 12]
export const DEFAULT_BLUEPRINT_GRID_SIZE: AiBlueprintGridSize = 32
export const DEFAULT_BLUEPRINT_MAX_COLORS: AiBlueprintMaxColors = 8
export const DEFAULT_BLUEPRINT_MODE: AiBlueprintMode = 'refine'

export const AI_BLUEPRINT_MODE_OPTIONS: Array<{
  id: AiBlueprintMode
  label: string
  desc: string
}> = [
  {
    id: 'direct',
    label: 'AI 直出图纸',
    desc: '尽量一次生成可用模板，系统只展示、不改图',
  },
  {
    id: 'refine',
    label: 'AI 底图 + 系统成图',
    desc: 'AI 出大色块底图，再由系统对齐网格成图纸',
  },
]

/** 主路径风格；其余收入「更多预处理」 */
export const AI_PRIMARY_STYLE_OPTIONS: Array<{
  label: string
  value: AiPreprocessStyle
  desc: string
}> = [{ label: '生成拼豆图纸', value: 'blueprint', desc: '少色硬边；可选直出展示或系统成格' }]

export const AI_MORE_STYLE_OPTIONS: Array<{
  label: string
  value: AiPreprocessStyle
  desc: string
}> = [
  { label: '色块简化', value: 'simplify', desc: '合并颜色、硬边色块，方便再映射' },
  { label: '清晰增强', value: 'enhance', desc: '不改画风，锐化边缘、压杂色' },
  { label: '去背景', value: 'matting', desc: '抠主体透明底，适合人物/单品' },
]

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
  /** blueprint：目标网格边长 */
  gridSize?: AiBlueprintGridSize
  /** blueprint：最多纯色数 */
  maxColors?: AiBlueprintMaxColors
  /** blueprint：direct | refine */
  blueprintMode?: AiBlueprintMode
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

export const AI_STYLE_OPTIONS = [...AI_PRIMARY_STYLE_OPTIONS, ...AI_MORE_STYLE_OPTIONS]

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

/** 把方舟英文拒答转成可操作的中文说明 */
export function formatAiPreprocessError(raw: string): string {
  const message = (raw || '').trim()
  if (!message) return '处理失败'

  if (/copyright|output image may be related/i.test(message)) {
    return '方舟判定输出图可能涉及版权限制，已拒绝出图。请换本人拍摄/无品牌角色的图片，或先裁掉 Logo、商标后再试。'
  }
  if (/does not exist or you do not have access/i.test(message)) {
    return '当前模型未开通或无权限。请在方舟「视觉模型」开通所选 Seedream，或改选已开通的型号。'
  }
  if (/overdue balance|欠费|余额不足/i.test(message)) {
    return '火山账户已欠费或余额不足，图像模型按张计费。请到火山控制台充值并结清欠费后再试。'
  }
  if (/sensitive|risk|not.?pass|审核|违规/i.test(message)) {
    return '图片未通过方舟安全审核，请换一张内容更中性的图片再试。'
  }

  return message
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

  const gridSize = options.gridSize ?? DEFAULT_BLUEPRINT_GRID_SIZE
  const maxColors = options.maxColors ?? DEFAULT_BLUEPRINT_MAX_COLORS
  const blueprintMode = options.blueprintMode ?? DEFAULT_BLUEPRINT_MODE

  try {
    return await runOnce(
      imagePath,
      options.style,
      apiKey,
      model,
      compressOpts,
      options.onProgress,
      gridSize,
      maxColors,
      blueprintMode,
    )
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
      gridSize,
      maxColors,
      blueprintMode,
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
  gridSize: AiBlueprintGridSize = DEFAULT_BLUEPRINT_GRID_SIZE,
  maxColors: AiBlueprintMaxColors = DEFAULT_BLUEPRINT_MAX_COLORS,
  blueprintMode: AiBlueprintMode = DEFAULT_BLUEPRINT_MODE,
): Promise<string> {
  onProgress?.({ stage: 'compress', percent: 8, message: STAGE_MESSAGES.compress })
  const image = await compressImageForAi(imagePath, compressOpts)
  onProgress?.({ stage: 'upload', percent: 22, message: STAGE_MESSAGES.upload })

  const stopTick = startProcessTicker(onProgress)

  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image,
        style,
        apiKey,
        model,
        provider: 'volcengine-ark',
        gridSize,
        maxColors,
        blueprintMode,
      }),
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
