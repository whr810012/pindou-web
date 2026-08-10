/// <reference types="@cloudflare/workers-types" />
import { corsHeaders, handleXhsParse } from '../../../server/xhs-parse/handler.js'

interface Env {
  ALLOWED_ORIGIN?: string
  XHS_MOCK?: string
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
    const result = await handleXhsParse(body, {
      mock: context.env.XHS_MOCK === 'true',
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
