export type AiPreprocessStyle = 'blueprint' | 'simplify' | 'enhance' | 'matting'

export type AiBlueprintGridSize = 16 | 32 | 48
export type AiBlueprintMaxColors = 6 | 8 | 12
/** direct=AI 直出可展示图纸；refine=AI 出底图再经系统对齐 */
export type AiBlueprintMode = 'direct' | 'refine'

export type AiProviderId = 'volcengine-ark' | 'volcengine-visual' | 'openai-compatible'

export interface AiPreprocessRequest {
  image: string
  style: string
  apiKey?: string
  /** 显式引擎；缺省按凭证推断（Bearer→ark，AK/SK→visual） */
  provider?: AiProviderId
  /** OpenAI 兼容 / Ark endpoint 覆盖 */
  baseUrl?: string
  /** 模型 ID 覆盖（如 Seedream 5.5 或硅基流动模型名） */
  model?: string
  /** blueprint：目标网格边长 */
  gridSize?: AiBlueprintGridSize | number
  /** blueprint：最多纯色数 */
  maxColors?: AiBlueprintMaxColors | number
  /** blueprint：直出 / 系统精修 */
  blueprintMode?: AiBlueprintMode | string
}

export interface AiPreprocessResponse {
  image?: string
  imageUrl?: string
  error?: string
  mock?: boolean
  prompt?: string
}

export interface HandlerEnv {
  jimengApiKey?: string
  jimengAccessKeyId?: string
  jimengSecretAccessKey?: string
  jimengEndpoint?: string
  jimengModel?: string
  /** visual API req_key，默认 seededit_v3.0（图像生成大模型 SeedEdit 3.0） */
  jimengVisualReqKey?: string
  /** 默认引擎；请求体 provider 优先 */
  jimengProvider?: AiProviderId
  /** OpenAI 兼容默认 endpoint（如硅基流动） */
  openaiCompatEndpoint?: string
  allowedOrigin?: string
  maxImageBytes?: number
}
