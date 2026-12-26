// Google จำลองสำหรับ server/e2e/entry.ts เท่านั้น · โหลดด้วย NODE_OPTIONS=--import ตอนเปิด server ทดสอบ ไม่อยู่ในโค้ดของแอป
// code = "<อีเมล>|yes" คือ Google ยืนยันอีเมลแล้ว · "|no" คือยังไม่ยืนยัน
const real = globalThis.fetch;
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  const u = String(url?.url ?? url);
  if (u === 'https://oauth2.googleapis.com/token') { const f = new URLSearchParams(String(init.body)); return f.get('client_secret') === 'e2e-secret' && f.get('code') ? json({ access_token: f.get('code') }) : json({ error: 'invalid_client' }, 401); }
  if (u === 'https://openidconnect.googleapis.com/v1/userinfo') { const [email, ok] = String(init.headers.authorization).slice(7).split('|'); return json({ email, email_verified: ok === 'yes', name: 'ผู้ใช้ทดสอบ' }); }
  return real(url, init);
};
