// ตัวแสดง Markdown ของผลงาน (design/prototype/Md.dc.html): แยกชิ้นถูก และไม่มีทางกลายเป็น HTML
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../../design/prototype/Md.dc.html', import.meta.url), 'utf8'), js = html.slice(html.indexOf('<script type="text/x-dc"')), code = js.slice(js.indexOf('>') + 1, js.indexOf('</script>'));
const parse: (t: any) => any[] = new Function('class DCLogic {}\n' + code + '\nreturn parse;')();
test('ตาราง หัวข้อ รายการ กล่องเลือก และโค้ด', () => {
  const b = parse('# แผน\nย่อหน้า **หนา** ปกติ\n\n| # | งาน | สถานะ |\n|---|:---:|---|\n| 1 | ตอบ **อีเมล** | ☐ |\n| 2 | a \\| b |\n\n- [ ] ทำ\n  - [x] เสร็จ\n1. หนึ่ง\n---\n```js\n| ไม่ใช่ | ตาราง |\n```'); assert.deepEqual(b.map((x) => ['h', 'p', 'tb', 'li', 'hr', 'code'].find((k) => x[k])), ['h', 'p', 'tb', 'li', 'li', 'li', 'hr', 'code']);
  assert.deepEqual(b[1].s.map((x: any) => [x.t, x.w]), [['ย่อหน้า ', 400], ['หนา', 600], [' ปกติ', 400]]); assert.deepEqual(b[2].rows.map((r: any) => r.c.map((c: any) => c.t)), [['#', 'งาน', 'สถานะ'], ['1', 'ตอบ อีเมล', '☐'], ['2', 'a | b', '']]); assert.deepEqual(b.slice(3, 6).map((x) => x.mark), ['☐', '☑', '1.']);
});
test('โค้ดแฝงเป็นแค่ตัวหนังสือ ลิงก์ไม่กดเองได้ และแม่แบบไม่ใช้ HTML ดิบ', () => { const evil = '<img src=x onerror=alert(1)>\n\n[กด](javascript:alert(1))\n\n![x](https://track.example/p.gif)'; const b = parse(evil); assert.equal(b[0].s[0].t, '<img src=x onerror=alert(1)>'); assert.match(b[1].s[0].t, /^กด \(javascript/); assert.equal(b[2].s[0].t, 'รูป: x'); assert.doesNotMatch(html, /innerHTML|dangerously|<a |<img/); });
test('ข้อความว่าง ผิดรูป และยาวมากไม่ล้มและไม่ค้าง', () => { for (const x of [undefined, null, '', '|', '|---|', '```', '** **', 12]) assert.ok(Array.isArray(parse(x))); for (const x of ['| a '.repeat(3000), '**a'.repeat(20000), '- '.repeat(20000), '[a]('.repeat(5000), '| a '.repeat(370) + '\n' + '|--'.repeat(490), '![', '[a]('.repeat(370), '**a'.repeat(490), '- '.repeat(700), '_ '.repeat(700) + 'x', '#' + ' '.repeat(1400) + 'x', ('**a[b](c'.repeat(60) + '\n').repeat(60), 'ก'.repeat(100000), '```\n'.repeat(5000), '| a | b |\n|---|---|\n' + '| 1 | 2 |\n'.repeat(3000)]) { const t = performance.now(); parse(x); const ms = performance.now() - t; assert.ok(ms < 500, x.slice(0, 12) + ' ใช้เวลา ' + ms); } });
