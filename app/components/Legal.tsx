// หน้าข้อตกลงและความเป็นส่วนตัว · ชื่อผู้ให้บริการและอีเมลติดต่อมาจากค่าที่เจ้าของตั้งในหน้า Connect
import '../globals.css';
import { Logo } from './Logo';
import { db } from '@/lib/db';
import { settings, TERMS } from '@/server/src/account';
export type Block = [string, string[]];
export async function Legal({ title, intro, blocks }: { title: string; intro: string; blocks: (who: string) => Block[] }) {
  const s = await settings(db), who = s.legal_name || 'ผู้ให้บริการ QUARK', date = new Date(TERMS + 'T00:00:00+07:00').toLocaleDateString('th-TH', { dateStyle: 'long', timeZone: 'Asia/Bangkok' });
  return (<main style={{ maxWidth: 720, margin: '0 auto', padding: '32px 20px 80px', fontSize: 16, lineHeight: 1.7 }}>
    <a href="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: '#18181B', fontWeight: 600 }}><Logo size={28} />QUARK</a>
    <h1 style={{ marginTop: 28 }}>{title}</h1><p className="mut" style={{ margin: '0 0 8px', fontSize: 14 }}>มีผล {date}</p><p>{intro}</p>
    {blocks(who).map(([h, l]) => <section key={h}><h2 style={{ fontSize: 18, margin: '28px 0 6px' }}>{h}</h2><ul style={{ margin: 0, paddingLeft: 22 }}>{l.map((x) => <li key={x} style={{ margin: '4px 0' }}>{x}</li>)}</ul></section>)}
    <section><h2 style={{ fontSize: 18, margin: '28px 0 6px' }}>ติดต่อ</h2><p style={{ margin: 0 }}>{who}{s.contact_email ? <> · <a href={'mailto:' + s.contact_email}>{s.contact_email}</a></> : ' · กำลังเพิ่มอีเมลติดต่อ'}</p></section>
    <p style={{ marginTop: 32, fontSize: 14 }}><a href="/terms">ข้อตกลงการใช้งาน</a> · <a href="/privacy">นโยบายความเป็นส่วนตัว</a></p>
  </main>);
}
