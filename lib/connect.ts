// ดึงข้อมูลจากระบบที่ Authorize ไว้ · ต่ออายุ token เองเมื่อหมด
import { db, one } from './db';
import { seal, open } from './seal';
import { PROV, tokenCall, allowed, revoke } from './oauth';
import { planOf } from '@/server/src/owner';
import { scan } from '@/server/src/receipts';
import { refresh, session, tools, revoke as revokeMcp, type Client, type Link, type Tokens } from './mcp';
export async function saveTokens(sourceId: string, j: any, q: Pick<typeof db, 'query'> = db) {
  const exp = j.expires_in ? new Date(Date.now() + (Number(j.expires_in) - 60) * 1000) : null, extra: Record<string, any> = {};
  for (const k of ['team_id', 'workspace_name', 'workspace_id', 'user_id', 'bot_id']) if (j[k]) extra[k] = String(j[k]).slice(0, 120);
  await q.query(`insert into eco_oauth_tokens (source_id, access_enc, refresh_enc, expires_at, extra) values ($1,$2,$3,$4,$5)
    on conflict (source_id) do update set access_enc = excluded.access_enc, refresh_enc = coalesce(excluded.refresh_enc, eco_oauth_tokens.refresh_enc), expires_at = excluded.expires_at, extra = eco_oauth_tokens.extra || excluded.extra`,
    [sourceId, seal(j.access_token), j.refresh_token ? seal(j.refresh_token) : null, exp, extra]);
}
// ต่ออายุ token ครั้งเดียวแม้มีหลายคำขอพร้อมกัน (หน้าภาพรวมหลายแท็บ, ผู้ช่วยกลาง, ปุ่มอัปเดต)
// ผู้ให้บริการหลายเจ้าให้ใช้ refresh token ได้ครั้งเดียว ใช้ซ้ำแล้วถอนสิทธิ์ทั้งหมด · เครื่องเดียวกันรอคำขอแรก ต่างเครื่องรอที่แถวในฐาน
const past = (t: any) => !!t?.expires_at && new Date(t.expires_at) < new Date(), renewing = new Map<string, Promise<string>>();
function renew(id: string, ask: (refresh: string) => Promise<any>, gone: string): Promise<string> {
  const had = renewing.get(id); if (had) return had;
  const run = async () => {
    const c = await db.connect();
    try {
      await c.query('begin'); const t = (await c.query('select * from eco_oauth_tokens where source_id = $1 for update', [id])).rows[0]; if (!t || (past(t) && !t.refresh_enc)) throw new Error(gone);
      let access: string; if (past(t)) { const j = await ask(open(t.refresh_enc)); await saveTokens(id, j, c); access = j.access_token; } else access = open(t.access_enc); // เครื่องอื่นต่อให้แล้ว
      await c.query('commit'); return access;
    } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
  };
  const p = run().finally(() => renewing.delete(id)); renewing.set(id, p); return p;
}
async function token(s: { id: string; app: string }) {
  const t = await one('select * from eco_oauth_tokens where source_id = $1', [s.id]); if (!t) throw new Error('ไม่พบการอนุญาต กด Authorize ใหม่');
  if (past(t)) return { access: await renew(s.id, (r) => tokenCall(s.app, { grant_type: 'refresh_token', refresh_token: r }), 'การอนุญาตหมดอายุ กด Authorize ใหม่'), extra: t.extra ?? {} };
  return { access: open(t.access_enc), extra: t.extra ?? {} };
}
// Connector แบบ MCP: token และข้อมูลลงทะเบียนอยู่ใน extra.mcp (เข้ารหัส)
export async function saveMcp(sourceId: string, client: Client, j: Tokens) {
  await saveTokens(sourceId, j);
  await db.query('update eco_oauth_tokens set extra = extra || $2 where source_id = $1', [sourceId, { mcp: seal(JSON.stringify(client)) }]);
}
async function mcpAccess(s: { id: string }, t: any) {
  const c: Client = JSON.parse(open(t.extra.mcp));
  return { url: c.url, access: past(t) ? await renew(s.id, (r) => refresh(c, r), 'การอนุญาตหมดอายุ กดเชื่อมใหม่') : open(t.access_enc) };
}
// เจ้าชมพูเรียกเครื่องมือของแอปที่เชื่อมไว้ · ผู้เรียกต้องตรวจแล้วว่าการเชื่อมนี้เป็นของบัญชีนั้น
export async function link(sourceId: string): Promise<Link> {
  const t = await one('select * from eco_oauth_tokens where source_id = $1', [sourceId]); if (!t?.extra?.mcp) throw new Error('แอปนี้ยังเชื่อมไม่เสร็จ กดเชื่อมใหม่');
  const m = await mcpAccess({ id: sourceId }, t); return session(m.url, m.access);
}
async function checkMcp(s: { id: string }, t: any) {
  const { url, access } = await mcpAccess(s, t), list = await tools(url, access);
  await db.query('update eco_oauth_tokens set extra = extra || $2::jsonb where source_id = $1', [s.id, JSON.stringify({ tools: list })]);
  await db.query("update eco_sources set status = 'ok', last_at = now(), last_error = null where id = $1", [s.id]);
  return { chars: 0, tools: list.length, t: { access, extra: {} as Record<string, any> } };
}
// กล่องเมล: เก็บเฉพาะยอดจากใบเสร็จ ไม่ลง eco_source_items เพราะตรงนั้นสมาชิก Workspace และ AI อ่านได้
async function mail(id: string) {
  const s = await one('select id, account_id from eco_sources where id = $1', [id]);
  // ตรวจสิทธิ์ทุกครั้งที่อ่านกล่องเมล ไม่ใช่แค่ตอนกดเชื่อม: ออกจากรายชื่อเจ้าของแล้วหยุดอ่านทันที
  if (!allowed('gmail', (await planOf(db, s.account_id)) ?? 'free')) throw new Error('บัญชีนี้ยังใช้การเชื่อม Gmail ไม่ได้');
  try {
    const t = await token({ id, app: 'gmail' }).catch((e: any) => { throw new Error(/invalid_grant/.test(e.message) ? 'การอนุญาตหมดอายุ กดเชื่อม Gmail ใหม่' : e.message); }), got = await scan(db, s, t.access);
    await db.query("update eco_sources set status = 'ok', last_at = now(), last_error = null where id = $1", [id]);
    return { chars: 0, left: got.left, t };
  } catch (e: any) { await db.query("update eco_sources set status = 'error', last_error = $2 where id = $1", [id, String(e.message ?? e).slice(0, 200)]); throw e; }
}
// Google ถอนสิทธิ์ทั้งบัญชี Google ต่อหนึ่งแอป: ถ้ากล่องหรือ Drive เดียวกันยังเชื่อมอยู่ที่อื่น ห้ามถอน ไม่งั้นอีกที่จะใช้ไม่ได้
const WHOLE = ['google', 'gmail'];
// เลิกเชื่อม: ถอนสิทธิ์ที่ผู้ให้บริการด้วย ไม่ใช่แค่ลบฝั่งเรา · คืน false = ผู้ใช้ต้องไปถอนเอง · null = ไม่มีอะไรต้องถอน
// ถอนไม่ได้ก็ไม่ขวางการลบ
export async function disconnect(s: { id: string; app: string; name: string }): Promise<boolean | null> {
  const t = await one('select access_enc, refresh_enc, extra from eco_oauth_tokens where source_id = $1', [s.id]); if (!t) return null;
  if (WHOLE.includes(s.app) && await one('select 1 from eco_sources where app = $1 and name = $2 and id <> $3 limit 1', [s.app, s.name, s.id])) return null;
  const run = async () => {
    const held = { access: open(t.access_enc), refresh: t.refresh_enc ? open(t.refresh_enc) : undefined };
    return t.extra?.mcp ? revokeMcp(JSON.parse(open(t.extra.mcp)), held) : revoke(s.app, held);
  };
  const late = new Promise<boolean>((f) => setTimeout(f, 20_000, false).unref?.());
  return Promise.race([run(), late]).catch((e: any) => { console.error('[revoke]', s.app, e?.message); return false; });
}
export async function pull(s: { id: string; app: string }) {
  const t0 = await one('select * from eco_oauth_tokens where source_id = $1', [s.id]);
  if (t0?.extra?.mcp) return checkMcp(s, t0).catch(async (e: any) => { await db.query("update eco_sources set status = 'error', last_error = $2 where id = $1", [s.id, String(e.message ?? e).slice(0, 200)]); throw e; });
  if (s.app === 'gmail') return mail(s.id);
  const P = PROV[s.app]; if (!P) throw new Error('ไม่รู้จักระบบนี้');
  try {
    const t = await token(s), got = await P.fetch(t);
    await db.query('insert into eco_source_items (source_id, title, body) values ($1,$2,$3)', [s.id, got.title, got.text]);
    await db.query("update eco_sources set status = 'ok', last_at = now(), last_error = null where id = $1", [s.id]);
    await db.query('delete from eco_source_items where source_id = $1 and id not in (select id from eco_source_items where source_id = $1 order by at desc limit 20)', [s.id]);
    return { chars: got.text.length, t };
  } catch (e: any) { await db.query("update eco_sources set status = 'error', last_error = $2 where id = $1", [s.id, String(e.message ?? e).slice(0, 200)]); throw e; }
}
