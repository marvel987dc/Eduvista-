import { createClient } from '@supabase/supabase-js'
const { PUBLIC_SUPABASE_URL: url, PUBLIC_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env
export const db = url && key ? createClient(url, key) : null
