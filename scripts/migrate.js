#!/usr/bin/env node
/**
 * migrate.js — Import existing MySQL data into Supabase under your user account.
 *
 * Usage:
 *   DRY_RUN=true  node scripts/migrate.js   # preview only, no writes
 *   DRY_RUN=false node scripts/migrate.js   # real import
 *
 * Required env (in .env.prod):
 *   VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 *   DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, DB_PORT
 *   MIGRATE_USER_EMAIL — email of your Supabase account to import data under
 */

import { createClient } from '@supabase/supabase-js'
import mysql from 'mysql2/promise'
import { config } from 'dotenv'

// Load .env.prod explicitly
config({ path: '.env.prod' })

const DRY_RUN = process.env.DRY_RUN !== 'false'
const MIGRATE_EMAIL = process.env.MIGRATE_USER_EMAIL

if (!MIGRATE_EMAIL) {
  console.error('ERROR: Set MIGRATE_USER_EMAIL in .env.prod to the email of your Supabase account.')
  process.exit(1)
}

// ── Clients ───────────────────────────────────────────────────────────────────
const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
)

const mysqlPool = mysql.createPool({
  host:     process.env.DB_HOST,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port:     Number(process.env.DB_PORT || 3306),
  ssl:      process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
})

// ── Helpers ───────────────────────────────────────────────────────────────────
function log(...args) { console.log('[migrate]', ...args) }
function warn(...args) { console.warn('[WARN]', ...args) }

