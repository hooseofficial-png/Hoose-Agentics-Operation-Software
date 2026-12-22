// ดึงข้อมูลจากระบบที่ Authorize ไว้ · ต่ออายุ token เองเมื่อหมด
import { db, one } from './db';
import { seal, open } from './seal';
import { PROV, tokenCall } from './oauth';
export async function saveTokens(sourceId: string, j: any) {
  const exp = j.expires_in ? new Date(Date.now() + (Number(j.expires_in) - 60) * 1000) : null, extra: Record<string, any> = {};
  for (const k of ['team_id', 'workspace_name', 'workspace_id', 'user_id', 'bot_id']) if (j[k]) extra[k] = String(j[k]).slice(0, 120);
  await db.query(`insert into eco_oauth_tokens (source_id, access_enc, refresh_enc, expires_at, extra) values ($1,$2,$3,$4,$5)
    on conflict (source_id) do update set access_enc = excluded.access_enc, refresh_enc = coalesce(excluded.refresh_enc, eco_oauth_tokens.refresh_enc), expires_at = excluded.expires_at, extra = eco_oauth_tokens.extra || excluded.extra`,
    [sourceId, seal(j.access_token), j.refresh_token ? seal(j.refresh_token) : null, exp, extra]);
}
async function token(s: { id: string; app: string }) {
  const t = await one('select * from eco_oauth_tokens where source_id = $1', [s.id]); if (!t) throw new Error('ไม่พบการอนุญาต กด Authorize ใหม่');
  if (t.expires_at && new Date(t.expires_at) < new Date()) {
    if (!t.refresh_enc) throw new Error('การอนุญาตหมดอายุ กด Authorize ใหม่');
    const j = await tokenCall(s.app, { grant_type: 'refresh_token', refresh_token: open(t.refresh_enc) }); await saveTokens(s.id, j);
    return { access: j.access_token as string, extra: t.extra ?? {} };
  }
  return { access: open(t.access_enc), extra: t.extra ?? {} };
}
export async function pull(s: { id: string; app: string }) {
  const P = PROV[s.app]; if (!P) throw new Error('ไม่รู้จักระบบนี้');
  try {
    const t = await token(s), got = await P.fetch(t);
    await db.query('insert into eco_source_items (source_id, title, body) values ($1,$2,$3)', [s.id, got.title, got.text]);
    await db.query("update eco_sources set status = 'ok', last_at = now(), last_error = null where id = $1", [s.id]);
    await db.query('delete from eco_source_items where source_id = $1 and id not in (select id from eco_source_items where source_id = $1 order by at desc limit 20)', [s.id]);
    return { chars: got.text.length, t };
  } catch (e: any) { await db.query("update eco_sources set status = 'error', last_error = $2 where id = $1", [s.id, String(e.message ?? e).slice(0, 200)]); throw e; }
}
