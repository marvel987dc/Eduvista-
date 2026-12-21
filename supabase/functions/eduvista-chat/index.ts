import { sources } from "../../../src/catalog.js"

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store"
}
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { headers, status })
const failure = (error: string, message: string, status: number) =>
  reply({ error, message }, status)

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response(null, { headers })
  if (request.method !== "POST") return failure("METHOD_NOT_ALLOWED", "Use POST to ask Gemini.", 405)
  const authorization = request.headers.get("authorization") || ""
  if (!/^Bearer [^ ]+$/i.test(authorization)) return failure("AUTH_REQUIRED", "Sign in before using Gemini.", 401)
  const apiKey = Deno.env.get("GEMINI_API_KEY")
  const model = Deno.env.get("GEMINI_MODEL")
  if (!apiKey || !model || !/^[a-z0-9.-]+$/i.test(model)) {
    return failure("GEMINI_NOT_CONFIGURED", "Set GEMINI_API_KEY and a valid GEMINI_MODEL in the Supabase Edge Function secrets.", 503)
  }
  const upstream = Deno.env.get("SUPABASE_URL")
  const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY")
  if (!upstream || !supabaseKey) {
    return failure("SUPABASE_NOT_CONFIGURED", "Supabase URL or API key is missing from the Edge Function environment.", 503)
  }
  const authHeaders = { authorization, apikey: supabaseKey }
  try {
    const user = await fetch(upstream + "/auth/v1/user", {headers:authHeaders})
    if (!user.ok || !(await user.json()).id) return failure("AUTH_INVALID", "Your session is invalid or expired. Sign in again.", 401)
    const body = await request.json().catch(() => null)
    const question = body?.question
    if (typeof question !== "string" || !question.trim() || question.length > 300) {
      return failure("INVALID_QUESTION", "Enter a question of 1 to 300 characters.", 400)
    }
    const quota = await fetch(upstream + "/rest/v1/rpc/consume_chat_quota", {
      method:"POST", headers:{...authHeaders,"Content-Type":"application/json"},body:"{}"
    })
    if (!quota.ok) return failure("QUOTA_UNAVAILABLE", "The chat quota is unavailable. Apply the chat quota migration and try again.", 503)
    if (await quota.json() !== true) return failure("QUOTA_EXCEEDED", "You have reached the daily Gemini question limit. Try again tomorrow.", 429)
    const options = {
      systemInstruction:{ parts:[{ text:"You are EduVista's friendly assistant for international students in Canada. Answer the user's question in brief plain text. When a relevant resource from this numbered catalogue directly supports your answer, set source to its zero-based index and ground any factual institutional or immigration claims in that resource. Otherwise set source to -1 and answer general questions from your knowledge, stating uncertainty where appropriate. Never invent a citation or claim current fees, rules or deadlines without a source. Return JSON with fields source (integer) and answer (string). Catalogue: "+JSON.stringify(sources.map(([title, summary]: string[], index: number)=>({index,title,summary}))) }] },
      contents:[{role:"user",parts:[{text:question}]}],
      generationConfig:{responseMimeType:"application/json",maxOutputTokens:600}
    }
    let result: Response | undefined
    for (let attempt = 0; attempt < 3; attempt++) {
      result = await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent", {
        method:"POST",headers:{"x-goog-api-key":apiKey,"Content-Type":"application/json"},
        body:JSON.stringify(options),signal:AbortSignal.timeout(20000)
      })
      if (result.status !== 503 || attempt === 2) break
      // A provider overload is transient. Retry twice without consuming another user quota.
      await new Promise(resolve => setTimeout(resolve, 500 * 2 ** attempt + Math.random() * 300))
    }
    if (result!.status === 503) return failure("GEMINI_OVERLOADED", "Google Gemini is temporarily overloaded (HTTP 503). Please try again shortly.", 503)
    if (!result!.ok) return failure("GEMINI_API_ERROR", "Google Gemini returned HTTP " + result!.status + ". Check the model name, API key, and Google AI API access.", 502)
    const data = await result!.json()
    const parsed = JSON.parse(data.candidates?.[0]?.content?.parts?.at(-1)?.text || "{}")
    const record = Number.isInteger(parsed.source) && sources[parsed.source]
    if (typeof parsed.answer !== "string" || !parsed.answer.trim()) {
      return failure("GEMINI_INVALID_RESPONSE", "Gemini did not return a usable answer. Check the selected model and Edge Function logs.", 422)
    }
    return reply({answer:parsed.answer.slice(0,1800),url:record ? record[2] : null})
  } catch {
    return failure("GEMINI_SERVICE_ERROR", "The Gemini service could not complete the request. Check the Edge Function logs.", 503)
  }
})
