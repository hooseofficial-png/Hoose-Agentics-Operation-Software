// ส่งอีเมลผ่าน Resend · เปิดใช้เมื่อมี RESEND_API_KEY และ MAIL_FROM ใน Vercel · ไม่มีก็บอกตรงๆ ว่ายังส่งไม่ได้
import { Err } from './space.ts';
export type MailEnv = { RESEND_API_KEY?: string; MAIL_FROM?: string; RESEND_BASE_URL?: string };
export const mailReady = (env: MailEnv) => !!(env.RESEND_API_KEY && env.MAIL_FROM);
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export async function sendMail(env: MailEnv, m: { brand?: string; to: string; subject: string; lines: string[]; button: string; url: string }) {
  if (!mailReady(env)) throw new Err(503, 'mail_off', 'ระบบส่งอีเมลยังไม่เปิด');
  const text = [...m.lines, '', m.button + ': ' + m.url, '', 'ถ้าคุณไม่ได้เป็นคนขอ ไม่ต้องทำอะไร'].join('\n');
  const html = `<div style="font:15px/1.6 Arial,sans-serif;color:#18181B;max-width:480px"><p style="font-weight:600;font-size:18px;margin:0 0 12px">${esc(m.brand ?? 'QUARK')}</p>${m.lines.map((l) => `<p style="margin:0 0 12px">${esc(l)}</p>`).join('')}<p style="margin:20px 0"><a href="${esc(m.url)}" style="display:inline-block;padding:12px 22px;border-radius:12px;background:#18181B;color:#fff;text-decoration:none;font-weight:600">${esc(m.button)}</a></p><p style="margin:0;color:#5E6068;font-size:13px">ถ้าคุณไม่ได้เป็นคนขอ ไม่ต้องทำอะไร</p></div>`;
  const r = await fetch((env.RESEND_BASE_URL ?? 'https://api.resend.com') + '/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ from: env.MAIL_FROM, to: [m.to], subject: m.subject, html, text }), signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!r?.ok) { console.error('[mail]', r ? r.status : 'no answer'); throw new Err(502, 'mail', 'ส่งอีเมลไม่สำเร็จ ลองใหม่อีกครั้ง'); }
}
