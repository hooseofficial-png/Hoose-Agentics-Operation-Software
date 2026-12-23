// กติกาเดียวของการแก้ผลงาน ใช้ทั้งหน้าจอและ server เพื่อให้ผลตรงกันเสมอ
// ลำดับหัวข้อที่ Claude ตอบอ้างถึงของเดิม จึงแทนและลบก่อน แล้วค่อยแทรก
export function patch<T>(old: T[], changes: any[], to: (section: any) => T): T[] {
  const s = [...old], cut = new Set<number>(), add: [number, T][] = [];
  for (const c of Array.isArray(changes) ? changes : []) {
    const i = Math.max(0, Math.min(s.length - 1, (Number(c?.at) || 1) - 1));
    if (c?.do === 'remove') cut.add(i); else if (!c?.section) continue; else if (c.do === 'replace') s[i] = to(c.section); else if (c.do === 'add') add.push([i, to(c.section)]);
  }
  const out = s.length ? s.flatMap((b, i) => [...(cut.has(i) ? [] : [b]), ...add.filter((a) => a[0] === i).map((a) => a[1])]) : add.map((a) => a[1]);
  return out.length ? out : old;
}
// ชื่อคนทำ: Claude ตอบเป็น key ตอนสร้าง และเป็นชื่อตอนแก้
export const whoIs = (who: unknown, parts: { key: string; name: string }[]) => parts.find((p) => p.key === who || p.name === who)?.name ?? '';
