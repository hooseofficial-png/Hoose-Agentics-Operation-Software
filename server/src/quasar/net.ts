// fetch สำหรับโค้ดของผู้ใช้: https พอร์ต 443 เท่านั้น · ตรวจ IP ตอนต่อจริง จึงหลอกด้วย DNS ไม่ได้ · ไม่ตามลิงก์เปลี่ยนทาง
import https from 'node:https';
import { lookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';
const no = new BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as [string, number][]) no.addSubnet(a, n);
export const blocked = (ip: string) => isIP(ip) === 4 ? no.check(ip) : !/^[23]/.test(ip) || /^2002:/i.test(ip); // IPv6 รับเฉพาะที่อยู่สาธารณะ 2000::/3
export type Net = (url: string, o: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ status: number; text: string; type: string }>;
export const net: Net = (raw, o) => new Promise((ok, bad) => {
  let u: URL; try { u = new URL(raw); } catch { return bad(new Error('ลิงก์ไม่ถูกต้อง')); }
  const host = u.hostname.replace(/^\[|\]$/g, ''), method = String(o.method ?? 'GET').toUpperCase();
  if (u.protocol !== 'https:' || (u.port && u.port !== '443') || u.username || u.password) return bad(new Error('รับเฉพาะลิงก์ https ปกติ'));
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return bad(new Error('ใช้ method นี้ไม่ได้')); if (isIP(host) && blocked(host)) return bad(new Error('ที่อยู่นี้เรียกไม่ได้'));
  const headers = Object.fromEntries(Object.entries(o.headers ?? {}).filter(([k, v]) => /^[\w-]{1,60}$/.test(k) && typeof v === 'string' && !/[\r\n]/.test(v) && !/^(host|connection|content-length|transfer-encoding)$/i.test(k)).slice(0, 20)), body = o.body == null ? undefined : String(o.body).slice(0, 200_000);
  const q = https.request(u, { method, headers: { 'user-agent': 'Quasar/1.0', ...headers, ...(body ? { 'content-length': String(Buffer.byteLength(body)) } : {}) }, signal: AbortSignal.timeout(8000),
    lookup: (h, opt: any, cb: any) => lookup(h, { all: true }, (e, l) => { if (e) return cb(e); const good = l.filter((x) => !blocked(x.address)); if (!good.length || good.length !== l.length) return cb(new Error('ที่อยู่นี้เรียกไม่ได้')); opt.all ? cb(null, good) : cb(null, good[0].address, good[0].family); }) }, (r) => {
    const p: Buffer[] = []; let n = 0; r.on('data', (d: Buffer) => { n += d.length; if (n > 500_000) { q.destroy(); bad(new Error('คำตอบใหญ่เกิน 500 KB')); } else p.push(d); }); r.on('end', () => ok({ status: r.statusCode ?? 0, text: Buffer.concat(p).toString('utf8'), type: String(r.headers['content-type'] ?? '') })); r.on('error', bad);
  }); q.on('error', (e) => bad(new Error(/[ก-๙]/.test(e.message) ? e.message : 'เรียกเว็บนี้ไม่สำเร็จ'))); if (body) q.write(body); q.end();
});
