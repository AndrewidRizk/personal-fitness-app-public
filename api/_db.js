import mysql from 'mysql2/promise'

// Reuse the pool across hot-reloads in Vercel serverless functions
let pool

function getPool() {
  if (pool) return pool
  pool = mysql.createPool({
    host:     process.env.DB_HOST,
    user:     process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port:     Number(process.env.DB_PORT || 3306),
    waitForConnections: true,
    connectionLimit:    5,
    queueLimit:         0,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  })
  return pool
}

// Auto-create all tables on first call
let initialized = false
export async function getDB() {
  const db = getPool()
  if (initialized) return db
  initialized = true

  await db.execute(`
    CREATE TABLE IF NOT EXISTS sessions (
      id              VARCHAR(64)  PRIMARY KEY,
      sport           VARCHAR(32)  NOT NULL DEFAULT 'gym',
      name            VARCHAR(128) DEFAULT NULL,
      date            DATETIME     NOT NULL,
      duration        INT          DEFAULT 0,
      completed       TINYINT(1)   DEFAULT 0,
      exercises       JSON         DEFAULT NULL,
      notes           TEXT         DEFAULT NULL,
      distance        FLOAT        DEFAULT NULL,
      distance_unit   VARCHAR(8)   DEFAULT NULL,
      pace            FLOAT        DEFAULT NULL,
      treadmill       TINYINT(1)   DEFAULT 0,
      score           VARCHAR(64)  DEFAULT NULL,
      opponent        VARCHAR(128) DEFAULT NULL,
      intensity       INT          DEFAULT NULL,
      calories_burned INT          DEFAULT NULL,
      created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
    )
  `)

  // Auto-migrate: add calories_burned column if it doesn't exist yet
  await db.execute(`
    ALTER TABLE sessions ADD COLUMN IF NOT EXISTS calories_burned INT DEFAULT NULL
  `).catch(() => {
    // Older MySQL (<8.0) doesn't support IF NOT EXISTS on ALTER — ignore error
  })

  await db.execute(`
    CREATE TABLE IF NOT EXISTS prs (
      exercise_name VARCHAR(128) PRIMARY KEY,
      weight        FLOAT        NOT NULL,
      reps          INT          NOT NULL,
      e1rm          FLOAT        NOT NULL,
      date          DATETIME     NOT NULL,
      updated_at    TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS body_stats (
      id         VARCHAR(64) PRIMARY KEY,
      date       DATETIME    NOT NULL,
      weight     FLOAT       DEFAULT NULL,
      bodyfat    FLOAT       DEFAULT NULL,
      notes      TEXT        DEFAULT NULL,
      created_at TIMESTAMP   DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS settings (
      \`key\`    VARCHAR(64)  PRIMARY KEY,
      value   TEXT         NOT NULL,
      updated_at TIMESTAMP  DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS templates (
      id         VARCHAR(64)  PRIMARY KEY,
      name       VARCHAR(128) NOT NULL,
      exercises  JSON         NOT NULL,
      created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
    )
  `)

  return db
}

// Convenience: run a query and return rows
export async function query(sql, params = []) {
  const db = await getDB()
  const [rows] = await db.execute(sql, params)
  return rows
}

// CORS headers helper — call in every handler
export function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
}
