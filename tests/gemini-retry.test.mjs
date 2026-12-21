import assert from 'node:assert/strict'
import test from 'node:test'

let handler
let geminiStatuses = []
let quotaCalls = 0
let geminiCalls = 0

globalThis.Deno = {
  env: { get: name => ({
    GEMINI_API_KEY: 'test-key',
    GEMINI_MODEL: 'test-model',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'test-anon'
  })[name] },
  serve: callback => { handler = callback }
}

globalThis.fetch = async url => {
  if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'test-user' })
  if (url.endsWith('/rpc/consume_chat_quota')) {
    quotaCalls++
    return Response.json(true)
  }
  geminiCalls++
  const status = geminiStatuses.shift()
  return status === 200
    ? Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ source: -1, answer: 'Hello!' }) }] } }] })
    : Response.json({ error: 'unavailable' }, { status })
}

await import('../supabase/functions/eduvista-chat/index.ts')

const request = () => new Request('https://example.supabase.co/functions/v1/eduvista-chat', {
  method: 'POST', headers: { authorization: 'Bearer test-token' }, body: JSON.stringify({ question: 'Hello?' })
})

test('retries 503 twice without consuming extra quota', async () => {
  geminiStatuses = [503, 503, 200]
  quotaCalls = geminiCalls = 0
  const response = await handler(request())
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { answer: 'Hello!', url: null })
  assert.equal(geminiCalls, 3)
  assert.equal(quotaCalls, 1)
})

test('reports persistent overload without retrying indefinitely', async () => {
  geminiStatuses = [503, 503, 503]
  quotaCalls = geminiCalls = 0
  const response = await handler(request())
  assert.equal(response.status, 503)
  assert.equal((await response.json()).error, 'GEMINI_OVERLOADED')
  assert.equal(geminiCalls, 3)
  assert.equal(quotaCalls, 1)
})
