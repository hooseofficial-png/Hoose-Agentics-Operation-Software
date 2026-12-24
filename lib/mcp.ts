// Connectors แบบกด "+" แล้วอนุญาตที่เว็บผู้ให้บริการ (MCP + OAuth 2.1 + PKCE)
// ผู้ให้บริการในรายการนี้ให้ลงทะเบียนแอปเองอัตโนมัติ (Dynamic Client Registration) จึงไม่ต้องตั้ง client id/secret ใน Vercel
import { createHash, randomBytes } from 'node:crypto';
export const MCP: Record<string, { name: string; url: string }> = {
  notion: { name: 'Notion', url: 'https://mcp.notion.com/mcp' },
  linear: { name: 'Linear', url: 'https://mcp.linear.app/mcp' },
  supabase: { name: 'Supabase', url: 'https://mcp.supabase.com/mcp' },
  neon: { name: 'Neon', url: 'https://mcp.neon.tech/mcp' },
  sentry: { name: 'Sentry', url: 'https://mcp.sentry.dev/mcp' },
  stripe: { name: 'Stripe', url: 'https://mcp.stripe.com' },
  canva: { name: 'Canva', url: 'https://mcp.canva.com/mcp' },
  clickup: { name: 'ClickUp', url: 'https://mcp.clickup.com/mcp' }
};
// ข้อมูลที่ต้องจำไว้ต่อหนึ่งการเชื่อม · เก็บแบบเข้ารหัสเสมอ
export type Client = { url: string; token: string; resource: string; client_id: string; client_secret?: string; basic?: boolean; redirect: string };
export type Tokens = { access_token: string; refresh_token?: string; expires_in?: number };
// ro = ผู้ให้บริการบอกว่าอ่านอย่างเดียว (true) หรือเขียนได้ (false) · ไม่บอกก็ไม่มีช่องนี้
export type Tool = { name: string; note: string; ro?: boolean };
export type Full = Tool & { schema: unknown; danger?: boolean };
export type Link = { list: () => Promise<Full[]>; call: (name: string, args: Record<string, unknown>, ms?: number) => Promise<{ ok: boolean; text: string }> };
const safe = (u: string) => { const x = new URL(u); if (x.protocol !== 'https:' && x.hostname !== '127.0.0.1') throw new Error('ผู้ให้บริการส่งที่อยู่ที่ไม่ใช่ https'); return x.toString(); };
const call = async (u: string, init: RequestInit = {}) => fetch(safe(u), { redirect: 'error', signal: AbortSignal.timeout(12_000), ...init });
const json = async (u: string) => { try { const r = await call(u, { headers: { accept: 'application/json' } }); return r.ok ? await r.json() : null; } catch { return null; } };
const HELLO = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'QUARK', version: '1' } } };
const post = (url: string, msg: unknown, h: Record<string, string> = {}, ms = 12_000) => call(url, { signal: AbortSignal.timeout(ms), method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...h }, body: JSON.stringify(msg) });

// หา endpoint ของการอนุญาตจากตัว server เอง (RFC 9728 → RFC 8414)
export async function discover(url: string) {
  const u = new URL(url), path = u.pathname.replace(/\/$/, ''), hit = await post(url, HELLO).catch(() => null);
  const hint = hit?.headers.get('www-authenticate')?.match(/resource_metadata="([^"]+)"/)?.[1];
  let pr: any = null; for (const c of [hint, u.origin + '/.well-known/oauth-protected-resource' + path, u.origin + '/.well-known/oauth-protected-resource']) if (c && (pr = await json(c))?.authorization_servers?.length) break;
  const as = new URL(pr?.authorization_servers?.[0] ?? u.origin), ap = as.pathname.replace(/\/$/, '');
  for (const c of [as.origin + '/.well-known/oauth-authorization-server' + ap, as.origin + '/.well-known/openid-configuration' + ap, as.origin + ap + '/.well-known/openid-configuration']) {
    const m: any = await json(c);
    if (m?.authorization_endpoint && m.token_endpoint) return { authorize: safe(m.authorization_endpoint), token: safe(m.token_endpoint), register: m.registration_endpoint ? safe(m.registration_endpoint) : '', revoke: m.revocation_endpoint ? safe(m.revocation_endpoint) : '', resource: String(pr?.resource ?? url), scope: (pr?.scopes_supported ?? []).includes('read') ? 'read' : '' };
  }
  throw new Error('ติดต่อหน้าอนุญาตของผู้ให้บริการไม่ได้ ลองใหม่อีกครั้ง');
}

