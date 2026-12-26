// หน้า GHOLA · Agentic Training Labs: เปิดได้เลยไม่มีหน้าเข้าสู่ระบบคั่น · ข้อมูลของบัญชีมาจาก /api/ghola ซึ่งตรวจสิทธิ์ทุกครั้ง
import { gholaOpen, gholaUser } from '@/lib/ghola';
import { currentUser } from '@/lib/auth';
import { door, PRIVATE } from '@/lib/door';
export const dynamic = 'force-dynamic';
const HTML = `<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GHOLA · Agentic Training Labs</title>
<meta name="description" content="สร้าง สอน และแบ่งปัน AI agent"><link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@300;400;500;600;700&family=Inter:wght@300;400;500;600;700&display=swap"><link rel="stylesheet" href="/ghola/style.css"></head>
<body data-bg="white">
<div id="start" class="boot" role="status"><p class="mut">กำลังเปิด…</p></div>
<div id="app" hidden>
  <header><span class="brand"><canvas class="tile logo" width="24" height="24" aria-hidden="true"></canvas><span>GHOLA<small>Agentic Training Labs</small></span></span>
    <nav aria-label="หน้าหลัก"><button data-a="view" data-v="labs">Labs</button><button data-a="view" data-v="collection">Collection</button><button data-a="view" data-v="library">Library</button><button data-a="view" data-v="community">Community</button></nav><span class="grow"></span>
    <span class="two" role="group" aria-label="สีพื้นหลัง"><button data-a="bg" data-v="white" aria-label="พื้นขาว"></button><button data-a="bg" data-v="black" aria-label="พื้นดำ"></button></span>
    <button id="who" class="me" data-a="view" data-v="account" aria-label="ตั้งค่าบัญชี"></button></header>
  <p id="note" role="alert" hidden></p>
  <main id="main"></main>
</div>
<dialog id="keyDlg" aria-label="API Key"></dialog><dialog id="inDlg" aria-label="เข้าสู่ระบบ GHOLA"></dialog><div id="toast" role="status"></div>
<noscript>ต้องเปิด JavaScript เพื่อใช้ GHOLA</noscript>
<script type="module" src="/ghola/app.js"></script>
</body></html>`;
export async function GET(req: Request) {
  // ทั้งโดเมนปิดอยู่: หน้านี้เปิดได้เฉพาะคนที่เข้าสู่ระบบและได้รับเชิญ
  if (await door() === PRIVATE && !(await gholaUser()) && !(await currentUser())) return Response.redirect(new URL(PRIVATE, req.url), 307);
  await gholaOpen();
  return new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
