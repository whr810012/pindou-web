import type { JimengCredentials } from '../credentials'

export type AiProviderId = 'volcengine-ark' | 'volcengine-visual' | 'openai-compatible'

export interface ProviderRunInput {
  credentials: JimengCredentials
  image: string
  style: string
  /** 覆盖默认 endpoint（Ark / OpenAI 兼容） */
  endpoint?: string
  /** 覆盖默认 model id */
  model?: string
  /** Visual req_key 覆盖 */
  visualReqKey?: string
  /** 显式指定引擎；缺省时按凭证类型推断 */
  provider?: AiProviderId
}

export interface ProviderRunResult {
  image?: string
  imageUrl?: string
}

export interface ImageProvider {
  id: AiProviderId
  run(input: ProviderRunInput): Promise<ProviderRunResult>
}
