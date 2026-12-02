import type {
  AiBlueprintGridSize,
  AiBlueprintMaxColors,
  AiBlueprintMode,
  AiPreprocessStyle,
} from './types'

/**
 * Seedream 5.5 图生图提示词：按「改什么 → 保留什么 → 排除」组织。
 * 拼豆图纸强调：少色、硬边、白底、主体剪影可读；中文宜短于约 300 字。
 */

export const DEFAULT_BLUEPRINT_GRID_SIZE: AiBlueprintGridSize = 32
export const DEFAULT_BLUEPRINT_MAX_COLORS: AiBlueprintMaxColors = 8
export const DEFAULT_BLUEPRINT_MODE: AiBlueprintMode = 'refine'

const GRID_SIZES: AiBlueprintGridSize[] = [16, 32, 48]
const MAX_COLORS: AiBlueprintMaxColors[] = [6, 8, 12]

/** 旧版风格 ID → 现行风格（兼容已发出的请求） */
const LEGACY_STYLE_MAP: Record<string, AiPreprocessStyle> = {
  cartoon: 'simplify',
  sketch: 'simplify',
  flat: 'simplify',
}

export function resolveAiStyle(style: string): AiPreprocessStyle {
  if (style === 'blueprint' || style === 'simplify' || style === 'enhance' || style === 'matting') {
    return style
  }
  return LEGACY_STYLE_MAP[style] ?? 'enhance'
}

export function resolveBlueprintGridSize(value?: number): AiBlueprintGridSize {
  if (value != null && GRID_SIZES.includes(value as AiBlueprintGridSize)) {
    return value as AiBlueprintGridSize
  }
  return DEFAULT_BLUEPRINT_GRID_SIZE
}

export function resolveBlueprintMaxColors(value?: number): AiBlueprintMaxColors {
  if (value != null && MAX_COLORS.includes(value as AiBlueprintMaxColors)) {
    return value as AiBlueprintMaxColors
  }
  return DEFAULT_BLUEPRINT_MAX_COLORS
}

export function resolveBlueprintMode(value?: string): AiBlueprintMode {
  return value === 'direct' ? 'direct' : DEFAULT_BLUEPRINT_MODE
}

export interface BlueprintPromptOptions {
  gridSize?: number
  maxColors?: number
  mode?: string
}

/**
 * AI 直出：结果应可直接当拼豆图纸展示。
 * 用「fuse bead / pegboard template」类约束，压低插画感。
 */
export function buildBlueprintDirectPrompt(options: BlueprintPromptOptions = {}): string {
  const gridSize = resolveBlueprintGridSize(options.gridSize)
  const maxColors = resolveBlueprintMaxColors(options.maxColors)
  return [
    '编辑任务：把原图改成可照着拼的 fuse bead / perler 成品图纸，不是像素插画。',
    `改动：整幅做成 ${gridSize}×${gridSize} 正方格模板，每格唯一纯色，总计不超过 ${maxColors} 色；豆块厚实、剪影清晰、对比够；纯白底、正面居中、边缘留空一圈。`,
    '保留：主体身份可辨、主色倾向、姿态朝向；复杂背景一律压成白底。',
    '排除：渐变、阴影、高光、抖动、抗锯齿、塑料反光、真实豆粒照片感、文字图例、网格线、水印、边框、透视倾斜。',
  ].join('')
}

/**
 * AI 底图 + 系统精修：只要干净大色块，网格交给本地 snap。
 */
export function buildBlueprintRefinePrompt(options: BlueprintPromptOptions = {}): string {
  const gridSize = resolveBlueprintGridSize(options.gridSize)
  const maxColors = resolveBlueprintMaxColors(options.maxColors)
  return [
    '编辑任务：把原图改成程序易对齐的拼豆底图：大色块海报风，便于后续量化成格。',
    `改动：颜色合并到约 ${maxColors} 种以内，阴影改硬边色块；主体居中、纯白底；块面大小接近 ${gridSize} 格拼豆的颗粒感，轮廓干净。`,
    '保留：主体大形、主色倾向、姿态朝向；去掉杂乱背景。',
    '排除：渐变、软阴影、皮肤纹理、噪点、文字、图例、装饰边框、真实塑料豆颗粒、半透明。',
  ].join('')
}

/** 拼豆图纸提示词（按 mode 分流） */
export function buildBlueprintPrompt(options: BlueprintPromptOptions = {}): string {
  const mode = resolveBlueprintMode(options.mode)
  return mode === 'direct'
    ? buildBlueprintDirectPrompt(options)
    : buildBlueprintRefinePrompt(options)
}

export const STYLE_PROMPTS: Record<Exclude<AiPreprocessStyle, 'blueprint'>, string> = {
  simplify: [
    '编辑任务：把画面简化成适合拼豆的大色块底图。',
    '改动：合并相近颜色到约 10 种以内，阴影改硬边色块，去掉纹理、渐变与细碎细节，主体边缘清晰。',
    '保留：主体身份与姿态、五官与发型大形、构图与主色关系。',
    '排除：新物体、文字、水印、复杂渐变、背景杂讯。',
  ].join(''),

  enhance: [
    '编辑任务：轻微增强原图，便于后续拼豆识别，不要改画风。',
    '改动：锐化主体边缘、提高对比、压背景杂色与噪点。',
    '保留：原图身份、姿态、颜色与构图。',
    '排除：卡通化、重绘五官、像素化、新物体、文字、水印。',
  ].join(''),

  matting: [
    '编辑任务：抠出主体，生成透明背景 PNG。',
    '改动：完全去除背景与地面阴影杂物，主体边缘干净；背景 100% 透明。',
    '保留：主体外形、内部颜色与细节、相对姿态。',
    '排除：白底、棋盘格、裁切关键部位、文字水印。',
  ].join(''),
}

/** Visual SeedEdit 兼容路径的 scale：越低越贴近原图，越高越听从提示词 */
export const STYLE_EDIT_SCALE: Record<AiPreprocessStyle, number> = {
  enhance: 0.32,
  matting: 0.48,
  simplify: 0.6,
  /** 图纸路径尽量听从提示词 */
  blueprint: 0.78,
}

export function styleToPrompt(
  style: string,
  options: BlueprintPromptOptions = {},
): string {
  const resolved = resolveAiStyle(style)
  if (resolved === 'blueprint') return buildBlueprintPrompt(options)
  return STYLE_PROMPTS[resolved]
}

export function styleEditScale(style: string): number {
  return STYLE_EDIT_SCALE[resolveAiStyle(style)]
}
