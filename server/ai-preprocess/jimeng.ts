/**
 * 火山引擎 / 即梦 图像生成
 *
 * 支持两种鉴权：
 * 1. Ark API Key（Bearer）→ OpenAI 兼容 Endpoint
 * 2. IAM AccessKey（AK/SK）→ visual.volcengineapi.com 图生图
 */

import type { JimengCredentials } from './credentials'
import { callJimengVisualApi } from './jimengVisual'
import { styleToPrompt } from './prompts'

export { styleToPrompt } from './prompts'

export const DEFAULT_JIMENG_ENDPOINT =
  'https://ark.cn-beijing.volces.com/api/v3/images/generations'

/** 火山方舟当前主推图像模型（Seedream 5.5） */
export const DEFAULT_JIMENG_MODEL = 'doubao-seedream-5-5-261028'

interface JimengImageData {
  url?: string
  b64_json?: string
}

interface JimengResponse {
  data?: JimengImageData[]
  error?: { message?: string; code?: string }
  message?: string
}

export async function callJimengApi(options: {
  credentials: JimengCredentials
  endpoint?: string
  model?: string
  visualReqKey?: string
  image: string
  style: string
  gridSize?: number
  maxColors?: number
  blueprintMode?: string
}): Promise<{ image?: string; imageUrl?: string }> {
  if (options.credentials.type === 'aksk') {
    return callJimengVisualApi({
      accessKeyId: options.credentials.accessKeyId,
      secretAccessKey: options.credentials.secretAccessKey,
      image: options.image,
      style: options.style,
      reqKey: options.visualReqKey,
      gridSize: options.gridSize,
      maxColors: options.maxColors,
      blueprintMode: options.blueprintMode,
    })
  }

  return callJimengBearerApi({
    apiKey: options.credentials.apiKey,
    endpoint: options.endpoint,
    model: options.model,
    image: options.image,
    style: options.style,
    gridSize: options.gridSize,
    maxColors: options.maxColors,
    blueprintMode: options.blueprintMode,
  })
}

async function callJimengBearerApi(options: {
  apiKey: string
  endpoint?: string
  model?: string
  image: string
  style: string
  gridSize?: number
  maxColors?: number
  blueprintMode?: string
}): Promise<{ image?: string; imageUrl?: string }> {
  if (/[\r\n]/.test(options.apiKey) || /secretaccesskey/i.test(options.apiKey)) {
    throw new Error(
      '检测到 AccessKey 格式，不能使用 Bearer 调用。请重启 npm run dev:ai 后重试，或仅粘贴单行 Ark API Key',
    )
  }

  const endpoint = options.endpoint || DEFAULT_JIMENG_ENDPOINT
  const model = options.model || DEFAULT_JIMENG_MODEL
  const prompt = styleToPrompt(options.style, {
    gridSize: options.gridSize,
    maxColors: options.maxColors,
    mode: options.blueprintMode,
  })
  const isMatting = options.style === 'matting'
  const supportsTransparent = /seedream-5/i.test(model)

  // Seedream：同步 images/generations；用 b64 避免浏览器拉 TOS 链时 CORS 失败
  const body: Record<string, unknown> = {
    model,
    prompt,
    image: options.image,
    size: '1K',
    watermark: false,
    response_format: 'b64_json',
  }
  if (isMatting && supportsTransparent) {
    body.output_format = 'png'
    body.background = 'transparent'
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${options.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  })

  const data = (await response.json()) as JimengResponse

  if (!response.ok) {
    const msg =
      data.error?.message || data.message || `即梦 API 错误 ${response.status}`
    if (response.status === 401) {
      throw new Error(
        `API Key 校验失败（401）。请确认：① Key 来自方舟 Ark 控制台且未禁用；② 已在模型广场开通所选 Seedream 图像模型；③ 粘贴完整单行密钥无多余空格。${msg !== `即梦 API 错误 ${response.status}` ? ` 详情：${msg}` : ''}`,
      )
    }
    if (response.status === 413) throw new Error('图片过大，请缩小后重试')
    throw new Error(msg)
  }

  const first = data.data?.[0]
  if (!first) throw new Error('即梦 API 未返回图片数据')

  if (first.url) return { imageUrl: first.url }

  if (first.b64_json) {
    const image = first.b64_json.startsWith('data:')
      ? first.b64_json
      : `data:image/png;base64,${first.b64_json}`
    return { image }
  }

  throw new Error('即梦 API 响应格式无法解析')
}
