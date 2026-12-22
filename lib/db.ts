// Postgres (Neon) ผ่าน DATABASE_URL · ใช้ร่วมกันทั้งแอป
import pg from 'pg';
const g = globalThis as unknown as { __ecoPool?: pg.Pool };
export const db = g.__ecoPool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 10_000 });
export const one = async <T = any>(sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows[0] as T | undefined;
export const all = async <T = any>(sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows as T[];
