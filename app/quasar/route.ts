// หน้า Quasar: ต้องล็อกอินด้วยบัญชี Ecosystem ก่อน · หน้าตาและโค้ดอยู่ที่ public/quasar ข้อมูลทุกชิ้นมาจาก /api/quasar
import { currentUser } from '@/lib/auth';
export const dynamic = 'force-dynamic';
const HTML = `<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Quasar</title>
<meta name="description" content="สร้าง สอน และแบ่งปัน AI agent"><link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@300;400;500;600;700&family=Inter:wght@300;400;500;600;700&display=swap"><link rel="stylesheet" href="/quasar/style.css"></head>
<body data-bg="white">
<div id="start" class="boot" role="status"><p class="mut">กำลังเปิด…</p></div>
<div id="app" hidden>
  <header><span class="brand"><canvas class="tile logo" width="24" height="24" aria-hidden="true"></canvas>Quasar</span>
    <nav aria-label="หน้าหลัก"><button data-a="view" data-v="labs">Labs</button><button data-a="view" data-v="collection">Collection</button><button data-a="view" data-v="library">Library</button><button data-a="view" data-v="community">Community</button></nav><span class="grow"></span>
    <span class="two" role="group" aria-label="สีพื้นหลัง"><button data-a="bg" data-v="white" aria-label="พื้นขาว"></button><button data-a="bg" data-v="black" aria-label="พื้นดำ"></button></span>
    <button id="who" class="me" data-a="view" data-v="account" aria-label="ตั้งค่าบัญชี"></button></header>
  <p id="note" role="alert" hidden></p>
  <main id="main"></main>
</div>
<dialog id="keyDlg" aria-label="API Key"></dialog><div id="toast" role="status"></div>
<noscript>ต้องเปิด JavaScript เพื่อใช้ Quasar</noscript>
<script type="module" src="/quasar/app.js"></script>
</body></html>`;
export async function GET(req: Request) {
  if (!(await currentUser())) return new Response(null, { status: 303, headers: { location: '/login?next=/quasar', 'cache-control': 'no-store' } });
  return new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
