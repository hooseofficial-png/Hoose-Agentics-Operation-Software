// ตรวจกับ Claude ของจริงก่อนเปิดระบบ:  ANTHROPIC_API_KEY=... DATABASE_URL=... npm run check
// ใช้เงินจริงไม่ถึง 0.01 USD · ไม่พิมพ์ key ออกหน้าจอ
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { health, think } from '../src/brain.ts';
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL }), h = await health(db, process.env); console.log(h);
if (!h.ready) { console.log('ยังไม่พร้อม:', !h.database ? 'ฐานข้อมูล' : !h.key ? 'API key' : !h.enabled ? 'ยังไม่เปิดใน eco_ai_settings' : 'บางโมเดลใช้ไม่ได้'); await db.end(); process.exit(1); }
const id = randomUUID(); await db.query("insert into eco_accounts (id, plan) values ($1, 'owner')", [id]);
const r = await think(db, process.env, { requestId: randomUUID(), accountId: id, action: 'ask', text: 'สวัสดี ตอบสั้น ๆ ว่าพร้อมทำงานไหม' }); console.log(r);
await db.query('delete from eco_accounts where id = $1', [id]); await db.end(); process.exit(r.ok ? 0 : 1);
