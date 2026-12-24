// ระบบภายนอกที่เชื่อมแบบ Authorize ได้ · แต่ละเจ้าต้องลงทะเบียนแอปครั้งเดียว แล้วใส่ OAUTH_<ชื่อ>_ID และ OAUTH_<ชื่อ>_SECRET ใน Vercel
import { createHash, randomBytes } from 'node:crypto';
type Tok = { access: string; extra: Record<string, any> };
type Got = { title: string; text: string };
export type Prov = { name: string; console: string; auth: string; token: string; scope?: string; sep?: string; pkce?: boolean; basic?: boolean; json?: boolean; params?: Record<string, string>; fetch: (t: Tok) => Promise<Got>; label?: (t: Tok) => Promise<string>; revoke?: (t: Keys, c: { id: string; secret: string }) => Promise<Response> };
type Keys = { access: string; refresh?: string };
const up = (p: string) => p.toUpperCase();
export const creds = (p: string) => ({ id: (process.env['OAUTH_' + up(p) + '_ID'] ?? '').trim(), secret: (process.env['OAUTH_' + up(p) + '_SECRET'] ?? '').trim() }); // ตัดช่องว่างที่ติดมาตอนวางใน Vercel
export const ready = (p: string) => { const c = creds(p); return !!(PROV[p] && c.id && c.secret && (p !== 'vercel' || process.env.OAUTH_VERCEL_SLUG) && (p !== 'google' || process.env.OAUTH_GOOGLE_CONNECT === '1')); }; // Google: ล็อกอินใช้ได้ทันที แต่การอ่าน Drive/Calendar ต้องให้ Google ตรวจแอปก่อน จึงเปิดแยก
const get = async (url: string, h: Record<string, string>, init: RequestInit = {}) => { const r = await fetch(url, { ...init, headers: { accept: 'application/json', 'user-agent': 'QUARK/1.0', ...h, ...(init.headers as any) }, signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(url.split('/')[2] + ' ตอบ ' + r.status); return r.json(); };
// ถอนสิทธิ์ตอนเลิกเชื่อม · เจ้าที่ไม่มี revoke (ClickUp ไม่มีช่องทาง · Vercel ต้องถอนทั้งการติดตั้งซึ่งลบของในโปรเจกต์ด้วย) ให้ผู้ใช้ถอนเอง
const send = (url: string, init: RequestInit) => fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000), ...init, headers: { accept: 'application/json', 'user-agent': 'QUARK/1.0', ...(init.headers as any) } });
const form = (url: string, f: Record<string, string>, h: Record<string, string> = {}) => send(url, { headers: { 'content-type': 'application/x-www-form-urlencoded', ...h }, body: new URLSearchParams(f).toString() });
const body = (url: string, j: unknown, h: Record<string, string> = {}, method = 'POST') => send(url, { method, headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(j) });
const basic = (c: { id: string; secret: string }) => ({ authorization: 'Basic ' + Buffer.from(c.id + ':' + c.secret).toString('base64') });
const google = (t: Keys) => form('https://oauth2.googleapis.com/revoke', { token: t.refresh ?? t.access });
// true = ผู้ให้บริการยืนยันว่าถอนแล้ว · false = ถอนให้ไม่ได้
export async function revoke(p: string, t: Keys) {
  const f = PROV[p]?.revoke; if (!f) return false;
  return f(t, creds(p)).then((r) => r.ok, () => false);
}
const bearer = (t: Tok) => ({ authorization: 'Bearer ' + t.access });
const lines = (title: string, rows: string[]) => ({ title, text: (rows.length ? rows : ['(ยังไม่มีข้อมูล)']).join('\n').slice(0, 20000) });
const d = (s?: string) => s ? new Date(s).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' }) : '';
// ช่วงที่ Google ยังไม่ตรวจแอป: Gmail เปิดเฉพาะบัญชีเจ้าของ · ตรวจผ่านแล้วใส่ OAUTH_GMAIL_PUBLIC=1
export const allowed = (p: string, plan: string) => p !== 'gmail' || plan === 'owner' || process.env.OAUTH_GMAIL_PUBLIC === '1';
export const PROV: Record<string, Prov> = {
  github: { name: 'GitHub', console: 'https://github.com/settings/developers', auth: 'https://github.com/login/oauth/authorize', token: 'https://github.com/login/oauth/access_token', scope: 'read:user repo',
    revoke: (t, c) => body('https://api.github.com/applications/' + encodeURIComponent(c.id) + '/token', { access_token: t.access }, basic(c), 'DELETE'),
    label: async (t) => (await get('https://api.github.com/user', bearer(t))).login,
    fetch: async (t) => { const repos = await get('https://api.github.com/user/repos?sort=updated&per_page=20', bearer(t)), iss = await get('https://api.github.com/issues?filter=all&state=open&per_page=30', bearer(t));
      return lines('GitHub · Repo และ Issue ล่าสุด', ['# Repo ที่อัปเดตล่าสุด', ...repos.map((r: any) => `- ${r.full_name}${r.private ? ' (private)' : ''} · ${r.description ?? ''} · อัปเดต ${d(r.pushed_at)}`), '', '# Issue/PR ที่เปิดอยู่', ...iss.map((i: any) => `- [${i.repository?.full_name ?? ''}] ${i.pull_request ? 'PR' : 'Issue'} #${i.number} ${i.title} · ${i.user?.login ?? ''} · ${d(i.updated_at)}`)]); } },
  google: { name: 'Google Workspace', console: 'https://console.cloud.google.com/apis/credentials', auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'openid email https://www.googleapis.com/auth/drive.metadata.readonly https://www.googleapis.com/auth/calendar.readonly', params: { access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true' },
    revoke: google,
    label: async (t) => (await get('https://openidconnect.googleapis.com/v1/userinfo', bearer(t))).email,
    fetch: async (t) => { const f = await get('https://www.googleapis.com/drive/v3/files?pageSize=30&orderBy=modifiedTime%20desc&fields=files(name,mimeType,modifiedTime,webViewLink)', bearer(t)), now = new Date().toISOString(), c = await get('https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=25&timeMin=' + encodeURIComponent(now), bearer(t));
      return lines('Google · Drive และ Calendar', ['# ไฟล์ใน Drive ที่แก้ล่าสุด', ...(f.files ?? []).map((x: any) => `- ${x.name} · ${String(x.mimeType).split('.').pop()} · ${d(x.modifiedTime)}`), '', '# นัดที่กำลังจะถึง', ...(c.items ?? []).map((e: any) => `- ${d(e.start?.dateTime ?? e.start?.date)} · ${e.summary ?? '(ไม่มีชื่อ)'}${e.attendees ? ' · ' + e.attendees.length + ' คน' : ''}`)]); } },
  // ใบเสร็จค่าระบบ: คนละ client กับ Google Login (โปรเจกต์ Google Cloud แยก) เพราะ gmail.readonly ต้องให้ Google ตรวจต่างหาก · ดึงด้วย server/src/receipts.ts ไม่เก็บเนื้ออีเมล
  gmail: { name: 'Gmail', console: 'https://console.cloud.google.com/apis/credentials', auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', scope: 'https://www.googleapis.com/auth/gmail.readonly', pkce: true, params: { access_type: 'offline', prompt: 'consent select_account' },
    revoke: google,
    fetch: async () => { throw new Error('Gmail อ่านผ่านตัวตรวจใบเสร็จเท่านั้น'); } },
  notion: { name: 'Notion', console: 'https://www.notion.so/profile/integrations', auth: 'https://api.notion.com/v1/oauth/authorize', token: 'https://api.notion.com/v1/oauth/token', basic: true, json: true, params: { owner: 'user' },
    revoke: (t, c) => body('https://api.notion.com/v1/oauth/revoke', { token: t.access }, { ...basic(c), 'notion-version': '2026-03-11' }),
    label: async (t) => t.extra.workspace_name ?? 'Notion',
    fetch: async (t) => { const r = await get('https://api.notion.com/v1/search', { ...bearer(t), 'notion-version': '2022-06-28', 'content-type': 'application/json' }, { method: 'POST', body: JSON.stringify({ page_size: 40, sort: { direction: 'descending', timestamp: 'last_edited_time' } }) });
      const name = (p: any) => p.object === 'database' ? (p.title?.[0]?.plain_text ?? 'ฐานข้อมูล') : (Object.values(p.properties ?? {}).find((x: any) => x.type === 'title') as any)?.title?.[0]?.plain_text ?? 'ไม่มีชื่อ';
      return lines('Notion · หน้าที่แก้ล่าสุด', (r.results ?? []).map((p: any) => `- ${p.object === 'database' ? '[DB] ' : ''}${name(p)} · แก้ ${d(p.last_edited_time)}`)); } },
  clickup: { name: 'ClickUp', console: 'https://app.clickup.com/settings/apps', auth: 'https://app.clickup.com/api', token: 'https://api.clickup.com/api/v2/oauth/token', json: true,
    label: async (t) => (await get('https://api.clickup.com/api/v2/user', { authorization: t.access })).user?.username ?? 'ClickUp',
    fetch: async (t) => { const h = { authorization: t.access }, teams = (await get('https://api.clickup.com/api/v2/team', h)).teams ?? [], out: string[] = [];
      for (const tm of teams.slice(0, 2)) { const tasks = (await get(`https://api.clickup.com/api/v2/team/${tm.id}/task?order_by=updated&subtasks=true&page=0`, h)).tasks ?? []; out.push('# ' + tm.name, ...tasks.slice(0, 40).map((x: any) => `- ${x.name} · ${x.status?.status ?? ''}${x.due_date ? ' · ส่ง ' + d(new Date(+x.due_date).toISOString()) : ''}${x.assignees?.length ? ' · ' + x.assignees.map((a: any) => a.username).join(', ') : ''}`), ''); }
      return lines('ClickUp · งานล่าสุด', out); } },
  calendly: { name: 'Calendly', console: 'https://developer.calendly.com/console/apps', auth: 'https://auth.calendly.com/oauth/authorize', token: 'https://auth.calendly.com/oauth/token',
    revoke: (t, c) => form('https://auth.calendly.com/oauth/revoke', { client_id: c.id, client_secret: c.secret, token: t.refresh ?? t.access }),
    label: async (t) => (await get('https://api.calendly.com/users/me', bearer(t))).resource?.name ?? 'Calendly',
    fetch: async (t) => { const me = (await get('https://api.calendly.com/users/me', bearer(t))).resource, ev = await get(`https://api.calendly.com/scheduled_events?user=${encodeURIComponent(me.uri)}&min_start_time=${encodeURIComponent(new Date().toISOString())}&count=30&sort=start_time:asc&status=active`, bearer(t));
      return lines('Calendly · นัดที่กำลังจะถึง', (ev.collection ?? []).map((e: any) => `- ${d(e.start_time)} · ${e.name} · ${e.location?.type ?? ''}`)); } },
  canva: { name: 'Canva', console: 'https://www.canva.com/developers/integrations', auth: 'https://www.canva.com/api/oauth/authorize', token: 'https://api.canva.com/rest/v1/oauth/token', scope: 'profile:read design:meta:read', pkce: true, basic: true,
    revoke: (t, c) => form('https://api.canva.com/rest/v1/oauth/revoke', { token: t.refresh ?? t.access }, basic(c)),
    label: async (t) => (await get('https://api.canva.com/rest/v1/users/me/profile', bearer(t))).profile?.display_name ?? 'Canva',
    fetch: async (t) => { const r = await get('https://api.canva.com/rest/v1/designs?limit=40&sort_by=modified_descending', bearer(t));
      return lines('Canva · ดีไซน์ล่าสุด', (r.items ?? []).map((x: any) => `- ${x.title || 'ไม่มีชื่อ'} · ${x.page_count ?? '?'} หน้า · แก้ ${d(new Date((x.updated_at ?? 0) * 1000).toISOString())}`)); } },
  supabase: { name: 'Supabase', console: 'https://supabase.com/dashboard/org/_/apps', auth: 'https://api.supabase.com/v1/oauth/authorize', token: 'https://api.supabase.com/v1/oauth/token', pkce: true, basic: true,
    revoke: async (t, c) => t.refresh ? body('https://api.supabase.com/v1/oauth/revoke', { client_id: c.id, client_secret: c.secret, refresh_token: t.refresh }) : new Response(null, { status: 400 }),
    fetch: async (t) => { const p = await get('https://api.supabase.com/v1/projects', bearer(t));
      return lines('Supabase · โปรเจกต์', p.map((x: any) => `- ${x.name} · ${x.region} · สถานะ ${x.status} · สร้าง ${d(x.created_at)}`)); } },
  vercel: { name: 'Vercel', console: 'https://vercel.com/dashboard/integrations/console', auth: 'https://vercel.com/integrations/{slug}/new', token: 'https://api.vercel.com/v2/oauth/access_token',
    label: async (t) => t.extra.team_id ? 'ทีม Vercel' : 'Vercel',
    fetch: async (t) => { const q = t.extra.team_id ? '&teamId=' + t.extra.team_id : '', p = await get('https://api.vercel.com/v9/projects?limit=30' + q, bearer(t)), dep = await get('https://api.vercel.com/v6/deployments?limit=20' + q, bearer(t));
      return lines('Vercel · โปรเจกต์และ Deploy', ['# โปรเจกต์', ...(p.projects ?? []).map((x: any) => `- ${x.name} · ${x.framework ?? ''} · อัปเดต ${d(new Date(x.updatedAt).toISOString())}`), '', '# Deploy ล่าสุด', ...(dep.deployments ?? []).map((x: any) => `- ${x.name} · ${x.state ?? x.readyState} · ${x.target ?? 'preview'} · ${d(new Date(x.created).toISOString())}`)]); } },
};
export const pkcePair = () => { const v = randomBytes(32).toString('base64url'); return { verifier: v, challenge: createHash('sha256').update(v).digest('base64url') }; };
export function authUrl(p: string, redirect: string, state: string, challenge?: string) {
  const P = PROV[p], c = creds(p);
  if (p === 'vercel') return P.auth.replace('{slug}', encodeURIComponent(process.env.OAUTH_VERCEL_SLUG ?? '')) + '?state=' + encodeURIComponent(state);
  const u = new URL(P.auth); u.searchParams.set('client_id', c.id); u.searchParams.set('redirect_uri', redirect); u.searchParams.set('state', state);
  if (p !== 'clickup') u.searchParams.set('response_type', 'code'); if (P.scope) u.searchParams.set('scope', P.scope);
  for (const [k, v] of Object.entries(P.params ?? {})) u.searchParams.set(k, v);
  if (challenge) { u.searchParams.set('code_challenge', challenge); u.searchParams.set('code_challenge_method', 'S256'); }
  return u.toString();
}
// แลก code หรือ refresh token เป็น access token
export async function tokenCall(p: string, form: Record<string, string>) {
  const P = PROV[p], c = creds(p), h: Record<string, string> = { accept: 'application/json' }, all = { ...form, ...(P.basic ? {} : { client_id: c.id, client_secret: c.secret }) };
  if (P.basic) h.authorization = 'Basic ' + Buffer.from(c.id + ':' + c.secret).toString('base64');
  const body = P.json ? JSON.stringify(all) : new URLSearchParams(all).toString(); h['content-type'] = P.json ? 'application/json' : 'application/x-www-form-urlencoded';
  const r = await fetch(p === 'clickup' ? P.token + '?' + new URLSearchParams(all) : P.token, { method: 'POST', headers: h, body, signal: AbortSignal.timeout(12000) }), j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(P.name + ' ไม่ยอมให้ token' + (j.error ? ' (' + String(j.error).slice(0, 60) + ')' : ''));
  return j;
}
