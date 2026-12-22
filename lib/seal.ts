// เข้ารหัสความลับที่ต้องเก็บ (token ของระบบภายนอก) ด้วย AES-256-GCM · กุญแจมาจาก TOKEN_KEY ใน Vercel เท่านั้น
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
const key = () => { const k = process.env.TOKEN_KEY; if (!k || k.length < 32) throw new Error('ยังไม่ได้ตั้ง TOKEN_KEY'); return createHash('sha256').update(k).digest(); };
export const canSeal = () => (process.env.TOKEN_KEY ?? '').length >= 32;
export function seal(text: string) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv), enc = Buffer.concat([c.update(text, 'utf8'), c.final()]); return 'v1.' + Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64url'); }
export function open(box: string) { const b = Buffer.from(box.slice(3), 'base64url'), d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); }
// ไฟล์: เก็บเป็นไบต์ iv(12) + tag(16) + ข้อมูล · aad ผูกกับบัญชี ย้ายแถวไปบัญชีอื่นแล้วเปิดไม่ได้
export function sealBytes(b: Buffer, aad: string) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv); c.setAAD(Buffer.from(aad)); const enc = Buffer.concat([c.update(b), c.final()]); return Buffer.concat([iv, c.getAuthTag(), enc]); }
export function openBytes(b: Buffer, aad: string) { const d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12)); d.setAAD(Buffer.from(aad)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); }
