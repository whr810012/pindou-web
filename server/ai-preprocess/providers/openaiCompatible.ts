import { styleToPrompt } from '../prompts'
import type { ProviderRunInput, ProviderRunResult } from './types'

/**
 * OpenAI 兼容图像接口骨架（硅基流动 / 其它聚合）。
 * 默认 endpoint 需由请求或环境提供；未配置时抛出明确错误。
 */
export const DEFAULT_OPENAI_COMPAT_ENDPOINT = ''

interface OpenAiImageData {
  url?: string
  b64_json?: string
}

interface OpenAiImageResponse {
  data?: OpenAiImageData[]
  error?: { message?: string }
  message?: string
}

export async function callOpenAiCompatibleImageApi(
  input: ProviderRunInput,
): Promise<ProviderRunResult> {
  if (input.credentials.type !== 'bearer') {
    throw new Error('OpenAI 兼容引擎需要单行 API Key（Bearer），不能使用 AccessKey AK/SK')
  }

  const endpoint = input.endpoint?.trim()
  if (!endpoint) {
    throw new Error(
      '未配置 OpenAI 兼容 endpoint。请在请求中传 baseUrl，或设置环境变量 JIMENG_OPENAI_COMPAT_ENDPOINT',
    )
  }

  const model = input.model?.trim()
  if (!model) {
    throw new Error('OpenAI 兼容引擎需要指定 model（如硅基流动的 Qwen-Image-Edit 模型 ID）')
  }

  const isMatting = input.style === 'matting'
  const body: Record<string, unknown> = {
    model,
    prompt: styleToPrompt(input.style, {
      gridSize: input.gridSize,
      maxColors: input.maxColors,
      mode: input.blueprintMode,
    }),
    image: input.image,
    size: '1024x1024',
    watermark: false,
    response_format: 'b64_json',
  }
  if (isMatting) {
    body.output_format = 'png'
    body.background = 'transparent'
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${input.credentials.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  })

  const data = (await response.json()) as OpenAiImageResponse
  if (!response.ok) {
    const msg = data.error?.message || data.message || `兼容 API 错误 ${response.status}`
    throw new Error(msg)
  }

  const first = data.data?.[0]
  if (!first) throw new Error('兼容 API 未返回图片数据')
  if (first.url) return { imageUrl: first.url }
  if (first.b64_json) {
    return {
      image: first.b64_json.startsWith('data:')
        ? first.b64_json
        : `data:image/png;base64,${first.b64_json}`,
    }
  }
  throw new Error('兼容 API 返回格式无法识别')
}