async function mysqlQuery(sql, params = []) {
  const [rows] = await mysqlPool.execute(sql, params)
  return rows
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  log(`Mode: ${DRY_RUN ? 'DRY RUN (no writes)' : 'LIVE IMPORT'}`)
  log(`Target account: ${MIGRATE_EMAIL}`)

  // 1. Look up the Supabase user
  log('\n── Step 1: Resolving Supabase user ──')
  const { data: { users }, error: listErr } = await supabase.auth.admin.listUsers()
  if (listErr) { console.error(listErr); process.exit(1) }
  const targetUser = users.find(u => u.email === MIGRATE_EMAIL)
  if (!targetUser) {
    console.error(`No Supabase user found with email "${MIGRATE_EMAIL}". Sign up first.`)
    process.exit(1)
  }
  const userId = targetUser.id
  log(`Found user: ${userId} (${MIGRATE_EMAIL})`)

  // 2. Read source data from MySQL
  log('\n── Step 2: Reading source data from MySQL ──')
  const [sessions, prs, bodyStats, settings, templates] = await Promise.all([
    mysqlQuery('SELECT * FROM sessions'),
    mysqlQuery('SELECT * FROM prs'),
    mysqlQuery('SELECT * FROM body_stats'),
    mysqlQuery('SELECT `key`, value FROM settings'),
    mysqlQuery('SELECT * FROM templates'),
  ])

  log(`  sessions:   ${sessions.length} rows`)
  log(`  prs:        ${prs.length} rows`)
  log(`  body_stats: ${bodyStats.length} rows`)
  log(`  settings:   ${settings.length} rows`)
  log(`  templates:  ${templates.length} rows`)

  // 3. Check existing Supabase data
  log('\n── Step 3: Checking existing Supabase data ──')
  const [existSessions, existPrs, existBodyStats, existSettings, existTemplates] = await Promise.all([
    supabase.from('sessions').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('prs').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('body_stats').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('settings').select('user_id').eq('user_id', userId).maybeSingle(),
    supabase.from('templates').select('id', { count: 'exact', head: true }).eq('user_id', userId),
  ])
  log(`  sessions already in Supabase:   ${existSessions.count ?? 0}`)
  log(`  prs already in Supabase:        ${existPrs.count ?? 0}`)
  log(`  body_stats already in Supabase: ${existBodyStats.count ?? 0}`)
  log(`  settings row exists:            ${existSettings.data ? 'yes' : 'no'}`)
  log(`  templates already in Supabase:  ${existTemplates.count ?? 0}`)

  // 4. Show mapping plan
  log('\n── Step 4: Migration plan ──')
  log(`  All ${sessions.length} sessions → sessions table (user_id = ${userId})`)
  log(`  All ${prs.length} PRs → prs table (user_id = ${userId})`)
  log(`  All ${bodyStats.length} body_stats → body_stats table`)
  log(`  ${settings.length} settings keys → settings table (merged JSON)`)
  log(`  All ${templates.length} templates → templates table`)
  log('  Progress photos: run separately (IndexedDB → Supabase Storage)')

  if (DRY_RUN) {
    log('\nDRY RUN complete — no data was written.')
    log('Run with DRY_RUN=false to execute the real import.')
    await mysqlPool.end()
    return
  }

  // 5. Import sessions
  log('\n── Step 5: Importing sessions ──')
  let sessionOk = 0
  for (const s of sessions) {
    const row = {
      id:             s.id,
      user_id:        userId,
      sport:          s.sport || 'gym',
      name:           s.name || null,
      date:           s.date instanceof Date ? s.date.toISOString() : s.date,
      duration:       s.duration || 0,
      completed:      Boolean(s.completed),
      exercises:      typeof s.exercises === 'string' ? JSON.parse(s.exercises) : (s.exercises || []),
      notes:          s.notes || null,
      distance:       s.distance || null,
      distance_unit:  s.distance_unit || null,
      pace:           s.pace || null,
      treadmill:      Boolean(s.treadmill),
      score:          s.score || null,
      opponent:       s.opponent || null,
      intensity:      s.intensity || null,
      calories_burned: s.calories_burned != null ? Number(s.calories_burned) : null,
    }
    const { error } = await supabase.from('sessions').upsert(row, { onConflict: 'id' })
    if (error) { warn(`session ${s.id}: ${error.message}`) }
    else sessionOk++
  }
  log(`  ✓ ${sessionOk}/${sessions.length} sessions imported`)

  // 6. Import PRs
  log('\n── Step 6: Importing PRs ──')
  let prOk = 0
  for (const p of prs) {
    const { error } = await supabase.from('prs').upsert({
      user_id:       userId,
      exercise_name: p.exercise_name,
      weight:        p.weight,
      reps:          p.reps,
      e1rm:          p.e1rm,
      date:          p.date instanceof Date ? p.date.toISOString() : p.date,
    }, { onConflict: 'user_id,exercise_name' })
    if (error) { warn(`PR ${p.exercise_name}: ${error.message}`) }
    else prOk++
  }
  log(`  ✓ ${prOk}/${prs.length} PRs imported`)

  // 7. Import body stats
  log('\n── Step 7: Importing body_stats ──')
  let bsOk = 0
  for (const b of bodyStats) {
    const { error } = await supabase.from('body_stats').upsert({
      id:      b.id,
      user_id: userId,
      date:    b.date instanceof Date ? b.date.toISOString() : b.date,
      weight:  b.weight ?? null,
      bodyfat: b.bodyfat ?? null,
      notes:   b.notes || null,
    }, { onConflict: 'id' })
    if (error) { warn(`body_stat ${b.id}: ${error.message}`) }
    else bsOk++
  }
  log(`  ✓ ${bsOk}/${bodyStats.length} body_stats imported`)

  // 8. Import settings (merge all key-value rows into one JSON object)
  log('\n── Step 8: Importing settings ──')
  const settingsObj = {}
  for (const row of settings) {
    try { settingsObj[row.key] = JSON.parse(row.value) } catch { settingsObj[row.key] = row.value }
  }
  const { error: settingsErr } = await supabase.from('settings').upsert(
    { user_id: userId, data: settingsObj },
    { onConflict: 'user_id' }
  )
  if (settingsErr) { warn(`settings: ${settingsErr.message}`) }
  else log(`  ✓ Settings imported (${Object.keys(settingsObj).length} keys)`)

  // 9. Import templates
  log('\n── Step 9: Importing templates ──')
  let tmplOk = 0
  for (const t of templates) {
    const { error } = await supabase.from('templates').upsert({
      id:        t.id,
      user_id:   userId,
      name:      t.name,
      exercises: typeof t.exercises === 'string' ? JSON.parse(t.exercises) : (t.exercises || []),
    }, { onConflict: 'id' })
    if (error) { warn(`template ${t.id}: ${error.message}`) }
    else tmplOk++
  }
  log(`  ✓ ${tmplOk}/${templates.length} templates imported`)

  // 10. Summary
  log('\n══════════════════════════════════════════')
  log('Migration complete!')
  log(`  sessions:   ${sessionOk}/${sessions.length}`)
  log(`  PRs:        ${prOk}/${prs.length}`)
  log(`  body_stats: ${bsOk}/${bodyStats.length}`)
  log(`  settings:   ${Object.keys(settingsObj).length} keys`)
  log(`  templates:  ${tmplOk}/${templates.length}`)
  log('══════════════════════════════════════════')
  log('NOTE: Progress photos must be migrated separately.')
  log('      Run scripts/migrate-photos.js after the main import.')

  await mysqlPool.end()
}

main().catch(err => {
  console.error('Fatal:', err)
  process.exit(1)
})
