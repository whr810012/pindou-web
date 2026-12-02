import { describe, expect, it } from 'vitest'
import {
  STYLE_EDIT_SCALE,
  STYLE_PROMPTS,
  buildBlueprintDirectPrompt,
  buildBlueprintPrompt,
  buildBlueprintRefinePrompt,
  resolveAiStyle,
  resolveBlueprintMode,
  styleEditScale,
  styleToPrompt,
} from './prompts'

describe('styleToPrompt', () => {
  it('uses change-then-preserve structure for Seedream 5.5', () => {
    const prompt = styleToPrompt('simplify')
    expect(prompt).toContain('编辑任务')
    expect(prompt).toContain('改动')
    expect(prompt).toContain('保留')
    expect(prompt).toContain('拼豆')
  })

  it('keeps matting transparent-background language', () => {
    const prompt = styleToPrompt('matting')
    expect(prompt).toContain('透明')
    expect(prompt).toContain('去除背景')
  })

  it('builds direct blueprint prompt for ready-to-show craft sheet', () => {
    const prompt = buildBlueprintDirectPrompt({ gridSize: 32, maxColors: 8 })
    expect(prompt).toMatch(/fuse bead|perler|成品图纸/)
    expect(prompt).toContain('32×32')
    expect(prompt).toContain('不超过 8')
    expect(prompt).toMatch(/排除/)
    expect(prompt.length).toBeLessThan(400)
  })

  it('builds refine blueprint prompt for system snap', () => {
    const prompt = buildBlueprintRefinePrompt({ gridSize: 32, maxColors: 8 })
    expect(prompt).toContain('底图')
    expect(prompt).toMatch(/量化|对齐/)
    expect(prompt).not.toMatch(/fuse bead/)
    expect(prompt.length).toBeLessThan(400)
  })

  it('routes blueprint mode via buildBlueprintPrompt', () => {
    expect(resolveBlueprintMode('direct')).toBe('direct')
    expect(resolveBlueprintMode(undefined)).toBe('refine')
    expect(buildBlueprintPrompt({ mode: 'direct' })).toBe(
      buildBlueprintDirectPrompt({ gridSize: 32, maxColors: 8 }),
    )
    expect(buildBlueprintPrompt({ mode: 'refine' })).toBe(
      buildBlueprintRefinePrompt({ gridSize: 32, maxColors: 8 }),
    )
  })

  it('styleToPrompt blueprint defaults to refine mode', () => {
    const prompt = styleToPrompt('blueprint')
    expect(prompt).toContain('底图')
    expect(STYLE_EDIT_SCALE.blueprint).toBeGreaterThan(STYLE_EDIT_SCALE.simplify)
  })

  it('maps legacy style ids to simplify', () => {
    expect(resolveAiStyle('cartoon')).toBe('simplify')
    expect(resolveAiStyle('sketch')).toBe('simplify')
    expect(resolveAiStyle('flat')).toBe('simplify')
    expect(styleToPrompt('cartoon')).toBe(STYLE_PROMPTS.simplify)
  })

  it('covers all non-blueprint styles', () => {
    for (const style of Object.keys(STYLE_PROMPTS)) {
      const prompt = styleToPrompt(style)
      expect(prompt.length).toBeGreaterThan(40)
      expect(prompt.length).toBeLessThan(400)
      expect(prompt).toMatch(/拼豆|透明|原图|色块/)
    }
  })

  it('uses lower scale for enhance to preserve original on Visual path', () => {
    expect(styleEditScale('enhance')).toBeLessThan(styleEditScale('simplify'))
    expect(STYLE_EDIT_SCALE.enhance).toBe(0.32)
  })
})
