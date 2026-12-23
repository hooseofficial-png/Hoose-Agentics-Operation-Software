// ย้ายข้อมูล GHOLA จากฐานเดิมไปฐานใหม่ · ต้นทางเปิดแบบอ่านอย่างเดียวเสมอ · พิมพ์เฉพาะยอด ไม่พิมพ์ข้อมูลหรือคีย์
// SOURCE_DATABASE_URL=… TARGET_DATABASE_URL=… node server/scripts/ghola-migrate.ts --to <host ของปลายทาง> [--offer]
import { readFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import pg from 'pg';
const file = (f: string) => readFileSync(new URL('../sql/ghola/' + f, import.meta.url), 'utf8'), arg = (n: string) => { const i = process.argv.indexOf(n); return i < 0 ? '' : process.argv[i + 1] ?? ''; };
const S = process.env.SOURCE_DATABASE_URL, T = process.env.TARGET_DATABASE_URL; if (!S || !T) throw new Error('ต้องตั้ง SOURCE_DATABASE_URL และ TARGET_DATABASE_URL');
const id = (u: string) => { const x = new URL(u); return x.host + x.pathname; }; if (id(S) === id(T)) throw new Error('ต้นทางและปลายทางเป็นฐานเดียวกัน'); if (arg('--to') !== new URL(T).hostname) throw new Error('ระบุ --to ให้ตรงกับ host ของปลายทาง เพื่อยืนยันว่าเขียนถูกฐาน');
const src = new pg.Client({ connectionString: S, options: '-c default_transaction_read_only=on -c timezone=UTC' }), dst = new pg.Client({ connectionString: T });
await src.connect(); await dst.connect();
try {
  if ((await dst.query("select to_regclass('public.eco_accounts') as t")).rows[0].t) throw new Error('ปลายทางมีตารางของแอปอื่น หยุดไว้ก่อน');
  for (const f of ['001_core.sql', '002_runtime_role.sql', 'migrate/import.sql']) await dst.query(file(f));
  const doc = (await src.query(file('migrate/export.sql'))).rows[0].doc; console.log(JSON.stringify((await dst.query('select gh_migrate.load($1) as r', [JSON.stringify(doc)])).rows[0].r, null, 2));
  if (process.argv.includes('--offer')) for (const a of (await dst.query("select new_id, evidence from gh_migrate.account_map where status = 'moved'")).rows) { const t = randomBytes(32).toString('base64url'); await dst.query('select gh_migrate.offer($1,$2)', [a.new_id, createHash('sha256').update(t).digest('hex')]); console.log('ลิงก์รับสิทธิ์ (ใช้ครั้งเดียว 7 วัน)', JSON.stringify(a.evidence), '→ /ghola#claim=' + t); }
} finally { await src.end(); await dst.end(); }
