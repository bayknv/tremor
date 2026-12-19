import { readFileSync } from 'node:fs';
import pg from 'pg';
const { Client } = pg;

const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is not set'); process.exit(1); }

const client = new Client({
  connectionString: url,
  ssl: url.includes('neon.tech') || url.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined,
});
await client.connect();
const sql = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
await client.query(sql);
const { rows } = await client.query("select table_name from information_schema.tables where table_schema='public' order by 1");
console.log('tables:', rows.map((r) => r.table_name).join(', '));
await client.end();
