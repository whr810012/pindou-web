import { callJimengApi } from '../jimeng'
import { callOpenAiCompatibleImageApi } from './openaiCompatible'
import type { AiProviderId, ProviderRunInput, ProviderRunResult } from './types'

export type { AiProviderId, ProviderRunInput, ProviderRunResult } from './types'

export function resolveProviderId(input: ProviderRunInput): AiProviderId {
  if (input.provider === 'openai-compatible') return 'openai-compatible'
  if (input.provider === 'volcengine-visual') return 'volcengine-visual'
  if (input.provider === 'volcengine-ark') return 'volcengine-ark'
  if (input.credentials.type === 'aksk') return 'volcengine-visual'
  return 'volcengine-ark'
}

/**
 * 统一图像预处理入口。默认火山方舟；AK/SK 走 Visual；可显式切 openai-compatible。
 */
export async function runImageProvider(input: ProviderRunInput): Promise<ProviderRunResult> {
  const provider = resolveProviderId(input)

  if (provider === 'openai-compatible') {
    return callOpenAiCompatibleImageApi(input)
  }

  // ark / visual 仍复用既有 jimeng 实现（内部按 credentials.type 分流）
  return callJimengApi({
    credentials: input.credentials,
    endpoint: input.endpoint,
    model: input.model,
    visualReqKey: input.visualReqKey,
    image: input.image,
    style: input.style,
    gridSize: input.gridSize,
    maxColors: input.maxColors,
    blueprintMode: input.blueprintMode,
  })
}
