// ฝั่งเบราว์เซอร์ของกุญแจเจ้าของ: ส่งคำสั่ง → server ขอลายเซ็น (428) → ยืนยันด้วย passkey → ส่งซ้ำพร้อมลายเซ็น
const from = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const to = (b: ArrayBuffer | Uint8Array) => btoa(Array.from(new Uint8Array(b as ArrayBuffer), (c) => String.fromCharCode(c)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fail = (e: any) => e?.name === 'NotAllowedError' ? 'ยังไม่ได้ยืนยันด้วย passkey คำสั่งนี้จึงไม่ถูกทำ' : e?.name === 'InvalidStateError' ? 'อุปกรณ์นี้มี passkey อยู่แล้ว' : 'อุปกรณ์นี้ใช้ passkey ไม่ได้ ลองเบราว์เซอร์หรืออุปกรณ์อื่น';
export type Reply = { ok: boolean; status: number; b: any };
async function send(url: string, method: string, b: unknown, proof?: string): Promise<Reply> {
  const r = await fetch(url, { method, cache: 'no-store', headers: { ...(b === undefined ? {} : { 'content-type': 'application/json' }), ...(proof ? { 'x-owner-proof': proof } : {}) }, ...(b === undefined ? {} : { body: JSON.stringify(b) }) }).catch(() => null);
  return { ok: !!r?.ok, status: r?.status ?? 0, b: await r?.json().catch(() => null) ?? {} };
}
/** ใช้แทน fetch กับทุกคำสั่งเจ้าของ */
export async function ownerCall(url: string, method = 'GET', b?: unknown): Promise<Reply> {
  const r = await send(url, method, b); if (r.status !== 428) return r;
  try {
    const c = await navigator.credentials.get({ publicKey: { challenge: from(r.b.challenge), rpId: r.b.rp, userVerification: 'required', timeout: 110_000, allowCredentials: r.b.creds.map((id: string) => ({ type: 'public-key', id: from(id) })) } }) as PublicKeyCredential | null;
    if (!c) throw new Error('none'); const a = c.response as AuthenticatorAssertionResponse;
    return await send(url, method, b, btoa(JSON.stringify({ id: r.b.id, cred: to(c.rawId), client: to(a.clientDataJSON), auth: to(a.authenticatorData), sig: to(a.signature) })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
  } catch (e) { return { ok: false, status: 0, b: { say: fail(e) } }; }
}
export async function addKey(name: string): Promise<Reply> {
  const s = await send('/api/owner/keys', 'POST', { do: 'start' }); if (!s.ok) return s;
  try {
    // user.id สุ่มทุกครั้ง: ดอกใหม่ในอุปกรณ์เดิมไม่ทับดอกเก่า
    const c = await navigator.credentials.create({ publicKey: { challenge: from(s.b.challenge), rp: { id: s.b.rp, name: 'QUARK' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'QUARK · ' + name, displayName: 'เจ้าของ QUARK' }, pubKeyCredParams: [-7, -8, -257].map((alg) => ({ type: 'public-key' as const, alg })), authenticatorSelection: { userVerification: 'required', residentKey: 'preferred' }, attestation: 'none', timeout: 110_000, excludeCredentials: s.b.skip.map((id: string) => ({ type: 'public-key', id: from(id) })) } }) as PublicKeyCredential | null;
    if (!c) throw new Error('none'); const a = c.response as AuthenticatorAttestationResponse, pk = a.getPublicKey(); if (!pk) throw new Error('alg');
    return await send('/api/owner/keys', 'POST', { do: 'finish', id: s.b.id, name, cred: to(c.rawId), client: to(a.clientDataJSON), auth: to(a.getAuthenticatorData()), spki: to(pk) });
  } catch (e) { return { ok: false, status: 0, b: { say: fail(e) } }; }
}
