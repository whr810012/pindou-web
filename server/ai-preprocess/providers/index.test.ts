import { describe, expect, it } from 'vitest'
import { DEFAULT_JIMENG_MODEL } from '../jimeng'
import { resolveProviderId } from './index'

describe('resolveProviderId', () => {
  it('defaults bearer credentials to volcengine-ark', () => {
    expect(
      resolveProviderId({
        credentials: { type: 'bearer', apiKey: 'sk-test' },
        image: '',
        style: 'cartoon',
      }),
    ).toBe('volcengine-ark')
  })

  it('defaults aksk credentials to volcengine-visual', () => {
    expect(
      resolveProviderId({
        credentials: {
          type: 'aksk',
          accessKeyId: 'AKLT',
          secretAccessKey: 'secret',
        },
        image: '',
        style: 'cartoon',
      }),
    ).toBe('volcengine-visual')
  })

  it('honors explicit openai-compatible provider', () => {
    expect(
      resolveProviderId({
        credentials: { type: 'bearer', apiKey: 'sk-test' },
        provider: 'openai-compatible',
        image: '',
        style: 'cartoon',
      }),
    ).toBe('openai-compatible')
  })
})

describe('DEFAULT_JIMENG_MODEL', () => {
  it('points at Seedream 5.5', () => {
    expect(DEFAULT_JIMENG_MODEL).toBe('doubao-seedream-5-5-261028')
  })
})
