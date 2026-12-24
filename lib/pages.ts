// ที่อยู่ของหน้าในแอป: ชื่อหน้าในต้นแบบ → ลิงก์ที่ผู้ใช้เห็น · ลิงก์เดิม /<ชื่อ>.dc.html พามาที่นี่
export const PATHS: Record<string, string> = { Main: '/overview', Structure: '/structure', Office: '/office', Library: '/library', Data: '/agents', Jobs: '/jobs', Problems: '/problems', Account: '/account', Connect: '/connect', Collection: '/collection', ClaudeLink: '/claude', Sandbox: '/sandbox', ApiKeys: '/api-keys' };
const NAMES = Object.fromEntries(Object.entries(PATHS).map(([name, path]) => [path.slice(1), name]));
export const HOME = PATHS.Main;
/** ชื่อหน้าจากส่วนท้ายของลิงก์สั้น · ไม่รู้จัก = undefined */
export const pageOf = (slug: string): string | undefined => Object.hasOwn(NAMES, slug) ? NAMES[slug] : undefined;
/** ลิงก์เดิม (Main.dc.html หรือ /Main) → ลิงก์สั้น · ไม่ใช่ลิงก์ของหน้าในแอป = undefined */
export const oldPath = (s: string): string | undefined => { const n = s.replace(/^\//, '').replace(/\.dc\.html$/, ''); return Object.hasOwn(PATHS, n) ? PATHS[n] : undefined; };
/** แปลง href ในต้นแบบ โดยคง ?query และ #hash · ลิงก์อื่นคืนค่าเดิม */
export const cleanHref = <T>(v: T): T | string => { const m = typeof v === 'string' ? v.match(/^(?:\.?\/)?([A-Za-z]+\.dc\.html)([?#].*)?$/) : null, p = m && oldPath(m[1]); return p ? p + (m![2] ?? '') : v; };
