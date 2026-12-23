// ลง migration ตามลำดับเลข ครั้งเดียวต่อไฟล์ และจดไว้ใน eco_migrations
//   npm run migrate -- --check           ดูว่าเหลือไฟล์ไหน ไม่แก้อะไร (ออก 1 ถ้ายังเหลือหรือไฟล์ถูกแก้)
//   npm run migrate -- --baseline=020    ฐานที่ลงด้วยมือมาก่อน: จดว่าลงถึงเลขนี้แล้ว โดยไม่รันซ้ำ
//   npm run migrate                      ลงไฟล์ที่เหลือ
//   --preview                            ใช้ตอน Vercel build: ลงเฉพาะเมื่อ VERCEL_ENV=preview และไม่ใช่ฐานที่ผ่าน --baseline (production)
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import pg from 'pg';

export type Step = { name: string; sql: string; sum: string };
const DRAFT = new Set(['002_rnd_draft.sql']); // ร่าง R&D ยังไม่ใช้จริง
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export function steps(dir = new URL('../sql/', import.meta.url)): Step[] {
  const names = readdirSync(dir).filter((f) => /^\d{3}_.+\.sql$/.test(f) && !DRAFT.has(f)).sort();
  const twice = names.find((n, i) => i > 0 && n.slice(0, 3) === names[i - 1].slice(0, 3));
  if (twice) throw new Error(`เลข migration ซ้ำ: ${twice}`);
  return names.map((name) => { const sql = readFileSync(new URL(name, dir), 'utf8'); return { name, sql, sum: sha(sql) }; });
}

export async function migrate(db: pg.ClientBase, list: Step[], opt: { check?: boolean; baseline?: string; preview?: boolean } = {}) {
  const has = async (t: string) => (await db.query('select to_regclass($1) is not null as ok', ['public.' + t])).rows[0].ok as boolean;
  const look = async () => {
    const rows = (await has('eco_migrations')) ? (await db.query('select name, sum from eco_migrations')).rows : [];
    const seen = new Map<string, string>(rows.map((r) => [r.name, r.sum]));
    return { any: seen.size > 0, left: list.filter((s) => !seen.has(s.name)), changed: list.filter((s) => seen.has(s.name) && seen.get(s.name) !== s.sum).map((s) => s.name) };
  };
  if (opt.check) { const { left, changed } = await look(); return { done: [] as string[], left: left.map((s) => s.name), changed }; }
  await db.query("select pg_advisory_lock(hashtext('eco_migrations'))"); // สองเครื่องสั่งพร้อมกัน: เครื่องหลังรอ
  try {
    const now = await look(), done: string[] = [];
    if (opt.preview && now.any && (await db.query('select 1 from eco_migrations where baseline limit 1')).rowCount) throw new Error('Preview ต่อกับฐาน production อยู่ ไม่ลง migration · ตั้ง DATABASE_URL ของ Preview ใหม่');
    if (now.changed.length) throw new Error(`ไฟล์ที่ลงแล้วถูกแก้: ${now.changed.join(', ')} · ให้เพิ่มไฟล์เลขถัดไปแทน`);
    if (opt.baseline !== undefined) {
      if (now.any) throw new Error('ฐานนี้มีบันทึกแล้ว ใช้ --baseline ซ้ำไม่ได้');
      if (!(await has('eco_accounts'))) throw new Error('ฐานนี้ยังว่าง ไม่ต้องใช้ --baseline');
      if (!list.some((s) => s.name.startsWith(opt.baseline + '_'))) throw new Error(`ไม่มี migration เลข ${opt.baseline}`);
    } else if (!now.any && (await has('eco_accounts'))) throw new Error('ฐานนี้เคยลงด้วยมือแต่ไม่มีบันทึก · ตรวจว่าลงถึงเลขไหน แล้วใช้ --baseline=<เลข>');
    const todo = opt.baseline === undefined ? now.left : now.left.filter((s) => s.name.slice(0, 3) <= opt.baseline!);
    await db.query('begin');
    try {
      await db.query('create table if not exists eco_migrations (name text primary key, sum text not null, baseline boolean not null default false, at timestamptz not null default now())');
      await db.query('alter table eco_migrations enable row level security');
      await db.query('commit');
    } catch (e) { await db.query('rollback'); throw e; }
    for (const s of todo) {
      await db.query('begin');
      try {
        if (opt.baseline === undefined) await db.query(s.sql);
        await db.query('insert into eco_migrations (name, sum, baseline) values ($1,$2,$3)', [s.name, s.sum, opt.baseline !== undefined]);
        await db.query('commit'); done.push(s.name);
      } catch (e) { await db.query('rollback'); throw new Error(`${s.name} ไม่สำเร็จ และย้อนกลับไฟล์นี้แล้ว: ${(e as Error).message}`, { cause: e }); }
    }
    return { done, left: (await look()).left.map((s) => s.name), changed: [] as string[] };
  } finally { await db.query("select pg_advisory_unlock(hashtext('eco_migrations'))"); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), base = args.find((a) => a.startsWith('--baseline='))?.slice(11), preview = args.includes('--preview');
  if (preview && process.env.VERCEL_ENV !== 'preview') { console.log('ไม่ใช่ Preview: ไม่ลง migration'); process.exit(0); }
  const url = preview ? process.env.DATABASE_URL?.replace('-pooler.', '.') : process.env.DATABASE_URL;
  const odd = args.find((a) => a !== '--check' && a !== '--preview' && !/^--baseline=\d{3}$/.test(a));
  if (odd || !url || (args.length > 1)) { console.error(odd ? `ไม่รู้จัก ${odd}` : !url ? 'ต้องตั้ง DATABASE_URL' : 'ใช้ทีละตัวเลือก'); process.exit(2); }
  // advisory lock อยู่กับ session: ต้องต่อตรง ไม่ผ่าน pooler ของ Neon
  if (/-pooler\./.test(url)) { console.error('ใช้ DATABASE_URL แบบต่อตรง (host ที่ไม่มี -pooler)'); process.exit(2); }
  const db = new pg.Client({ connectionString: url.replace(/([?&])sslmode=(require|prefer|verify-ca)\b/, '$1sslmode=verify-full') });
  try {
    await db.connect();
    const check = args.includes('--check'), r = await migrate(db, steps(), { check, baseline: base, preview });
    console.log(`${new URL(url).hostname}\n${base ? 'จดแล้ว' : 'ลงแล้ว'}: ${r.done.join(', ') || '-'}\nเหลือ: ${r.left.join(', ') || '-'}${r.changed.length ? `\nถูกแก้หลังลง: ${r.changed.join(', ')}` : ''}`);
    if (check && (r.left.length || r.changed.length)) process.exitCode = 1;
  } catch (e) { console.error((e as Error).message); process.exitCode = 1; } finally { await db.end(); }
}
