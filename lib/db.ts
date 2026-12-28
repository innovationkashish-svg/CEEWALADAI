import dotenv from "dotenv";
import { Pool } from "pg";
import { SCHEMA_SQL } from "./schema.js";
import { SUPABASE_ROOT_CA } from "./supabase-ca.js";

dotenv.config();

export type RowDataPacket = Record<string, any>;

const isSupabaseHost = (value: string) => {
  try {
    return /\.supabase\.(com|co)$/.test(new URL(value).hostname);
  } catch {
    return false;
  }
};

let pool: Pool | null = null;
let initPromise: Promise<void> | null = null;

/** Queries are written with "?" placeholders; Postgres wants $1, $2... */
const adaptSql = (sql: string) => {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
};

/** Supabase's transaction pooler (6543) suits serverless; its session pooler (5432) runs out of slots. */
const normalizeSupabasePoolerUrl = (value: string) => {
  try {
    const url = new URL(value);
    if (url.hostname.includes("pooler.supabase.com") && url.port === "5432") {
      url.port = "6543";
      return url.toString();
    }
  } catch { /* not a URL: let pg report it */ }
  return value;
};

const getPool = () => {
  if (pool) return pool;
  const url = process.env.SUPABASE_DB_URL?.trim() || process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("The database is not configured. Set SUPABASE_DB_URL.");
  const sslOff = String(process.env.SUPABASE_SSL ?? "true").toLowerCase() === "false";
  const verify = String(process.env.SUPABASE_SSL_REJECT_UNAUTHORIZED ?? "true").toLowerCase() !== "false";
  pool = new Pool({
    connectionString: normalizeSupabasePoolerUrl(url),
    ssl: sslOff ? false : { rejectUnauthorized: verify, ...(isSupabaseHost(url) ? { ca: SUPABASE_ROOT_CA } : {}) },
    max: Number(process.env.POSTGRES_POOL_MAX || 1),
  });
  pool.on("error", (error) => console.error("Unexpected idle Postgres connection error", error.message));
  return pool;
};

/** Creates any missing tables. Runs once per server start. */
export const initDatabase = () => {
  initPromise ??= getPool().query(SCHEMA_SQL).then(() => undefined)
    .catch((error) => { initPromise = null; throw error; });
  return initPromise;
};

export const execute = (sql: string, params: unknown[] = []) => getPool().query(adaptSql(sql), params);

export const queryRows = async <T extends RowDataPacket = RowDataPacket>(sql: string, params: unknown[] = []) =>
  (await execute(sql, params)).rows as T[];

export const queryOne = async <T extends RowDataPacket = RowDataPacket>(sql: string, params: unknown[] = []) =>
  (await queryRows<T>(sql, params))[0] || null;
