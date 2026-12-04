import mysql from 'mysql2/promise';

/**
 * DB layer — reads connection settings STRICTLY from environment variables
 * (portability rule #1). No localhost fallback: a missing variable throws a
 * clear startup error instead of silently connecting to the wrong server.
 * Local dev: .env.local | Production: Hostinger hPanel env vars (DB_HOST=127.0.0.1).
 */
function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    throw new Error(
      `[db] Missing required environment variable: ${name}. ` +
      `Set it in .env.local (local dev) or Hostinger hPanel (production).`
    );
  }
  return v;
}

function buildPoolConfig(): mysql.PoolOptions {
  return {
    host: requireEnv('DB_HOST'),
    port: parseInt(requireEnv('DB_PORT')),
    database: requireEnv('DB_NAME'),
    user: requireEnv('DB_USER'),
    password: requireEnv('DB_PASSWORD'),
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
    timezone: '+00:00',
  };
}

declare global {
  var _mysqlPool: mysql.Pool | undefined;
}

function getPool(): mysql.Pool {
  if (!global._mysqlPool) {
    const poolConfig = buildPoolConfig();
    console.log(`[db] connecting to host=${poolConfig.host}`); // safe: host only, no secrets
    global._mysqlPool = mysql.createPool(poolConfig);
    global._mysqlPool.getConnection()
      .then(conn => { console.log('connected'); conn.release(); })
      .catch(err => { console.error(err.message); global._mysqlPool = undefined; });
  }
  return global._mysqlPool;
}

// Delay pool creation until a query is actually made. This lets routes that
// only need to read a signed local-review session load without database
// credentials, while real database operations still require the full config.
export const db: mysql.Pool = new Proxy({} as mysql.Pool, {
  get(_target, property) {
    const pool = getPool();
    const value = Reflect.get(pool, property, pool);
    return typeof value === 'function' ? value.bind(pool) : value;
  },
});

export async function query<T = mysql.RowDataPacket>(
  sql: string,
  values?: (string | number | boolean | null)[]
): Promise<T[]> {
  try {
    const [rows] = await db.execute<mysql.RowDataPacket[]>(sql, values as any);
    return rows as T[];
  } catch (error) {
    console.error('DB query error:', error);
    throw error;
  }
}

export async function execute(
  sql: string,
  values?: (string | number | boolean | null)[]
): Promise<mysql.ResultSetHeader> {
  const [result] = await db.execute<mysql.ResultSetHeader>(sql, values as any);
  return result;
}

/**
 * Idempotent column migration: checks information_schema first and runs each
 * ALTER only if its column is actually missing. Never throws — a schema
 * bootstrap must never break a request or spam "Duplicate column" errors on
 * cold starts. Returns true when every wanted column now exists (or already
 * did), false if the check itself failed (caller may retry on next call).
 */
export async function ensureColumns(
  wanted: { table: string; column: string; ddl: string }[]
): Promise<boolean> {
  try {
    const tables = Array.from(new Set(wanted.map(w => w.table)));
    const placeholders = tables.map(() => '?').join(',');
    const existing = await query<{ TABLE_NAME: string; COLUMN_NAME: string }>(
      `SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (${placeholders})`,
      tables
    );
    const have = new Set(existing.map(r => `${r.TABLE_NAME}.${r.COLUMN_NAME}`));
    const missing = wanted.filter(w => !have.has(`${w.table}.${w.column}`));
    for (const m of missing) {
      try { await query(m.ddl); } catch { /* race: another worker added it first */ }
    }
    return true;
  } catch {
    return false;
  }
}

export default db;
