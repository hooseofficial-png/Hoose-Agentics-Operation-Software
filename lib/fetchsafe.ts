// อ่านหน้าเว็บสาธารณะแทนผู้ใช้ อย่างปลอดภัย: https เท่านั้น ห้ามที่อยู่ภายใน จำกัดเวลาและขนาด
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
const privateIp = (ip: string) => {
  if (isIP(ip) === 6) { const x = ip.toLowerCase(); return x === '::1' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80') || x.startsWith('::ffff:') && privateIp(x.slice(7)); }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
};
export async function readUrl(raw: string, maxBytes = 2_000_000): Promise<{ title: string; text: string }> {
  let url: URL; try { url = new URL(raw); } catch { throw new Error('ลิงก์ไม่ถูกต้อง'); }
  for (let hop = 0; hop < 4; hop++) {
    if (url.protocol !== 'https:') throw new Error('รับเฉพาะลิงก์ https');
    if (url.username || url.password) throw new Error('ลิงก์มีรหัสผ่านติดมา');
    const ips = await lookup(url.hostname, { all: true }).catch(() => []); if (!ips.length) throw new Error('หาเว็บนี้ไม่เจอ');
    if (ips.some((x) => privateIp(x.address))) throw new Error('ลิงก์นี้ชี้ไปที่อยู่ภายใน อ่านไม่ได้');
    const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(9000), headers: { 'user-agent': 'HOOSE-Ecosystem/1.0 (+source reader)', accept: 'text/html,text/plain,text/csv,application/json,*/*;q=0.5' } });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { url = new URL(r.headers.get('location')!, url); continue; }
    if (!r.ok) throw new Error('เว็บตอบกลับ ' + r.status);
    const reader = r.body?.getReader(); let size = 0; const parts: Uint8Array[] = [];
    while (reader) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > maxBytes) { reader.cancel(); break; } parts.push(value); }
    const raw2 = new TextDecoder().decode(Buffer.concat(parts)), type = r.headers.get('content-type') ?? '';
    if (/html/i.test(type) || /^\s*</.test(raw2)) {
      const title = (raw2.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? url.hostname).trim().slice(0, 120);
      const text = raw2.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&quot;/g, "'").replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
      return { title, text: text.slice(0, 20000) };
    }
    return { title: url.pathname.split('/').pop() || url.hostname, text: raw2.slice(0, 20000) };
  }
  throw new Error('เปลี่ยนเส้นทางหลายครั้งเกินไป');
}
