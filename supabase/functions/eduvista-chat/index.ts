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

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response(null, { headers })
  if (request.method !== "POST") return reply({}, 405)
  const authorization = request.headers.get("authorization") || ""
  if (!/^Bearer [^ ]+$/i.test(authorization)) return reply({}, 401)
  const apiKey = Deno.env.get("GEMINI_API_KEY")
  const model = Deno.env.get("GEMINI_MODEL")
  if (!apiKey || !model || !/^[a-z0-9.-]+$/i.test(model)) return reply({}, 503)
  const upstream = Deno.env.get("SUPABASE_URL")
  const authHeaders = { authorization, apikey: Deno.env.get("SUPABASE_ANON_KEY")! }
  try {
    const user = await fetch(upstream + "/auth/v1/user", {headers:authHeaders})
    if (!user.ok || !(await user.json()).id) return reply({},401)
    const body = await request.json().catch(() => null)
    const question = body?.question
    if (typeof question !== "string" || !question.trim() || question.length > 300) return reply({},400)
    const quota = await fetch(upstream + "/rest/v1/rpc/consume_chat_quota", {
      method:"POST", headers:{...authHeaders,"Content-Type":"application/json"},body:"{}"
    })
    if (!quota.ok) return reply({},503)
    if (await quota.json() !== true) return reply({},429)
    const options = {
      systemInstruction:{ parts:[{ text:"Answer using only one relevant resource from the following numbered catalogue. Return JSON with fields source (zero-based integer, -1 when unsupported) and answer (brief plain text). Do not invent facts or links. Catalogue: "+JSON.stringify(sources.map(([title, summary]: string[], index: number)=>({index,title,summary}))) }] },
      contents:[{role:"user",parts:[{text:question}]}],
      generationConfig:{responseMimeType:"application/json",maxOutputTokens:600}
    }
    const result = await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent", {
      method:"POST",headers:{"x-goog-api-key":apiKey,"Content-Type":"application/json"},
      body:JSON.stringify(options),signal:AbortSignal.timeout(20000)
    })
    if (!result.ok) return reply({},502)
    const data = await result.json()
    const parsed = JSON.parse(data.candidates?.[0]?.content?.parts?.at(-1)?.text || "{}")
    const record = Number.isInteger(parsed.source) && sources[parsed.source]
    if (!record || typeof parsed.answer !== "string" || !parsed.answer.trim()) return reply({},422)
    return reply({answer:parsed.answer.slice(0,1800),url:record[2]})
  } catch {
    return reply({},503)
  }
})
