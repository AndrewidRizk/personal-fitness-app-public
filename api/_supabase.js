import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const anonKey = process.env.VITE_SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

// Server-side client that respects RLS — extracts the user's JWT from the
// Authorization header and scopes all queries to that user automatically.
export function createServerClient(req) {
  const authHeader = req?.headers?.authorization || ''
  const token = authHeader.replace('Bearer ', '').trim()

  return createClient(url, anonKey, {
    global: { headers: token ? { Authorization: `Bearer ${token}` } : {} },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

// Admin client — bypasses RLS. Only used by trusted migration scripts.
// Never import this from frontend code.
export function createAdminClient() {
  if (!serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set')
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
