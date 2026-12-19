import { Pool } from 'pg';

const globalForDb = globalThis as unknown as { __tremorPool?: Pool };

export function pool(): Pool {
  if (!globalForDb.__tremorPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is not set');
    globalForDb.__tremorPool = new Pool({
      connectionString,
      max: 4,
      idleTimeoutMillis: 8000,
      connectionTimeoutMillis: 12000,
      ssl: connectionString.includes('sslmode=require') || connectionString.includes('neon.tech')
        ? { rejectUnauthorized: false }
        : undefined,
    });
  }
  return globalForDb.__tremorPool;
}

export async function q<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool().query(sql, params as any[]);
  return res.rows as T[];
}

export async function one<T = any>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(sql, params);
  return rows[0] ?? null;
}
