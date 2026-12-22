// เก็บและตรวจรหัสด้วย scrypt · ใช้ร่วมกันทั้งรหัสผ่านบัญชีและ Passcode ยาม
import { randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(_scrypt) as (p: string, s: Buffer, n: number, o: object) => Promise<Buffer>;
const OPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export async function hashPass(pw: string) { const salt = randomBytes(16); const k = await scrypt(pw, salt, 32, OPT); return 'scrypt$' + salt.toString('base64') + '$' + k.toString('base64'); }
export async function checkPass(pw: string, stored: string) { const [, s, k] = stored.split('$'); const want = Buffer.from(k, 'base64'); const got = await scrypt(pw, Buffer.from(s, 'base64'), want.length, OPT); return timingSafeEqual(want, got); }
