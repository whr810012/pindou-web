/// <reference types="@cloudflare/workers-types" />
import { corsHeaders, handleAiPreprocess } from '../../../server/ai-preprocess/handler'

interface Env {
  ALLOWED_ORIGIN?: string
  JIMENG_API_KEY?: string
  JIMENG_ACCESS_KEY_ID?: string
  JIMENG_SECRET_ACCESS_KEY?: string
  JIMENG_ENDPOINT?: string
  JIMENG_MODEL?: string
  JIMENG_VISUAL_REQ_KEY?: string
  JIMENG_PROVIDER?: string
  JIMENG_OPENAI_COMPAT_ENDPOINT?: string
}

function resolveAllowedOrigin(env: Env, requestOrigin: string | null): string {
  const configured = env.ALLOWED_ORIGIN?.trim()
  if (!configured || configured === '*') return '*'
  if (requestOrigin && configured.split(',').map((s) => s.trim()).includes(requestOrigin)) {
    return requestOrigin
  }
  return configured.split(',')[0]?.trim() || '*'
}

async function handle(context: EventContext<Env, any, Record<string, unknown>>): Promise<Response> {
  const allowedOrigin = resolveAllowedOrigin(context.env, context.request.headers.get('Origin'))

  if (context.request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(allowedOrigin) })
  }

  if (context.request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405,
      headers: corsHeaders(allowedOrigin),
    })
  }

  try {
    const body = await context.request.json()
    const result = await handleAiPreprocess(body, {
      jimengApiKey: context.env.JIMENG_API_KEY,
      jimengAccessKeyId: context.env.JIMENG_ACCESS_KEY_ID,
      jimengSecretAccessKey: context.env.JIMENG_SECRET_ACCESS_KEY,
      jimengEndpoint: context.env.JIMENG_ENDPOINT,
      jimengModel: context.env.JIMENG_MODEL,
      jimengVisualReqKey: context.env.JIMENG_VISUAL_REQ_KEY,
      jimengProvider: context.env.JIMENG_PROVIDER as
        | 'volcengine-ark'
        | 'volcengine-visual'
        | 'openai-compatible'
        | undefined,
      openaiCompatEndpoint: context.env.JIMENG_OPENAI_COMPAT_ENDPOINT,
      allowedOrigin,
    })

    return new Response(JSON.stringify(result.body), {
      status: result.status,
      headers: corsHeaders(allowedOrigin),
    })
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : 'internal error',
      }),
      { status: 500, headers: corsHeaders(allowedOrigin) },
    )
  }
}

export const onRequest = handle
