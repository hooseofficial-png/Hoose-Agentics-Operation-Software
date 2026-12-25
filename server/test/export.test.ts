// ส่งออก PDF และ PowerPoint (F-01): เนื้อหาครบ เปิดได้ รู้รอบ และตรวจสิทธิ์ · ใช้ Postgres จริง
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { inflateRawSync, inflateSync } from 'node:zlib';
import pg from 'pg';
import { parse } from '../../lib/md.ts';
import { keep } from '../src/outcomes.ts';
import { spaceOf } from '../src/space.ts';
import { newSpace, joinSpace, saveState } from '../src/state.ts';
import { source, fileName, type Doc } from '../src/export/source.ts';
import { Type, text } from '../src/export/text.ts';
import { pdf } from '../src/export/pdf.ts';
import { pptx } from '../src/export/pptx.ts';
const base = process.env.TEST_DATABASE_URL ?? '', name = 'export_test_' + process.pid; let root: pg.Pool, db: pg.Pool;
const sql = (f: string) => readFileSync(new URL(`../sql/${f}.sql`, import.meta.url), 'utf8'), one = async (q: string, p: any[] = []) => (await db.query(q, p)).rows[0], bad = (s: number, c?: string) => (e: any) => e.status === s && (!c || e.code === c);
const person = async () => { const id = randomUUID(); await db.query("insert into eco_accounts (id, plan, credits_left) values ($1,'plus',100)", [id]); await db.query("insert into eco_users (id, email, name, pass_hash) values ($1,$2,'ทดสอบ','x')", [id, id + '@t.co']); await newSpace(db, id, 'w1', 'ร้านกาแฟ', 'ทีม'); return id; };
const save = async (me: string, data: any) => { const v = (await one("select coalesce((vers->>'w1')::int, 1) v from eco_app_state where account_id = $1", [me])).v; assert.deepEqual((await saveState(db, me, { spaces: { w1: { base: v, data } } })).conflicts, []); };
const put = async (me: string, id: string, points: string[], title = 'ปัญหา') => keep(db, { at: await spaceOf(db, me, 'w1'), me, request: me + ':' + randomUUID(), action: 'deliver', asset: { id, kind: 'deck', name: 'Pitch', why: '', parts: [] }, data: { sections: [{ title, points, who: '', ref: 0 }] } });
before(async () => {
  assert.match(base, /localhost|127\.0\.0\.1/, 'ฐานในเครื่องเท่านั้น'); root = new pg.Pool({ connectionString: base }); await root.query('create database ' + name); const u = new URL(base); u.pathname = '/' + name; db = new pg.Pool({ connectionString: u.toString() });
  for (const f of ['001_ai_credits', '003_app', '004_sources', '005_oauth', '006_party', '007_ai_result', '010_files_guard', '011_auth', '014_workspace_map', '012_office', '015_office_jobs', '016_outcomes', '017_sandbox_outcomes', '021_members']) await db.query(sql(f));
});
after(async () => { await db.end(); await root.query('drop database ' + name); await root.end(); });

