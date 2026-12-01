import type { AiPreprocessStyle } from './types'

/** 拼豆预处理共用约束：尽量保留主体，便于后续像素化（面向 Seedream 5.x 指令） */
const BEAD_CONSTRAINT =
  '保持原图主体、构图与人物五官不变，不要添加新物体或文字。输出需适合拼豆图纸：大块纯色、轮廓清晰、颜色种类少、无复杂渐变与噪点。'

export const STYLE_PROMPTS: Record<AiPreprocessStyle, string> = {
  cartoon: [
    BEAD_CONSTRAINT,
    '把画面改成扁平卡通插画：赛璐璐上色，色块边界明确，颜色约 12 种以内，轻微描边，便于按格拼豆。',
  ].join(' '),
  sketch: [
    BEAD_CONSTRAINT,
    '强化线稿与色块分界：加粗外轮廓，减少灰阶过渡与皮肤细纹，保留主要形状，做成可填色的拼豆底稿。',
  ].join(' '),
  flat: [
    BEAD_CONSTRAINT,
    '改成海报化扁平设计：大面积纯色填充，去掉纹理与复杂阴影，分区对比鲜明，便于手工拼豆配色。',
  ].join(' '),
  enhance: [
    BEAD_CONSTRAINT,
    '适度锐化边缘、提高对比度，压制高频细节与背景杂色，保留可识别大色块，轻微去噪，不要过度风格化。',
  ].join(' '),
  matting: [
    BEAD_CONSTRAINT,
    '去掉背景，只保留完整主体；边缘干净，不要残留杂物。输出透明背景，便于后续拼豆像素化。',
  ].join(' '),
}

/** SeedEdit scale：越低越贴近原图，越高越听从提示词 */
export const STYLE_EDIT_SCALE: Record<AiPreprocessStyle, number> = {
  enhance: 0.38,
  sketch: 0.48,
  cartoon: 0.52,
  flat: 0.55,
  matting: 0.5,
}

export function styleToPrompt(style: string): string {
  return STYLE_PROMPTS[style as AiPreprocessStyle] ?? STYLE_PROMPTS.cartoon
}

export function styleEditScale(style: string): number {
  return STYLE_EDIT_SCALE[style as AiPreprocessStyle] ?? STYLE_EDIT_SCALE.cartoon
}
