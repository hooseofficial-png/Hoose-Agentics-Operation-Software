// คนที่ยังไม่มีสิทธิ์เข้าไปหน้าไหน: เว็บปิดอยู่ = หน้าเฉพาะทีมงานภายใน · เปิดอยู่ = หน้าเข้าสู่ระบบเดิม
import { closedNow } from '@/server/src/access';
import { db } from './db';
export const PRIVATE = '/private', REFUSED = PRIVATE + '?no=1';
export const door = async () => (await closedNow(db)) ? PRIVATE : '/login';
