// Connectors แบบ MCP (lib/mcp.ts) กับผู้ให้บริการจำลองในเครื่อง: ค้นหา endpoint ลงทะเบียน PKCE แลก token ต่ออายุ และถามรายการเครื่องมือ
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { createHash } from 'node:crypto';
import { MCP, begin, exchange, refresh, tools, discover, revoke } from '../../lib/mcp.ts';
import { PROV, revoke as revokeApp } from '../../lib/oauth.ts';
let srv: Server, at = ''; const seen: any[] = []; let challenge = '', sse = true, open = true, revocable = true, refuse = false;
before(async () => {
  srv = createServer((req, res) => {
    let raw = ''; req.on('data', (d) => (raw += d)); req.on('end', () => {
      const path = req.url!.split('?')[0], send = (s: number, b: unknown, h: Record<string, string> = {}) => { res.writeHead(s, { 'content-type': 'application/json', ...h }); res.end(b === null ? '' : JSON.stringify(b)); };
      if (path === '/.well-known/oauth-protected-resource/mcp') return send(200, { resource: at + '/mcp', authorization_servers: [at + '/as'], scopes_supported: ['read', 'write'] });
      if (path === '/.well-known/oauth-authorization-server/as') return send(200, { authorization_endpoint: at + '/authorize', token_endpoint: at + '/token', ...(open ? { registration_endpoint: at + '/register' } : {}), ...(revocable ? { revocation_endpoint: at + '/revoke' } : {}) });
      if (path === '/revoke') { seen.push({ auth: req.headers.authorization, ...Object.fromEntries(new URLSearchParams(raw)) }); return send(refuse ? 503 : 200, {}); }
      if (path === '/register') { seen.push(JSON.parse(raw)); return send(201, { client_id: 'cid', client_secret: 'sec', token_endpoint_auth_method: 'client_secret_basic' }); }
      if (path === '/token') {
        const f = new URLSearchParams(raw); seen.push(Object.fromEntries(f));
        if (req.headers.authorization !== 'Basic ' + Buffer.from('cid:sec').toString('base64')) return send(401, { error: 'invalid_client' });
        if (f.get('grant_type') === 'refresh_token') return f.get('refresh_token') === 'r1' ? send(200, { access_token: 'a2', expires_in: 60 }) : send(400, { error: 'invalid_grant' });
        return f.get('code') === 'good' && createHash('sha256').update(f.get('code_verifier') ?? '').digest('base64url') === challenge ? send(200, { access_token: 'a1', refresh_token: 'r1', expires_in: 60 }) : send(400, { error: 'invalid_grant' });
      }
      if (path === '/mcp') {
        if (!['Bearer a1', 'Bearer a2'].includes(req.headers.authorization ?? '')) return send(401, {}, { 'www-authenticate': `Bearer resource_metadata="${at}/.well-known/oauth-protected-resource/mcp"` });
        const m = JSON.parse(raw); if (m.method === 'initialize') return send(200, { jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2025-06-18' } }, { 'mcp-session-id': 's1' });
        if (req.headers['mcp-session-id'] !== 's1') return send(400, {});
        if (m.method === 'notifications/initialized') return send(202, null);
        const result = m.params?.cursor ? { tools: [{ name: 'second' }] } : { tools: [{ name: 'search', description: 'ค้นหา' }], nextCursor: 'n' }, body = { jsonrpc: '2.0', id: m.id, result };
        if (!sse) return send(200, body);
        // SSE ที่ไม่ปิดเอง และมีข้อความอื่นมาก่อน
        res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('event: message\ndata: {"jsonrpc":"2.0","method":"notifications/x"}\n\n'); res.write('event: message\r\ndata: ' + JSON.stringify(body) + '\r\n\r\n'); return;
      }
      send(404, {});
    });
  });
  await new Promise<void>((f) => srv.listen(0, '127.0.0.1', f)); at = 'http://127.0.0.1:' + (srv.address() as any).port;
});
after(() => { srv.closeAllConnections(); srv.close(); });

test('กด + : ลงทะเบียนเอง ได้ลิงก์หน้าอนุญาตพร้อม PKCE แล้วแลก token ได้เฉพาะคำขอนั้น', async () => {
  const g = await begin(at + '/mcp', 'https://app.test/api/connectors/callback', 'st'), u = new URL(g.location); challenge = u.searchParams.get('code_challenge')!;
  assert.equal(u.origin + u.pathname, at + '/authorize'); assert.equal(u.searchParams.get('state'), 'st'); assert.equal(u.searchParams.get('code_challenge_method'), 'S256'); assert.equal(u.searchParams.get('scope'), 'read'); assert.equal(u.searchParams.get('resource'), at + '/mcp'); assert.ok(!u.toString().includes(g.verifier));
  assert.deepEqual(seen[0].redirect_uris, ['https://app.test/api/connectors/callback']);
  await assert.rejects(() => exchange(g.client, 'good', 'wrong-verifier'), /ไม่ยอมให้สิทธิ์/);
  const t = await exchange(g.client, 'good', g.verifier); assert.equal(t.access_token, 'a1'); assert.equal((await refresh(g.client, t.refresh_token!)).access_token, 'a2'); await assert.rejects(() => refresh(g.client, 'old'), /invalid_grant/);
});
test('ถามรายการเครื่องมือได้ทั้งแบบ SSE และ JSON หลายหน้า · token ใช้ไม่ได้ = บอกเหตุผล', async () => {
  for (const mode of [true, false]) { sse = mode; assert.deepEqual(await tools(at + '/mcp', 'a1'), [{ name: 'search', note: 'ค้นหา' }, { name: 'second', note: '' }]); }
  await assert.rejects(() => tools(at + '/mcp', 'bad'), /หมดอายุ/);
});
test('ผู้ให้บริการที่ไม่ให้ลงทะเบียนเอง หรือส่งที่อยู่ไม่ปลอดภัย ต้องไม่ไปต่อ', async () => {
  open = false; await assert.rejects(() => begin(at + '/mcp', 'https://app.test/cb', 's'), /ยังไม่ให้เชื่อมอัตโนมัติ/); open = true;
  await assert.rejects(() => discover('http://example.invalid/mcp'), /ติดต่อหน้าอนุญาต/);
  for (const p of Object.values(MCP)) assert.match(p.url, /^https:\/\//);
});

test('เลิกเชื่อม MCP: ถอนทั้ง refresh และ access token · ผู้ให้บริการไม่รับหรือไม่มีช่องทางถอน = false', async () => {
  const c = { url: at + '/mcp', token: at + '/token', resource: at + '/mcp', client_id: 'cid', client_secret: 'sec', basic: true, redirect: 'https://app.test/cb' };
  seen.length = 0; assert.equal(await revoke(c, { access: 'a1', refresh: 'r1' }), true);
  const auth = 'Basic ' + Buffer.from('cid:sec').toString('base64');
  assert.deepEqual(seen.map((x) => [x.token, x.token_type_hint, x.auth]), [['r1', 'refresh_token', auth], ['a1', 'access_token', auth]]);
  refuse = true; assert.equal(await revoke(c, { access: 'a1' }), false); refuse = false;
  revocable = false; seen.length = 0; assert.equal(await revoke(c, { access: 'a1' }), false); assert.equal(seen.length, 0); revocable = true;
});
test('เลิกเชื่อม OAuth: เรียกช่องทางถอนของแต่ละเจ้าตามเอกสาร · เจ้าที่ไม่มีช่องทางและคำตอบผิดพลาดได้ false', async () => {
  const real = globalThis.fetch, sent: any[] = []; let status = 200;
  for (const p of ['GITHUB', 'NOTION', 'CALENDLY', 'CANVA', 'SUPABASE']) { process.env['OAUTH_' + p + '_ID'] = 'id'; process.env['OAUTH_' + p + '_SECRET'] = 'sec'; }
  globalThis.fetch = (async (url: any, init: any) => { sent.push({ url: String(url), method: init.method, auth: init.headers.authorization, body: String(init.body) }); return new Response(null, { status }); }) as typeof fetch;
  try {
    const t = { access: 'AA', refresh: 'RR' }, basic = 'Basic ' + Buffer.from('id:sec').toString('base64');
    for (const p of ['github', 'google', 'gmail', 'notion', 'calendly', 'canva', 'supabase']) assert.equal(await revokeApp(p, t), true, p);
    assert.deepEqual(sent.map((x) => [x.method, x.url, x.auth, x.body]), [
      ['DELETE', 'https://api.github.com/applications/id/token', basic, '{"access_token":"AA"}'],
      ['POST', 'https://oauth2.googleapis.com/revoke', undefined, 'token=RR'],
      ['POST', 'https://oauth2.googleapis.com/revoke', undefined, 'token=RR'],
      ['POST', 'https://api.notion.com/v1/oauth/revoke', basic, '{"token":"AA"}'],
      ['POST', 'https://auth.calendly.com/oauth/revoke', undefined, 'client_id=id&client_secret=sec&token=RR'],
      ['POST', 'https://api.canva.com/rest/v1/oauth/revoke', basic, 'token=RR'],
      ['POST', 'https://api.supabase.com/v1/oauth/revoke', undefined, '{"client_id":"id","client_secret":"sec","refresh_token":"RR"}'],
    ]);
    status = 401; assert.equal(await revokeApp('github', t), false);
    sent.length = 0; for (const p of ['clickup', 'vercel', 'nope']) assert.equal(await revokeApp(p, t), false, p); assert.equal(sent.length, 0);
    assert.ok(PROV.clickup && !PROV.clickup.revoke);
  } finally { globalThis.fetch = real; }
});
