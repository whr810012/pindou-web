import { resolveJimengCredentials, validateAkskCredentials } from './credentials'
import { styleToPrompt } from './jimeng'
import {
  resolveBlueprintGridSize,
  resolveBlueprintMaxColors,
  resolveBlueprintMode,
} from './prompts'
import { runImageProvider } from './providers'
import type { AiPreprocessRequest, AiPreprocessResponse, HandlerEnv } from './types'

const DEFAULT_MAX_IMAGE_BYTES = 4 * 1024 * 1024

export function corsHeaders(origin = '*', contentType = 'application/json'): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Type': contentType,
  }
}

export function estimateBase64Bytes(dataUrl: string): number {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl
  return Math.floor((base64.length * 3) / 4)
}

export async function handleAiPreprocess(
  body: AiPreprocessRequest,
  env: HandlerEnv = {},
): Promise<{ status: number; body: AiPreprocessResponse }> {
  const image = body.image ?? ''
  const style = body.style ?? 'enhance'
  const maxBytes = env.maxImageBytes ?? DEFAULT_MAX_IMAGE_BYTES

  if (!image) {
    return { status: 400, body: { error: 'image required' } }
  }

  if (estimateBase64Bytes(image) > maxBytes) {
    return { status: 413, body: { error: '图片过大，请压缩至 4MB 以内后重试' } }
  }

  const credentials = resolveJimengCredentials(
    body.apiKey ? String(body.apiKey) : undefined,
    {
      accessKeyId: env.jimengAccessKeyId,
      secretAccessKey: env.jimengSecretAccessKey,
      apiKey: env.jimengApiKey,
    },
  )

  if (!credentials) {
    return {
      status: 400,
      body: {
        error:
          '凭证格式无法识别。请粘贴方舟 Ark API Key（单行），或 AccessKey.txt 全文（含 AccessKeyId 与 SecretAccessKey 两行）',
      },
    }
  }

  if (credentials.type === 'aksk') {
    const akskError = validateAkskCredentials(credentials)
    if (akskError) {
      return { status: 400, body: { error: akskError } }
    }
  }

  const gridSize = resolveBlueprintGridSize(body.gridSize)
  const maxColors = resolveBlueprintMaxColors(body.maxColors)
  const blueprintMode = resolveBlueprintMode(body.blueprintMode)
  const promptOptions = { gridSize, maxColors, mode: blueprintMode }

  if (credentials.type === 'bearer' && credentials.apiKey === 'mock') {
    return {
      status: 200,
      body: { image, mock: true, prompt: styleToPrompt(style, promptOptions) },
    }
  }

  const provider = body.provider || env.jimengProvider
  const endpoint =
    body.baseUrl?.trim() ||
    (provider === 'openai-compatible' ? env.openaiCompatEndpoint : undefined) ||
    env.jimengEndpoint

  try {
    const result = await runImageProvider({
      credentials,
      provider,
      endpoint,
      model: body.model || env.jimengModel,
      visualReqKey: env.jimengVisualReqKey,
      image,
      style,
      gridSize,
      maxColors,
      blueprintMode,
    })
    // 仅返回临时 URL 时，由服务端代拉成 data URL，避免前端跨域下载失败
    if (!result.image && result.imageUrl) {
      const inlined = await fetchRemoteImageAsDataUrl(result.imageUrl)
      return { status: 200, body: { image: inlined } }
    }
    return { status: 200, body: result }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI 处理失败'
    if (message.includes('timeout') || message.includes('aborted') || message.includes('超时')) {
      return {
        status: 504,
        body: {
          error:
            credentials.type === 'aksk'
              ? 'AI 处理超时。建议改用方舟 Ark API Key（Seedream 5.5），或缩小图片后重试'
              : 'AI 处理超时，请缩小图片后重试',
        },
      }
    }
    return { status: 502, body: { error: message } }
  }
}

async function fetchRemoteImageAsDataUrl(url: string): Promise<string> {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) })
  if (!response.ok) {
    throw new Error('无法下载 AI 处理结果，请重试')
  }
  const mime = response.headers.get('content-type') || 'image/png'
  const buffer = Buffer.from(await response.arrayBuffer())
  return `data:${mime};base64,${buffer.toString('base64')}`
}
