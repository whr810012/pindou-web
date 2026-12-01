import type { AiPreprocessStyle } from './types'

/**
 * Seedream 5.5 图生图提示词：按「改什么 → 保留什么 → 拼豆输出约束」组织。
 * 官方建议每轮单点编辑、写清保留清单；中文宜短于约 300 字。
 */

/** 所有风格共用的「必须锁住」清单 */
const PRESERVE =
  '保留：原图主体身份与姿态、人物五官与发型、构图画幅、主色关系与相对位置。不要添加新物体、文字、水印或装饰边框。'

/** 拼豆下游约束：给像素化/色卡映射留干净色块 */
const BEAD_OUT =
  '输出约束：大块纯色、轮廓清晰、颜色种类少、无复杂渐变、无胶片噪点、无细碎纹理。适合后续按格拼豆。'

export const STYLE_PROMPTS: Record<AiPreprocessStyle, string> = {
  cartoon: [
    '编辑任务：把整幅画面改成扁平卡通插画。',
    '改动：赛璐璐上色，色块边界明确，轻微描边，颜色控制在约 12 种以内，阴影简化成硬边色块。',
    PRESERVE,
    BEAD_OUT,
  ].join(''),

  sketch: [
    '编辑任务：强化线稿与填色分区，做成可填色的拼豆底稿。',
    '改动：加粗外轮廓与色块分界，减少灰阶过渡与皮肤细纹，只保留主要形状的清晰边缘。',
    PRESERVE,
    BEAD_OUT,
  ].join(''),

  flat: [
    '编辑任务：改成海报化扁平设计。',
    '改动：大面积纯色填充，去掉纹理、复杂阴影与渐变，分区对比鲜明，颜色进一步合并。',
    PRESERVE,
    BEAD_OUT,
  ].join(''),

  enhance: [
    '编辑任务：轻微增强，便于拼豆识别，不要改成另一种画风。',
    '改动：锐化主体边缘、提高对比度、压制背景杂色与高频细节，轻微去噪；不要卡通化、不要重绘五官。',
    PRESERVE,
    BEAD_OUT,
  ].join(''),

  matting: [
    '编辑任务：抠出主体，生成透明背景 PNG。',
    '改动：完全去除背景与地面阴影杂物，主体边缘干净完整；背景为 100% 透明，不要白底棋盘格。',
    '保留：主体外形、内部颜色与细节、相对姿态；不要裁切主体关键部位。',
    BEAD_OUT,
  ].join(''),
}

/** Visual SeedEdit 兼容路径的 scale：越低越贴近原图，越高越听从提示词 */
export const STYLE_EDIT_SCALE: Record<AiPreprocessStyle, number> = {
  enhance: 0.35,
  sketch: 0.48,
  cartoon: 0.55,
  flat: 0.58,
  matting: 0.5,
}

export function styleToPrompt(style: string): string {
  return STYLE_PROMPTS[style as AiPreprocessStyle] ?? STYLE_PROMPTS.cartoon
}

export function styleEditScale(style: string): number {
  return STYLE_EDIT_SCALE[style as AiPreprocessStyle] ?? STYLE_EDIT_SCALE.cartoon
}