// ลงทะเบียน QUARK กับผู้ให้บริการ แล้วสร้างลิงก์หน้าอนุญาต
export async function begin(url: string, redirect: string, state: string) {
  const m = await discover(url); if (!m.register) throw new Error('ผู้ให้บริการนี้ยังไม่ให้เชื่อมอัตโนมัติ');
  const r = await call(m.register, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'QUARK', redirect_uris: [redirect], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }) });
  const reg: any = await r.json().catch(() => ({})); if (!r.ok || !reg.client_id) throw new Error('ผู้ให้บริการไม่รับการลงทะเบียน (' + r.status + ')');
  const verifier = randomBytes(32).toString('base64url'), a = new URL(m.authorize);
  for (const [k, v] of Object.entries({ response_type: 'code', client_id: String(reg.client_id), redirect_uri: redirect, state, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', resource: m.resource, ...(m.scope ? { scope: m.scope } : {}) })) a.searchParams.set(k, v);
  const client: Client = { url, token: m.token, resource: m.resource, client_id: String(reg.client_id), ...(reg.client_secret ? { client_secret: String(reg.client_secret), basic: reg.token_endpoint_auth_method === 'client_secret_basic' } : {}), redirect };
  return { location: a.toString(), verifier, client };
}

// คำขอไปหาผู้ให้บริการพร้อมยืนยันว่าเป็นแอปที่ลงทะเบียนไว้
const signed = (c: Client, url: string, form: Record<string, string>) => {
  const h: Record<string, string> = { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, all: Record<string, string> = { ...form, client_id: c.client_id };
  if (c.client_secret && c.basic) h.authorization = 'Basic ' + Buffer.from(encodeURIComponent(c.client_id) + ':' + encodeURIComponent(c.client_secret)).toString('base64'); else if (c.client_secret) all.client_secret = c.client_secret;
  return call(url, { method: 'POST', headers: h, body: new URLSearchParams(all).toString() });
};
async function grant(c: Client, form: Record<string, string>): Promise<Tokens> {
  const r = await signed(c, c.token, { ...form, resource: c.resource }), j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error('ผู้ให้บริการไม่ยอมให้สิทธิ์ กดเชื่อมใหม่อีกครั้ง' + (j.error ? ' (' + String(j.error).slice(0, 60) + ')' : ''));
  return j;
}
export const exchange = (c: Client, code: string, verifier: string) => grant(c, { grant_type: 'authorization_code', code, redirect_uri: c.redirect, code_verifier: verifier });
export const refresh = (c: Client, token: string) => grant(c, { grant_type: 'refresh_token', refresh_token: token });

// ถอนสิทธิ์ตาม RFC 7009 · true = ผู้ให้บริการรับครบทุก token · ไม่ประกาศช่องทางถอน = false
export async function revoke(c: Client, held: { access: string; refresh?: string }) {
  const url = (await discover(c.url)).revoke; if (!url) return false;
  let ok = true;
  for (const [hint, token] of [['refresh_token', held.refresh], ['access_token', held.access]] as const) if (token) ok = (await signed(c, url, { token, token_type_hint: hint })).ok && ok;
  return ok;
}

// คำตอบมาได้ทั้ง JSON และ SSE · อ่านจนเจอข้อความของคำขอนั้นแล้วหยุด
async function reply(r: Response, id: number): Promise<any> {
  if (!/event-stream/.test(r.headers.get('content-type') ?? '')) return r.json();
  const rd = r.body!.getReader(), dec = new TextDecoder(); let buf = '', size = 0;
  for (;;) {
    const { done, value } = await rd.read(); buf += done ? '\n\n' : dec.decode(value, { stream: true }); size += value?.length ?? 0;
    const events = buf.split(/\r?\n\r?\n/); buf = events.pop() ?? '';
    for (const e of events) { const d = e.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n'); if (!d) continue; try { const m = JSON.parse(d); if (m.id === id) { rd.cancel().catch(() => {}); return m; } } catch {} }
    if (done || size > 2_000_000) throw new Error('ผู้ให้บริการตอบไม่ครบ');
  }
}
// เปิด session หนึ่งครั้งแล้วถามรายการเครื่องมือหรือเรียกใช้ได้หลายครั้ง
export async function session(url: string, access: string): Promise<Link> {
  const h: Record<string, string> = { authorization: 'Bearer ' + access }; let id = 1;
  const ask = async (msg: { id: number; method: string; params?: unknown }, ms?: number) => { const r = await post(url, { jsonrpc: '2.0', ...msg }, h, ms); if (!r.ok) throw new Error(r.status === 401 ? 'การอนุญาตหมดอายุ กดเชื่อมใหม่' : 'ผู้ให้บริการตอบ ' + r.status); const sid = r.headers.get('mcp-session-id'); if (sid) h['mcp-session-id'] = sid; const m = await reply(r, msg.id); if (m.error) throw new Error(String(m.error.message ?? 'ผู้ให้บริการปฏิเสธคำขอ').slice(0, 300)); return m.result; };
  const hi = await ask(HELLO); h['mcp-protocol-version'] = String(hi?.protocolVersion ?? HELLO.params.protocolVersion);
  await post(url, { jsonrpc: '2.0', method: 'notifications/initialized' }, h).then((r) => r.body?.cancel());
  return {
    async list() {
      const out: Full[] = []; let cursor: string | undefined;
      for (let page = 0; page < 5; page++) { const res = await ask({ id: ++id, method: 'tools/list', params: cursor ? { cursor } : {} }); for (const t of res?.tools ?? []) { const a = t.annotations ?? {}; out.push({ name: String(t.name).slice(0, 120), note: String(t.description ?? ''), schema: t.inputSchema ?? { type: 'object' }, ...(typeof a.readOnlyHint === 'boolean' ? { ro: a.readOnlyHint } : {}), ...(a.destructiveHint === true ? { danger: true } : {}) }); } cursor = res?.nextCursor; if (!cursor) break; }
      return out.slice(0, 200);
    },
    async call(name, args, ms = 20_000) {
      const res = await ask({ id: ++id, method: 'tools/call', params: { name, arguments: args } }, ms);
      const text = (res?.content ?? []).map((c: any) => c.type === 'text' ? String(c.text ?? '') : c.type === 'resource' ? String(c.resource?.text ?? c.resource?.uri ?? '') : c.type === 'resource_link' ? String(c.uri ?? '') : '').filter(Boolean).join('\n');
      return { ok: res?.isError !== true, text: text || (res?.structuredContent ? JSON.stringify(res.structuredContent) : '') };
    },
  };
}
// ยืนยันว่าเชื่อมได้จริง: เปิด session แล้วถามว่าทำอะไรได้บ้าง
export async function tools(url: string, access: string): Promise<Tool[]> {
  return (await (await session(url, access)).list()).map((t) => ({ name: t.name, note: t.note.slice(0, 160), ...(t.ro === undefined ? {} : { ro: t.ro }) }));
}
