import { describe, expect, it } from 'vitest'
import { STYLE_EDIT_SCALE, STYLE_PROMPTS, styleEditScale, styleToPrompt } from './prompts'

describe('styleToPrompt', () => {
  it('uses change-then-preserve structure for Seedream 5.5', () => {
    const prompt = styleToPrompt('cartoon')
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

  it('covers all styles with bead output constraints', () => {
    for (const style of Object.keys(STYLE_PROMPTS)) {
      const prompt = styleToPrompt(style)
      expect(prompt.length).toBeGreaterThan(40)
      expect(prompt.length).toBeLessThan(400)
      expect(prompt).toMatch(/纯色|轮廓|拼豆/)
    }
  })

  it('uses lower scale for enhance to preserve original on Visual path', () => {
    expect(styleEditScale('enhance')).toBeLessThan(styleEditScale('flat'))
    expect(STYLE_EDIT_SCALE.enhance).toBe(0.35)
  })
})
