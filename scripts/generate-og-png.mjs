import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const svgPath = join(root, 'public', 'static', 'seo', 'og-cover.svg')
const pngPath = join(root, 'public', 'static', 'seo', 'og-cover.png')

function shouldSkipPlaywright() {
  const flag = process.env.SKIP_PLAYWRIGHT
  return flag === '1' || flag === 'true' || process.env.CF_PAGES === '1'
}

async function generateWithPlaywright() {
  const { chromium } = await import('playwright')
  const svg = readFileSync(svgPath, 'utf8')
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.setContent(
    `<!DOCTYPE html><html><body style="margin:0;background:#5B6CFF">${svg}</body></html>`,
    { waitUntil: 'load' },
  )
  await page.screenshot({ path: pngPath, type: 'png' })
  await browser.close()
}

async function main() {
  if (shouldSkipPlaywright()) {
    console.warn('[og-png] skip Playwright (SKIP_PLAYWRIGHT or CF_PAGES)', {
      hasPng: existsSync(pngPath),
    })
    return
  }

  if (!existsSync(svgPath)) {
    console.error('[og-png] missing', svgPath)
    process.exit(1)
  }

  try {
    await generateWithPlaywright()
    console.log('[og-png] wrote', pngPath)
  } catch (error) {
    // CI / Cloudflare 通常无浏览器；不阻断主构建
    console.warn(
      '[og-png] Playwright unavailable, skip:',
      error instanceof Error ? error.message : error,
    )
  }
}

main().catch((error) => {
  console.error('[og-png] failed:', error.message)
  process.exit(1)
})
