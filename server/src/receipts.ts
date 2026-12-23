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
const LABELS = ['amount paid|total paid|amount charged|total charged|payment amount|you paid|ยอดที่ชำระ|ยอดชำระ|จำนวนเงินที่ชำระ', 'grand total|order total|invoice total|amount due|total due|ยอดรวมทั้งสิ้น|รวมทั้งสิ้น|ยอดสุทธิ|จำนวนเงินรวม', '(?<!sub[ -]?)total|ยอดรวม|จำนวนเงิน'];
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
export const nameKey = (s: string) => s.toLowerCase().replace(/\b(inc|llc|ltd|limited|pbc|corp|corporation|co|gmbh|pte|plc|billing|receipts?|invoices?|payments?|team|support|no-?reply|via stripe)\b/g, ' ').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
// ผลตรวจผู้ส่งจาก Gmail · ข้อความในวงเล็บ ในเครื่องหมายคำพูด และหน้า @ เป็นของที่ผู้ส่งตั้งเอง จึงตัดออกก่อนและอ่านเฉพาะชื่อผลที่อยู่ต้นท่อน
function passed(auth: string, domain: string) {
  const own = baseOf(domain), same = (v?: string) => !!v && baseOf(v.slice(v.lastIndexOf('@') + 1).toLowerCase()) === own;
  const [host, ...parts] = auth.slice(0, 20_000).replace(/"[^"]*"/g, '').replace(/\([^()]*\)/g, ' ').split(';').map((x) => x.trim());
  if (!/^mx\.google\.com\b/i.test(host)) return false;
  return parts.some((x) => /^dmarc=pass\b/i.test(x) ? same(x.match(/\sheader\.from=(\S+)/i)?.[1]) : /^dkim=pass\b/i.test(x) && same(x.match(/\sheader\.[id]=(\S+)/i)?.[1]));
}
export type Read = { kind: 'receipt' | 'invoice'; vendor: string; vendor_key: string; amount: number | null; currency: string | null; ref: string; mid: string; paid_at: Date; skip: '' | 'amount' | 'sender' | 'zero' };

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
  const vendor = tidy((said ?? (disp.includes('@') ? '' : disp)) || baseOf(domain)).replace(/ via stripe$/i, '').slice(0, 80), nk = nameKey(vendor) || baseOf(domain);
  // ผู้ส่งต้องผ่านการตรวจของ Gmail (DMARC หรือ DKIM ของโดเมนเดียวกัน) กันใบเสร็จปลอม · Gmail ใส่ผลของตัวเองไว้บนสุด หัวชื่อเดียวกันที่อยู่ถัดลงไปอาจแนบมากับอีเมล
  const auth = hs.find((x) => x.name?.toLowerCase() === 'authentication-results')?.value ?? '';
  const trusted = !!domain && passed(auth, domain);
  const best = [tidy(texts.join('\n')), tidy(plain(htmls.join('\n'))), subject].map(amountOf).find((x) => x) ?? null, body = tidy(texts.join('\n') + ' ' + plain(htmls.join('\n')));
  const ref = (subject + ' ' + body).match(/(?:receipt|invoice|เลขที่ใบเสร็จ|เลขที่)(?: number| no\.?)? ?[:#]? ?#?((?=[\w-]*\d)[A-Z0-9][A-Z0-9-]{5,39})/i)?.[1]?.toUpperCase() ?? '';
  // อีเมลเตือนพูดถึงเงินก้อนที่มีใบแจ้งหนี้หรือใบเสร็จของตัวเองอยู่แล้ว ไม่นับ (จดเป็น zero = ไม่มียอดใหม่)
  const nudge = /\b(?:reminder|upcoming|overdue|past due)\b|ค้างชำระ/i.test(subject);
  const skip = !trusted ? 'sender' : nudge ? 'zero' : !best ? 'amount' : best.n === 0 ? 'zero' : best.n > 10_000_000 ? 'amount' : '';
  return { kind: /receipt|ใบเสร็จ|payment|ชำระ|thank/i.test(subject) && !/\bdue\b|ครบกำหนด/i.test(subject) ? 'receipt' : 'invoice', vendor, vendor_key: (nk + '@' + baseOf(domain)).slice(0, 200), amount: skip ? null : r2(best!.n), currency: skip ? null : best!.c, ref, mid: h('message-id') ? createHash('sha256').update(h('message-id').trim()).digest('hex').slice(0, 32) : '', paid_at: new Date(Number(m.internalDate) || Date.now()), skip };
}

// ---- ตรวจกล่องเมล ----
const QUERY = '{subject:receipt subject:invoice subject:"payment received" subject:"your payment" subject:"payment confirmation" subject:ใบเสร็จ subject:ใบเสร็จรับเงิน subject:ใบแจ้งหนี้ subject:ใบกำกับภาษี subject:การชำระเงิน} -subject:refund -subject:failed -subject:unsuccessful -subject:declined -subject:คืนเงิน -subject:reminder -subject:overdue -from:me';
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
// อ่านทีละ BATCH ฉบับ ฉบับที่เคยอ่านแล้วไม่อ่านซ้ำ · left = ยังเหลือ เรียกซ้ำได้จนเป็น 0
export async function scan(db: Db, s: { id: string; account_id: string }, access: string, now = new Date()) {
  const since = monthStart(now, 1), ids: string[] = []; let page = '';
  for (let i = 0; i < PAGES; i++) { const j: any = await gmail(access, 'messages?' + new URLSearchParams({ maxResults: '500', q: QUERY + ' after:' + Math.floor(since.getTime() / 1000), ...(page ? { pageToken: page } : {}) })); ids.push(...(j.messages ?? []).map((x: any) => String(x.id))); page = j.nextPageToken ?? ''; if (!page) break; }
  const seen = new Set((await db.query('select msg_id from eco_receipts where source_id = $1', [s.id])).rows.map((x) => x.msg_id)), todo = ids.filter((x) => !seen.has(x)), take = todo.slice(0, BATCH);
  for (let i = 0; i < take.length; i += 5) await Promise.all(take.slice(i, i + 5).map(async (id) => {
    const x = readMail(await gmail(access, 'messages/' + encodeURIComponent(id) + '?format=full'));
    await db.query('insert into eco_receipts (source_id, msg_id, account_id, kind, vendor, vendor_key, amount, currency, ref, mid, paid_at, skip) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) on conflict do nothing', [s.id, id, s.account_id, x.kind, x.vendor, x.vendor_key, x.amount, x.currency, x.ref, x.mid, x.paid_at, x.skip]);
  }));
  await db.query('delete from eco_receipts where source_id = $1 and paid_at < $2', [s.id, since]);
  return { read: take.length, left: todo.length - take.length };
}

// ---- รวมยอด ----
// เดือนนี้: ใบเสร็จจริงของเจ้าที่คนยืนยันแล้ว · เจ้าที่จ่ายทุกเดือนแต่ใบเสร็จเดือนนี้ยังไม่มา ใช้ยอดเดือนก่อนเป็น "รอบิล"
export async function receiptsOf(db: Db, uid: string, now = new Date()) {
  const start = monthStart(now), rows = (await db.query(`select r.source_id, r.msg_id, r.kind, r.vendor, r.vendor_key, r.amount::float8 as amount, r.currency, r.ref, r.mid, r.paid_at, r.skip, s.name as box from eco_receipts r join eco_sources s on s.id = r.source_id
    where r.account_id = $1 and r.paid_at >= $2 order by r.paid_at, r.msg_id`, [uid, monthStart(now, 1)])).rows;
  const rules = new Map((await db.query('select vendor_key, rule from eco_receipt_rules where account_id = $1', [uid])).rows.map((x) => [x.vendor_key, x.rule]));
  const mids = new Set<string>(), refs = new Set<string>(), once = rows.filter((x) => {
    if (x.skip) return false; const ref = x.ref && [x.vendor_key, x.ref, x.amount, x.currency, +x.paid_at >= +start].join('|');
    if ((x.mid && mids.has(x.mid)) || (ref && refs.has(ref))) return false; if (x.mid) mids.add(x.mid); if (ref) refs.add(ref); return true;
  });
  const nk = (x: any) => x.vendor_key.split('@')[0], bills = once.filter((x) => x.kind === 'receipt');
  // ใบแจ้งหนี้ที่มีใบเสร็จยอดเดียวกันตามมา = เงินก้อนเดียวกัน
  const good = once.filter((x) => { if (x.kind === 'receipt') return true; const i = bills.findIndex((b) => nk(b) === nk(x) && b.amount === x.amount && b.currency === x.currency && Math.abs(+b.paid_at - +x.paid_at) < 10 * 864e5); if (i < 0) return true; bills.splice(i, 1); return false; });
  const zero = (): Money => ({ THB: 0, USD: 0 }), paid = zero(), expected = zero(), map = new Map<string, any>();
  for (const x of good) {
    const v = map.get(x.vendor_key) ?? { key: x.vendor_key, name: x.vendor, rule: rules.get(x.vendor_key) ?? '', now: zero(), before: zero(), n: 0, last: null, boxes: [] as string[] }; map.set(x.vendor_key, v);
    const b = +x.paid_at >= +start ? v.now : v.before; b[x.currency as 'THB'] = r2(b[x.currency as 'THB'] + x.amount); v.n++; v.name = x.vendor; v.last = { amount: x.amount, currency: x.currency, at: x.paid_at }; if (!v.boxes.includes(x.box)) v.boxes.push(x.box);
  }
  const vendors = [...map.values()].map((v) => {
    const came = v.now.THB + v.now.USD > 0, wait = v.rule === 'month' && !came;
    for (const c of ['THB', 'USD'] as const) { if (v.rule === 'month' || v.rule === 'once') paid[c] = r2(paid[c] + v.now[c]); if (wait) expected[c] = r2(expected[c] + v.before[c]); }
    return { ...v, state: wait ? 'wait' : came ? 'paid' : '' };
  });
  return { vendors, paid, expected, unread: rows.filter((x) => x.skip === 'amount').length, untrusted: rows.filter((x) => x.skip === 'sender').length };
}
export async function setRule(db: Db, uid: string, b: any) {
  const key = typeof b?.key === 'string' ? b.key : '', rule = b?.rule;
  if (!['month', 'once', 'no', ''].includes(rule)) throw new Err(400, 'bad', 'เลือกว่าจะนับเจ้านี้อย่างไร');
  if (!key || !(await db.query('select 1 from eco_receipts where account_id = $1 and vendor_key = $2 limit 1', [uid, key])).rowCount) throw new Err(404, 'none', 'ไม่พบใบเสร็จของเจ้านี้');
  if (rule) await db.query('insert into eco_receipt_rules (account_id, vendor_key, rule) values ($1,$2,$3) on conflict (account_id, vendor_key) do update set rule = excluded.rule, at = now()', [uid, key, rule]);
  else await db.query('delete from eco_receipt_rules where account_id = $1 and vendor_key = $2', [uid, key]);
}
