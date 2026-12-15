# Optional Gemini answers

The floating assistant works using the bundled catalogue and local retrieval by default. Visitors can drag its launcher, move it with the arrow keys while focused, and press Home or Reset position to place it at the lower left again.

1. Apply supabase/migrations/20261215010000_chat_quota.sql to your development Supabase project after the community migration.
2. In the Supabase dashboard, open Edge Functions → Secrets. Set GEMINI_API_KEY to your Google AI Studio API key and GEMINI_MODEL to a text generation model enabled for your key. Both settings belong on the server.
3. From the project root, run `supabase functions deploy eduvista-chat --project-ref YOUR_PROJECT_REF --no-verify-jwt` when you are ready to deploy. The function explicitly validates the bearer token against Supabase Auth before it consumes quota or calls Google. The CLI bundles its import of src/catalog.js from the project.
4. Set PUBLIC_GEMINI_ENABLED=true alongside your existing public Supabase URL and publishable key in the frontend environment and rebuild.
5. Sign in, open Ask EduVista, select Use Gemini, and submit a question. This sends the current question to Google with catalogue summaries. Gemini can answer general questions without an official source; relevant catalogue answers include an official link. Each user has 15 requests per UTC day. Set provider budgets and project quotas for an overall spending limit. When Gemini is selected, sign-in, quota, configuration, and provider errors appear in the chat instead of silently switching to a local answer. Uncheck Use Gemini to search local guides.

If Google returns HTTP 503, its service is temporarily overloaded. The Edge Function retries twice with short backoff and returns a clear message if it is still unavailable. A single question consumes one daily quota entry regardless of retry attempts; try again later if the error continues.