// อ่าน ZIP จาก central directory แบบเดียวกับโปรแกรมทั่วไป
const unzip = (b: Buffer) => { const e = b.length - 22, out: Record<string, string> = {}; assert.equal(b.readUInt32LE(e), 0x06054b50); let p = b.readUInt32LE(e + 16); for (let i = 0; i < b.readUInt16LE(e + 10); i++) { const n = b.readUInt16LE(p + 28), f = b.toString('utf8', p + 46, p + 46 + n), at = b.readUInt32LE(p + 42), z = b.readUInt32LE(p + 20), s = at + 30 + b.readUInt16LE(at + 26); out[f] = inflateRawSync(b.subarray(s, s + z)).toString(); p += 46 + n; } return out; };
const slidesOf = (b: Buffer) => { const f = unzip(b); return Object.keys(f).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, z) => +a.match(/\d+/)![0] - +z.match(/\d+/)![0]).map((k) => f[k]); };
const words = (x: string) => [...x.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join('').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
// ข้อความจริงที่แนบไว้ใน PDF (ActualText)
const pdfText = (b: Buffer) => { const s = b.toString('latin1'); let out = ''; for (const m of s.matchAll(/stream\r?\n/g)) { const at = m.index! + m[0].length; let body = ''; try { body = inflateSync(b.subarray(at, s.indexOf('endstream', at))).toString('latin1'); } catch { continue; } for (const t of body.matchAll(/ActualText \(((?:\\[\s\S]|[^\\)])*)\)/g)) { const raw = Buffer.from(t[1].replace(/\\([nrtbf()\\])/g, (_, c) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' } as any)[c] ?? c), 'latin1'); out += raw[0] === 0xfe ? Buffer.from(raw.subarray(2)).swap16().toString('utf16le') : raw.toString('latin1'); } } return out; };
const bare = (t: string) => t.replace(/\s+/g, ''), doc = (md: string, x: Partial<Doc> = {}): Doc => ({ name: 'แผน', label: 'รอบ 1', round: 1, asset: 'a1', space: 'ร้าน', at: new Date(0), parts: [{ title: 'ส่วนแรก', by: 'ทีม', blocks: parse(md) }], ...x });

test('แยก Markdown ได้ตรงกับตัวแสดงบนหน้าจอ', () => {
  const html = readFileSync(new URL('../../design/prototype/Md.dc.html', import.meta.url), 'utf8'), js = html.slice(html.indexOf('<script type="text/x-dc"')), screen = new Function('class DCLogic {}\n' + js.slice(js.indexOf('>') + 1, js.indexOf('</script>')) + '\nreturn parse;')() as (t: any) => any[];
  const norm = (b: any) => b.h ? { k: 'h', t: b.t } : b.p ? { k: 'p', s: b.s.map((x: any) => ({ t: x.t, b: x.w === 600 })) } : b.li ? { k: 'li', d: parseInt(b.pad) / 16, mark: b.mark, s: b.s.map((x: any) => ({ t: x.t, b: x.w === 600 })) } : b.code ? { k: 'code', t: b.t } : b.hr ? { k: 'hr' } : { k: 'tb', rows: b.rows.map((r: any) => r.c.map((c: any) => c.t)) };
  for (const t of ['# แผน #\nย่อหน้า **หนา** __b__ `โค้ด`\nบรรทัดสอง\n\n| # | งาน |\n|---|:---:|\n| 1 | a \\| **b** |\n| 2 |\n\n- [ ] ทำ\n\t- [x] เสร็จ\n1) หนึ่ง\n> อ้าง\n***\n```js\n# ไม่ใช่\n```', '[ก](http://a.co "ชื่อ") ![x](y)', '| a '.repeat(3000), '**a'.repeat(20000), '```', '', '|', '** **', undefined])
    assert.deepEqual(parse(t).map((b) => b.k === 'h' ? { k: 'h', t: b.t } : b), screen(t).map(norm), String(t).slice(0, 30));
});
test('ตัดบรรทัดไทย: ไม่เกินความกว้าง ข้อความครบ และไม่ขึ้นบรรทัดด้วยสระ วรรณยุกต์ หรือเครื่องหมายปิด', () => {
  const T = new Type(), t = 'ผู้ที่ซื้อน้ำแข็งก่อน (เวลา 07:00 น.) ได้ส่วนลด 15% ทันที, ค่ำคืนนี้ '.repeat(12) + 'ก้'.repeat(200) + ' https://example.com/' + 'a'.repeat(300);
  for (const w of [60, 140, 400]) { const L = T.wrap([{ t, b: false }], 11, w); assert.equal(L.map((l) => l.src.map((s) => s.t).join('')).join(''), t); for (const l of L) { assert.ok(l.w <= w + 0.01, String(l.w)); if (w > 60) assert.doesNotMatch(text(l), /^[\u0e31\u0e33-\u0e3a\u0e47-\u0e4e,)%]/); } }
});
test('PDF และ PowerPoint: เนื้อหาครบทุกคำเมื่อยาวหลายหน้า รวมตาราง หัวข้อซ้อน และข้อความยาวผิดปกติ', async () => {
  const para = Array.from({ length: 300 }, (_, i) => 'ประโยคที่' + i + 'ของลูกค้า').join(' '), row = Array.from({ length: 60 }, (_, i) => `| แถว${i} | รายละเอียด${i} ${i === 7 ? para : ''} |`).join('\n');
  // บรรทัดในตารางยาวเกิน 1,500 ตัวไม่ใช่ตารางตามกติกาหน้าจอ จึงใช้ส่วนสั้นกว่านั้น
  const md = `# หัวใหญ่\n## หัวรอง\n${para}\n\n### ย่อย\n- **ข้อ** หนึ่ง\n7. ข้อเจ็ด\n\n| ก | ข |\n|---|---|\n${row.replace(para, para.slice(0, 1200))}\n\n## ${'หัวข้อยาวมาก'.repeat(40)}\n\n| ${Array.from({ length: 14 }, (_, i) => 'ค' + i).join(' | ')} |\n${'|---'.repeat(14)}|\n| ${Array.from({ length: 14 }, (_, i) => 'ง' + i).join(' | ')} |\n\n## ท้ายสุด`, d = doc(md);
  const need = [...Array.from({ length: 300 }, (_, i) => 'ประโยคที่' + i + 'ของลูกค้า'), ...Array.from({ length: 60 }, (_, i) => 'รายละเอียด' + i), 'หัวใหญ่', 'หัวรอง', 'ข้อเจ็ด', 'หัวข้อยาวมาก'.repeat(40), 'ค13', 'ง13', 'ท้ายสุด'];
  const p = await pdf(d); assert.equal(p.subarray(0, 5).toString(), '%PDF-'); assert.match(p.subarray(-8).toString(), /%%EOF/); const all = bare(pdfText(p)).replace(/แผนรอบ1·หน้า\d+\/\d+/g, ''), pages = p.toString('latin1').match(/\/Type \/Page\b/g)!.length; assert.ok(pages > 3);
  // คำที่คาบสองหน้ามีหัวหรือท้ายหน้าคั่น จึงเทียบเฉพาะกล่องเนื้อหา
  const S = slidesOf(pptx(d)), deck = bare(S.map((x) => [...x.matchAll(/<p:(sp|graphicFrame)>[\s\S]*?<\/p:\1>/g)].map((m) => m[0]).filter((b) => /name="(เนื้อหา|ตาราง)/.test(b)).map(words).join('')).join('')) + bare(S.map(words).join('')); assert.ok(S.length > 5);
  for (const w of need) { assert.ok(deck.includes(bare(w)), 'pptx: ' + w.slice(0, 40)); if (w.length < 40) assert.ok(all.includes(bare(w)), 'pdf: ' + w); }
});
test('PowerPoint: ทุกกล่องอยู่ในสไลด์ XML ไม่พังกับอักขระพิเศษ และบอกรอบ', () => {
  const b = pptx(doc('ก & <b> "x" 😀 中\n\n' + 'ข้อความยาว '.repeat(900), { name: 'A & <B>' })), f = unzip(b), S = slidesOf(b);
  assert.ok(words(S[1]).includes('ก & <b> "x" 😀 中')); assert.match(f['docProps/core.xml'], /A &amp; &lt;B&gt;[\s\S]*asset a1 round 1/); assert.ok(words(S.at(-1)!).includes('รอบ 1'));
  for (const s of S) for (const m of s.matchAll(/<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"/g)) assert.ok(+m[1] + +m[3] <= 12192000 && +m[2] + +m[4] <= 6858000, m[0]);
  for (let i = 1; i <= S.length; i++) assert.ok(f['[Content_Types].xml'].includes(`/ppt/slides/slide${i}.xml`) && f[`ppt/slides/_rels/slide${i}.xml.rels`]);
});

test('ฉบับที่ใช้อยู่: จับคู่กับรอบที่ตรงกัน · แก้แล้วไม่ตรงบอกว่าเป็นฉบับปัจจุบัน · เลือกรอบเก่าได้', async () => {
  const me = await person(); await put(me, 'a1', ['คิวยาว', 'คนไม่พอ']); await put(me, 'a1', ['คิวสั้นลง']);
  const use = (p: string) => save(me, { real: 1, assets: [{ id: 'a1', kind: 'deck', name: 'ชื่อใหม่', body: [{ t: 'ปัญหา', p, who: 'ทีม', ref: '' }] }] });
  await use('คิวสั้นลง'); let d = await source(db, me, 'w1', 'a1', null); assert.deepEqual([d.round, d.name, d.space, fileName(d, 'pdf')], [2, 'ชื่อใหม่', 'ร้านกาแฟ', 'ชื่อใหม่ รอบ 2.pdf']);
  await use('คิวยาว · คนไม่พอ'); d = await source(db, me, 'w1', 'a1', null); assert.equal(d.round, 1); assert.deepEqual(d.parts[0].blocks.map((b) => b.k), ['li', 'li']); assert.equal(d.parts[0].by, 'ทีม');
  await use('เขียนเอง'); d = await source(db, me, 'w1', 'a1', null); assert.deepEqual([d.round, d.label, fileName(d, 'pptx')], [null, 'ฉบับปัจจุบัน', 'ชื่อใหม่.pptx']);
  await use('# ปัญหา\nเนื้อหา'); assert.deepEqual((await source(db, me, 'w1', 'a1', null)).parts[0].blocks.map((b) => b.k), ['p'], 'หัวข้อเดียวกับชื่อส่วนไม่ซ้ำ');
  assert.equal((await source(db, me, 'w1', 'a1', '1')).label, 'รอบ 1'); await assert.rejects(source(db, me, 'w1', 'a1', '9'), bad(404)); await assert.rejects(source(db, me, 'w1', 'a1', 'x'), bad(400, 'round'));
});
test('สิทธิ์: คนนอกไม่ได้ สมาชิกดูอย่างเดียวส่งออกได้ · ข้อมูลผิดรูป ว่าง และใหญ่เกิน ได้เหตุผล', async () => {
  const me = await person(), other = await person(); await put(me, 'p1', ['ลับ']);
  await save(me, { real: 1, assets: [{ id: 'p1', kind: 'deck', name: 'ลับ', body: [{ t: 'ปัญหา', p: 'ลับ' }] }, { id: 'ag', kind: 'agent', name: 'x' }, { id: 'e', kind: 'deck', name: 'x', body: [null, 3] }, { id: 's', kind: 'deck', name: '', body: 'ข้อความล้วน\u0001' }, { id: 'big', kind: 'deck', name: 'x', body: [{ t: 'x', p: 'ก'.repeat(300_001) }] }] });
  await assert.rejects(source(db, other, 'w1', 'p1', null), bad(404)); await assert.rejects(source(db, other, 'w1', 'p1', '1'), bad(404));
  await db.query("insert into eco_party (code, owner_id, space_id, name) values ('EXP001',$1,'w1','ร่วม')", [me]); const p = (await joinSpace(db as any, other, 'EXP001')).id; await db.query("update eco_party_members set role = 'view' where member_id = $1", [other]);
  assert.equal((await source(db, other, p, 'p1', null)).round, 1);
  await db.query('delete from eco_party_members where member_id = $1', [other]); await assert.rejects(source(db, other, p, 'p1', null), bad(404, 'ws_unknown'));
  for (const [id, s, c] of [['ag', 400, 'kind'], ['e', 400, 'empty'], ['big', 413, 'too_big'], ['none', 404, 'not_found'], ['a b', 400, 'asset']] as const) await assert.rejects(source(db, me, 'w1', id, null), bad(s, c), id);
  const d = await source(db, me, 'w1', 's', null); assert.equal(d.name, 'ผลงาน'); assert.ok((await pdf(d)).length); assert.ok(words(slidesOf(pptx(d))[1]).startsWith('ผลงาน'));
});
