// อ่านใบเสร็จจาก Gmail: ค้นเฉพาะอีเมลใบเสร็จ อ่านยอดด้วยกฎ (ไม่ส่งให้ AI) เก็บแค่ชื่อ ยอด วันที่ · คนตัดสินก่อนนับเสมอ
import { createHash } from 'node:crypto';
import { Err } from './space.ts';
export type Db = { query: (sql: string, p?: unknown[]) => Promise<{ rows: any[]; rowCount: number | null }> };
export type Money = Record<'THB' | 'USD', number>;
const API = 'https://gmail.googleapis.com/gmail/v1/users/me/', BATCH = 40, PAGES = 5;
const r2 = (n: number) => Math.round(n * 100) / 100;

// ---- เดือนตามเวลาไทย (UTC+7 ไม่มีเวลาออมแสง) ----
export const monthStart = (now: Date, back = 0) => { const t = new Date(now.getTime() + 7 * 3600_000); return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - back, 1) - 7 * 3600_000); };

// ---- อ่านอีเมลหนึ่งฉบับ ----
const cut = (s: string, tag: string) => { const low = s.toLowerCase(), out: string[] = []; let i = 0; for (;;) { const a = low.indexOf('<' + tag, i); if (a < 0) { out.push(s.slice(i)); break; } out.push(s.slice(i, a)); const b = low.indexOf('</' + tag, a); if (b < 0) break; i = b; } return out.join(' '); };
const ENT: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', dollar: '$', zwnj: '', shy: '' };
export const plain = (html: string) => cut(cut(html.slice(0, 500_000), 'style'), 'script').replace(/<[^<>]*>/g, ' ').replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|([a-z]{2,8}));/gi, (_, d, h, n) => d || h ? String.fromCodePoint(d ? +d : parseInt(h, 16)) : ENT[String(n).toLowerCase()] ?? ' ');
const tidy = (s: string) => s.replace(/[\0\u200b-\u200f\u034f\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60_000);

const NUM = '(\\d{1,3}(?:,\\d{3}){1,3}(?:\\.\\d{1,2})?|\\d{1,8}(?:\\.\\d{1,2})?)(?!\\d|[.,]\\d)', OTHER = 'CAD|AUD|SGD|HKD|NZD|TWD|MXN|BRL|ARS|CLP|COP';
// "Qty 1 THB 350.00": จำนวนเต็มที่ตามด้วยรหัสสกุลและยอดทศนิยม ไม่ใช่ยอดเงิน
const MONEY = new RegExp(`(?:(US ?\\$|USD ?\\$?|(?<![A-Za-z]|\\b(?:${OTHER}) )\\$|THB|฿|บาท) ?${NUM}|(?<![\\d.,])${NUM} ?(USD|THB|บาท|฿)(?!(?<!\\.\\d{1,2} ?(?:USD|THB|บาท|฿)) ?\\d[\\d,]*\\.\\d\\d(?!\\d)))( ?(?:${OTHER}))?`, 'gi');
// "Total discount", "Total tax" ไม่ใช่ยอดที่จ่าย แต่ "Total (incl. tax)" ใช่
const PART = /\b(?:discounts?|savings?|credits?|refund\w*|excl\w*|before|tax(?:es)?|vat|gst)\b|ส่วนลด|ก่อน|ไม่รวม/i, WHOLE = /\b(?:incl\w*|after|with)\b|หลัง/i;
const LABELS = ['amount paid|total paid|amount charged|total charged|payment amount|you paid|ยอดที่ชำระ|ยอดชำระ|จำนวนเงินที่ชำระ', 'grand total|order total|invoice total|amount due|total due|overdue amount of|negative balance of|total amount of|upcoming payment of|ยอดรวมทั้งสิ้น|รวมทั้งสิ้น|ยอดสุทธิ|จำนวนเงินรวม', '(?<!sub[ -]?)total|ยอดรวม|จำนวนเงิน'];
type Hit = { n: number; c: 'THB' | 'USD'; at: number };
function moneys(t: string): Hit[] {
  return [...t.matchAll(MONEY)].filter((m) => !m[5] && !/[-\u2212]/.test(t[m.index - 1] ?? '')).map((m) => ({ n: Number((m[2] ?? m[3]).replace(/,/g, '')), c: /THB|฿|บาท/i.test(m[1] ?? m[4]) ? 'THB' : 'USD', at: m.index }));
}
// ไล่จากป้ายที่ชัดที่สุด · ไม่มีป้ายและมียอดเดียวทั้งฉบับจึงใช้ยอดนั้น · ไม่แน่ใจ = null
export function amountOf(t: string): { n: number; c: 'THB' | 'USD' } | null {
  const all = moneys(t);
  for (const l of LABELS) {
    const hits = [...t.matchAll(new RegExp(l, 'gi'))].flatMap((m) => { const end = m.index + m[0].length, h = all.find((x) => x.at >= end), gap = h ? t.slice(end, h.at) : ''; return h && gap.length <= 40 && !/\d/.test(gap) && (!PART.test(gap) || WHOLE.test(gap)) ? [h] : []; });
    if (hits.length) return hits[hits.length - 1];
  }
  return new Set(all.map((x) => x.c + x.n)).size === 1 ? all[0] : null;
}
const baseOf = (d: string) => { const p = d.split('.'); return p.slice(/^(co|com|or|ac|go|in|net|org)$/.test(p[p.length - 2] ?? '') && p.length > 2 ? -3 : -2).join('.'); };
export const nameKey = (s: string) => s.toLowerCase().replace(/\b(inc|llc|ltd|limited|pbc|corp|corporation|co|gmbh|pte|plc|billing|receipts?|invoices?|payments?|team|support|no-?reply|renewals?|your|the|via stripe)\b/g, ' ').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
// ผลตรวจผู้ส่งจาก Gmail · ข้อความในวงเล็บ ในเครื่องหมายคำพูด และหน้า @ เป็นของที่ผู้ส่งตั้งเอง จึงตัดออกก่อนและอ่านเฉพาะชื่อผลที่อยู่ต้นท่อน
function passed(auth: string, domain: string) {
  const own = baseOf(domain), same = (v?: string) => !!v && baseOf(v.slice(v.lastIndexOf('@') + 1).toLowerCase()) === own;
  const [host, ...parts] = auth.slice(0, 20_000).replace(/"[^"]*"/g, '').replace(/\([^()]*\)/g, ' ').split(';').map((x) => x.trim());
  if (!/^mx\.google\.com\b/i.test(host)) return false;
  return parts.some((x) => /^dmarc=pass\b/i.test(x) ? same(x.match(/\sheader\.from=(\S+)/i)?.[1]) : /^dkim=pass\b/i.test(x) && same(x.match(/\sheader\.[id]=(\S+)/i)?.[1]));
}
// สัญญาณจากหัวข้อและย่อหน้าแรก · ไม่เข้าข้อไหน = ไม่เกี่ยวกับการตัดเงิน (โฆษณาที่พูดถึง subscription จึงไม่ถูกนับ)
export type Sig = 'paid' | 'due' | 'failed';
const FAILED = /payment.{0,40}(?:failed|didn.?t go through|declined|unsuccessful)|failed.{0,20}payment|(?:issues?|problem) charging|unable to (?:pre)?authori[sz]e|overdue|services? (?:have|has) been suspended|update your .{0,30}payment|ชำระ.{0,12}ไม่สำเร็จ|หักเงินไม่สำเร็จ|ค้างชำระ/i;
const PAID = /receipt|ใบเสร็จ|payment (?:received|confirmation|successful)|thank(?:s| you) for (?:your )?payment|ชำระเงินสำเร็จ|การชำระเงินของคุณ/i;
const DUE = /renew|upcoming (?:payment|charge|invoice)|payment (?:is )?due|invoice|reminder|will be charged|ต่ออายุ|ครบกำหนด|ใบแจ้งหนี้|แจ้งเตือน.{0,12}ชำระ/i;
const STARTED = /successfully subscribed|automatically renews? (?:monthly|every month)|subscription will (?:automatically )?renew/i;
const MONTHLY = /\bmonthly\b|per month|\/ ?(?:1 )?month\b|\/mo\b|every month|for 1 month|ต่อเดือน|รายเดือน|\/ ?1? ?เดือน/i;
export const sigOf = (subject: string, body: string): Sig | null => {
  const head = subject + ' ' + body.slice(0, 700);
  return FAILED.test(head) ? 'failed' : PAID.test(subject) ? 'paid' : DUE.test(subject) || STARTED.test(body) ? 'due' : null;
};
// เก็บแค่ชนิดบัตรกับสี่ตัวท้าย
export const payWith = (t: string) => { const m = t.match(/\b(visa|mastercard|amex|jcb)\b[\s\-–•*·x.]{0,10}(?:ending (?:in )?)?(\d{4})(?!\d)/i) ?? t.match(/()(?:card ending(?: in)?|บัตร.{0,12}ลงท้าย(?:ด้วย)?) ?(\d{4})(?!\d)/i); return m ? ((m[1] || 'บัตร') + ' •••• ' + m[2]).slice(0, 30) : ''; };
const MON = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const ymd = (y: number, m: number, d: number) => { const x = new Date(Date.UTC(y > 2400 ? y - 543 : y, m - 1, d)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : ''; };
export function dueOn(t: string): string {
  const lead = '(?:ต่ออายุ(?:อัตโนมัติ)?(?: ?ในวันที่)?|ครบกำหนด(?:ชำระ)?(?: ?วันที่)?|due (?:on |date:? )?|renews? on |charged on )';
  const a = t.match(new RegExp(lead + ' ?(\\d{1,2})/(\\d{1,2})/(\\d{4})', 'i')); if (a) return ymd(+a[3], +a[2], +a[1]);
  const b = t.match(new RegExp(lead + ' ?(\\d{1,2}) (' + MON.join('|') + ') (\\d{4})', 'i')); return b ? ymd(+b[3], MON.indexOf(b[2].toLowerCase()) + 1, +b[1]) : '';
}
export type Read = { sig: Sig; monthly: boolean; pay_with: string; due_on: string; kind: 'receipt' | 'invoice'; vendor: string; vendor_key: string; amount: number | null; currency: string | null; ref: string; mid: string; paid_at: Date; skip: '' | 'amount' | 'sender' | 'zero' };

export function readMail(m: any): Read {
  const hs: { name: string; value: string }[] = m.payload?.headers ?? [], h = (n: string) => hs.find((x) => x.name?.toLowerCase() === n)?.value ?? '';
  const texts: string[] = [], htmls: string[] = [];
  const walk = (p: any, deep = 0) => {
    if (!p || deep > 8) return; if (p.body?.data && !p.filename && /^text\/(plain|html)/.test(p.mimeType ?? '')) {
      const cs = (p.headers ?? []).find((x: any) => x.name?.toLowerCase() === 'content-type')?.value?.match(/charset="?([\w-]+)/i)?.[1] ?? 'utf-8'; let dec: TextDecoder; try { dec = new TextDecoder(cs); } catch { dec = new TextDecoder(); }
      (p.mimeType.startsWith('text/html') ? htmls : texts).push(dec.decode(Buffer.from(p.body.data, 'base64url')));
    }
    for (const x of p.parts ?? []) walk(x, deep + 1);
  };
  walk(m.payload);
  const subject = tidy(h('subject')).slice(0, 300), from = h('from').slice(0, 300), bare = from.replace(/"[^"]*"/g, ' '), addr = ([...bare.matchAll(/<([^<>\s]+@[^<>\s]+)>/g)].pop()?.[1] ?? bare.match(/[^\s<>"]+@[^\s<>"]+/)?.[0] ?? '').toLowerCase(), domain = addr.split('@').pop() ?? '';
  // "receipt from X" คือชื่อผู้รับเงินจริงเวลาส่งผ่าน Stripe · ไม่มีก็ใช้ชื่อผู้ส่ง
  const said = subject.match(/(?:receipt|invoice|payment) (?:from|to) (.{2,80}?)(?: ?[#(\[].*| for .*| is .*)?$/i)?.[1], disp = from.split('<')[0].replace(/"/g, '').trim();
  const raw = tidy((said ?? (disp.includes('@') ? '' : disp)) || baseOf(domain)).replace(/ via stripe$/i, ''), vendor = (tidy(raw.replace(/\b(?:the|your|team|support|renewals|billing)\b/gi, ' ')) || raw).slice(0, 80), nk = nameKey(vendor) || baseOf(domain);
  // ผู้ส่งต้องผ่านการตรวจของ Gmail (DMARC หรือ DKIM ของโดเมนเดียวกัน) กันใบเสร็จปลอม · Gmail ใส่ผลของตัวเองไว้บนสุด หัวชื่อเดียวกันที่อยู่ถัดลงไปอาจแนบมากับอีเมล
  const auth = hs.find((x) => x.name?.toLowerCase() === 'authentication-results')?.value ?? '';
  const trusted = !!domain && passed(auth, domain);
  const texts2 = [tidy(texts.join('\n')), tidy(plain(htmls.join('\n'))), subject], body = tidy(texts.join('\n') + ' ' + plain(htmls.join('\n'))), at = new Date(Number(m.internalDate) || Date.now());
  const sig = sigOf(subject, body), trial = /first month free|free trial|free month|เดือนแรกฟรี|ทดลองใช้ฟรี/i.test(body);
  let best = texts2.map(amountOf).find((x) => x) ?? null, due_on = sig === 'paid' ? '' : dueOn(body);
  // ช่วงทดลองฟรี: ยอดรวมวันนี้เป็น 0 แต่ราคาที่จะเริ่มตัดเขียนอยู่ในฉบับเดียวกัน
  if (best?.n === 0 && trial) { const price = moneys(body).sort((x, y) => y.n - x.n)[0]; if (price?.n) { best = price; const d = new Date(at); d.setUTCMonth(d.getUTCMonth() + 1); due_on ||= d.toISOString().slice(0, 10); } }
  const ref = (subject + ' ' + body).match(/(?:receipt|invoice|เลขที่ใบเสร็จ|เลขที่)(?: number| no\.?)? ?[:#]? ?#?((?=[\w-]*\d)[A-Z0-9][A-Z0-9-]{5,39})/i)?.[1]?.toUpperCase() ?? '';
  const skip = !trusted ? 'sender' : !sig ? 'zero' : !best ? 'amount' : best.n === 0 ? 'zero' : best.n > 10_000_000 ? 'amount' : '';
  const s: Sig = sig ?? 'paid';
  return { sig: s, monthly: !!sig && (MONTHLY.test(subject + ' ' + body) || STARTED.test(body)), pay_with: payWith(body), due_on, kind: s === 'paid' ? 'receipt' : 'invoice', vendor, vendor_key: (nk + '@' + baseOf(domain)).slice(0, 200), amount: skip ? null : r2(best!.n), currency: skip ? null : best!.c, ref, mid: h('message-id') ? createHash('sha256').update(h('message-id').trim()).digest('hex').slice(0, 32) : '', paid_at: at, skip };
}

// ---- ตรวจกล่องเมล ----
const QUERY = '{subject:receipt subject:invoice subject:"payment received" subject:"your payment" subject:"payment confirmation" subject:ใบเสร็จ subject:ใบเสร็จรับเงิน subject:ใบแจ้งหนี้ subject:ใบกำกับภาษี subject:การชำระเงิน subject:payment subject:subscription subject:renewal subject:renew subject:overdue subject:suspended subject:"new plan" subject:ต่ออายุ subject:ครบกำหนด} -subject:refund -subject:คืนเงิน -from:me';
async function gmail(access: string, path: string) {
  const r = await fetch(API + path, { headers: { authorization: 'Bearer ' + access }, signal: AbortSignal.timeout(12_000) });
  if (r.ok) return r.json();
  const j: any = await r.json().catch(() => ({})), why = JSON.stringify(j.error ?? '');
  throw new Error(r.status === 401 ? 'การอนุญาตหมดอายุ กดเชื่อม Gmail ใหม่' : r.status === 403 && /insufficient|scope/i.test(why) ? 'ยังไม่ได้ติ๊กอนุญาตให้อ่าน Gmail กดเชื่อมใหม่แล้วติ๊กช่องนั้น' : r.status === 403 && /disabled|not been used/i.test(why) ? 'ยังไม่ได้เปิด Gmail API ใน Google Cloud' : r.status === 429 || /rateLimit/i.test(why) ? 'Gmail จำกัดความถี่ รอสักครู่แล้วลองใหม่' : 'Gmail ตอบ ' + r.status);
}
export const mailbox = async (access: string) => String((await gmail(access, 'profile')).emailAddress ?? '');
// ตั้งชื่อแหล่งที่เพิ่งอนุญาตตามกล่องเมล · กล่องที่เคยเชื่อมแล้ว = ย้าย token ใหม่ไปแถวเดิม ใบเสร็จที่อ่านไว้จึงไม่หาย · คืน id ที่ใช้ต่อ
export async function claimBox(db: Db, uid: string, fresh: string, address: string): Promise<string> {
  const name = ('Gmail · ' + address).slice(0, 80);
  const old = (await db.query("select id from eco_sources where account_id = $1 and app = 'gmail' and kind = 'oauth' and name = $2 and id <> $3 order by created_at limit 1", [uid, name, fresh])).rows[0]?.id;
  const moved = old && (await db.query('update eco_oauth_tokens o set access_enc = n.access_enc, refresh_enc = coalesce(n.refresh_enc, o.refresh_enc), expires_at = n.expires_at from eco_oauth_tokens n where o.source_id = $1 and n.source_id = $2', [old, fresh])).rowCount;
  if (moved) { await db.query('update eco_sources o set workspace_id = n.workspace_id from eco_sources n where o.id = $1 and n.id = $2', [old, fresh]); await db.query('delete from eco_sources where id = $1 and account_id = $2', [fresh, uid]); return old; }
  await db.query('update eco_sources set name = $2 where id = $1 and account_id = $3', [fresh, name, uid]); return fresh;
}
// ย้อนหลัง BACK เดือน ให้เห็นว่าเจ้าไหนตัดซ้ำทุกเดือน
const BACK = 3;
// อ่านทีละ BATCH ฉบับ ฉบับที่เคยอ่านแล้วไม่อ่านซ้ำ · left = ยังเหลือ เรียกซ้ำได้จนเป็น 0
export async function scan(db: Db, s: { id: string; account_id: string }, access: string, now = new Date()) {
  const since = monthStart(now, BACK), ids: string[] = []; let page = '';
  for (let i = 0; i < PAGES; i++) { const j: any = await gmail(access, 'messages?' + new URLSearchParams({ maxResults: '500', q: QUERY + ' after:' + Math.floor(since.getTime() / 1000), ...(page ? { pageToken: page } : {}) })); ids.push(...(j.messages ?? []).map((x: any) => String(x.id))); page = j.nextPageToken ?? ''; if (!page) break; }
  const seen = new Set((await db.query('select msg_id from eco_receipts where source_id = $1 and v = 2', [s.id])).rows.map((x) => x.msg_id)), todo = ids.filter((x) => !seen.has(x)), take = todo.slice(0, BATCH);
  for (let i = 0; i < take.length; i += 5) await Promise.all(take.slice(i, i + 5).map(async (id) => {
    const x = readMail(await gmail(access, 'messages/' + encodeURIComponent(id) + '?format=full'));
    await db.query(`insert into eco_receipts (source_id, msg_id, account_id, kind, vendor, vendor_key, amount, currency, ref, mid, paid_at, skip, sig, monthly, pay_with, due_on, v) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,2)
      on conflict (source_id, msg_id) do update set kind = excluded.kind, vendor = excluded.vendor, vendor_key = excluded.vendor_key, amount = excluded.amount, currency = excluded.currency, ref = excluded.ref, mid = excluded.mid, skip = excluded.skip, sig = excluded.sig, monthly = excluded.monthly, pay_with = excluded.pay_with, due_on = excluded.due_on, v = 2`,
      [s.id, id, s.account_id, x.kind, x.vendor, x.vendor_key, x.amount, x.currency, x.ref, x.mid, x.paid_at, x.skip, x.sig, x.monthly, x.pay_with, x.due_on]);
  }));
  await db.query('delete from eco_receipts where source_id = $1 and paid_at < $2', [s.id, since]);
  return { read: take.length, left: todo.length - take.length };
}

// ---- รวมยอด ----
// นับเฉพาะ Subscription: ตัดซ้ำรายเดือน (เห็นสองเดือนขึ้นไป หรืออีเมลบอกว่ารายเดือน) หรือมีข้อความเตือนให้จ่าย · คนสั่ง "ไม่ใช่" หรือ "นับด้วย" ทับได้
// paid = ตัดแล้วเดือนนี้ · expected = รอตัด · owed = ตัดไม่สำเร็จ ยังค้าง
export async function receiptsOf(db: Db, uid: string, now = new Date()) {
  const start = monthStart(now), prev = monthStart(now, 1), next = monthStart(now, -1);
  const rows = (await db.query(`select r.source_id, r.msg_id, r.vendor, r.vendor_key, r.amount::float8 as amount, r.currency, r.ref, r.mid, r.paid_at, r.skip, r.sig, r.monthly, r.pay_with, r.due_on, s.name as box from eco_receipts r join eco_sources s on s.id = r.source_id
    where r.account_id = $1 and r.paid_at >= $2 and r.v = 2 order by r.paid_at, r.msg_id`, [uid, monthStart(now, BACK)])).rows;
  const rules = new Map((await db.query('select vendor_key, rule from eco_receipt_rules where account_id = $1', [uid])).rows.map((x) => [x.vendor_key, x.rule]));
  const mids = new Set<string>(), refs = new Map<string, any>(), groups = new Map<string, any[]>();
  // Webhook ที่มาก่อนเมลยังไม่รู้โดเมน: ย้ายเข้าร้านชื่อเดียวกันเมื่อมีโดเมนเดียว (หลายโดเมน = ไม่รู้ว่าร้านไหน ไม่รวม)
  const domains = new Map<string, Set<string>>();
  for (const x of rows) { const [n, d] = x.vendor_key.split('@'); if (n && d !== 'webhook' && x.skip !== 'sender') domains.set(n, (domains.get(n) ?? new Set()).add(x.vendor_key)); }
  for (const x of rows) { const [n, d] = x.vendor_key.split('@'), mail = domains.get(n); if (d === 'webhook' && mail?.size === 1) { const key = [...mail][0]; if (rules.has(x.vendor_key) && !rules.has(key)) rules.set(key, rules.get(x.vendor_key)); x.vendor_key = key; } }
  for (const x of rows) {
    if (x.skip === 'sender' || x.skip === 'zero') continue;
    const ref = x.ref && [x.vendor_key, x.sig, x.ref, x.amount, x.currency, monthStart(x.paid_at).getTime()].join('|');
    const dup = ref ? refs.get(ref) : undefined; // ฉบับซ้ำอาจบอกรายเดือนหรือบัตรที่ฉบับแรกไม่มี
    if (dup) { dup.monthly ||= x.monthly; dup.pay_with ||= x.pay_with; continue; }
    if (x.mid && mids.has(x.mid)) continue; if (x.mid) mids.add(x.mid); if (ref) refs.set(ref, x);
    // ยอดเดียวกันที่เข้ามาทั้งทาง Webhook และอีเมลภายใน 3 วัน นับครั้งเดียว
    const hook = x.msg_id.startsWith('wh-');
    // เลขอ้างอิงคนละเลข = คนละรายการ · หนึ่งแถวจับคู่ได้ครั้งเดียว
    const twin = (groups.get(x.vendor_key) ?? []).find((y) => !y.twin && y.msg_id.startsWith('wh-') !== hook && !(x.ref && y.ref && x.ref !== y.ref) && y.sig === x.sig && y.amount === x.amount && y.currency === x.currency && Math.abs(+y.paid_at - +x.paid_at) < 3 * 86_400_000);
    if (twin) { twin.twin = true; twin.monthly ||= x.monthly; twin.pay_with ||= x.pay_with; continue; }
    groups.set(x.vendor_key, [...(groups.get(x.vendor_key) ?? []), x]);
  }
  const zero = (): Money => ({ THB: 0, USD: 0 }), paid = zero(), expected = zero(), owed = zero(), vendors: any[] = [], missing: any[] = [];
  const add = (m: Money, c: string, n: number) => { m[c as 'THB'] = r2(m[c as 'THB'] + n); };
  for (const [key, all] of groups) {
    const has = all.filter((x) => !x.skip), pays = has.filter((x) => x.sig === 'paid'), last = pays[pays.length - 1], rule = rules.get(key) ?? '';
    const cur = pays.filter((x) => +x.paid_at >= +start);
    // ใบแจ้งหนี้กับใบเสร็จของเจ้าเดียวกันอาจมาคนละโดเมน (เช่น ผู้ขายกับ Stripe) จึงเทียบด้วยชื่อ
    const same = [...groups].filter(([k]) => k.split('@')[0] === key.split('@')[0]).flatMap(([, l]) => l.filter((x) => !x.skip && x.sig === 'paid'));
    // ข้อความเตือนล่าสุดที่ยังไม่มีใบเสร็จตามมา
    const note = has.filter((x) => x.sig !== 'paid' && +x.paid_at >= +prev && !same.some((p) => p.currency === x.currency && (+p.paid_at > +x.paid_at && (x.sig === 'failed' || p.amount === x.amount) || p.amount === x.amount && +p.paid_at >= +start && x.sig === 'due'))).pop();
    const months = new Set(last ? pays.filter((p) => p.currency === last.currency && Math.abs(p.amount - last.amount) <= last.amount * 0.25).map((p) => monthStart(p.paid_at).getTime()) : []);
    const recurring = all.some((x) => x.monthly) || months.size >= 2, alive = !!last && +last.paid_at >= +prev;
    const reminded = has.some((x) => x.sig !== 'paid' && +x.paid_at >= +prev), auto = reminded || (recurring && alive);
    const on = rule === 'month' ? true : rule === 'no' ? false : rule === 'once' ? cur.length > 0 : auto;
    const name = all[all.length - 1].vendor, cards = [...new Set(all.map((x) => x.pay_with).filter(Boolean))], boxes = [...new Set(all.map((x) => x.box))];
    // เตือนมาแต่ไม่มียอด หรือเป็นรายเดือนที่อ่านยอดไม่ได้เลย = ตัวเลขตกหล่น
    if (rule !== 'no' && all.some((x) => x.skip === 'amount' && +x.paid_at >= +prev && (x.sig !== 'paid' || x.monthly)) && !note && !cur.length) missing.push({ key, name, boxes, sig: all.filter((x) => x.skip === 'amount').pop().sig, at: all.filter((x) => x.skip === 'amount').pop().paid_at });
    // มีแต่ใบแจ้งที่จ่ายไปแล้วในอีกชื่อโดเมน ไม่ต้องขึ้นเป็นอีกเจ้า
    if (!has.length || (!pays.length && !note && same.length)) continue;
    const later = !!note?.due_on && +new Date(note.due_on + 'T00:00:00+07:00') >= +next;
    const now_ = zero(); cur.forEach((x) => add(now_, x.currency, x.amount));
    const state = !on ? 'off' : note?.sig === 'failed' ? 'failed' : note ? (later ? 'later' : 'due') : cur.length ? 'paid' : alive ? 'wait' : 'quiet';
    const next_ = note ?? (cur.length ? null : alive ? last : null);
    if (on) {
      cur.forEach((x) => add(paid, x.currency, x.amount));
      if (next_ && !later) add(note?.sig === 'failed' ? owed : expected, next_.currency, next_.amount);
    }
    const tail = has[has.length - 1];
    vendors.push({ key, name, rule, on, state, now: now_, next: next_ ? { amount: next_.amount, currency: next_.currency, due_on: next_.due_on } : null, last: { amount: tail.amount, currency: tail.currency, at: tail.paid_at }, cards, boxes,
      trail: has.slice(-8).reverse().map((x) => ({ at: x.paid_at, sig: x.sig, amount: x.amount, currency: x.currency, card: x.pay_with, box: x.box })) });
  }
  return { vendors, paid, expected, owed, missing, unread: rows.filter((x) => x.skip === 'amount').length, untrusted: rows.filter((x) => x.skip === 'sender').length };
}
export async function setRule(db: Db, uid: string, b: any, now = new Date()) {
  const key = typeof b?.key === 'string' ? b.key : '', rule = b?.rule;
  if (!['month', 'once', 'no', ''].includes(rule)) throw new Err(400, 'bad', 'เลือกว่าจะนับเจ้านี้อย่างไร');
  if (!key || !(await db.query('select 1 from eco_receipts where account_id = $1 and vendor_key = $2 limit 1', [uid, key])).rowCount) throw new Err(404, 'none', 'ไม่พบใบเสร็จของเจ้านี้');
  // กฎที่ตั้งไว้ตอนยังมีแต่ Webhook ถูกแทนด้วยคำสั่งล่าสุดนี้
  // ล้างเฉพาะเมื่อ Webhook รวมเข้าร้านนี้จริง (เงื่อนไขเดียวกับตอนรวมยอด: ชื่อนี้มีโดเมนเมลเดียว และเป็นโดเมนที่กำลังสั่ง)
  const [name, domain] = key.split('@');
  if (domain && domain !== 'webhook') await db.query(`delete from eco_receipt_rules where account_id = $1 and vendor_key = $2 and (select count(distinct vendor_key) = 1 and bool_and(vendor_key = $5) from eco_receipts where account_id = $1 and v = 2 and paid_at >= $3 and skip <> 'sender' and split_part(vendor_key, '@', 1) = $4 and split_part(vendor_key, '@', 2) <> 'webhook')`, [uid, name + '@webhook', monthStart(now, BACK), name, key]);
  if (rule) await db.query('insert into eco_receipt_rules (account_id, vendor_key, rule) values ($1,$2,$3) on conflict (account_id, vendor_key) do update set rule = excluded.rule, at = now()', [uid, key, rule]);
  else await db.query('delete from eco_receipt_rules where account_id = $1 and vendor_key = $2', [uid, key]);
}
