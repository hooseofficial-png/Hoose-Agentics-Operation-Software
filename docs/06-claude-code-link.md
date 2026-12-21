# เชื่อมโปรเจกต์จาก Claude Code ของลูกค้า

ลูกค้าที่สร้างซอฟต์แวร์เองใน Claude Code นำโปรเจกต์และ Dashboard เข้ามาได้ · ผู้ช่วยกลางอ่าน แก้ สั่งรันได้ตามสิทธิ์ · **งานรันบนเครื่องลูกค้า**

- ลูกค้าล็อกอินและจ่าย Claude Code ของตัวเอง แอปห้ามขอ เก็บ หรือส่งต่อการล็อกอินนั้น ([กติกา](https://code.claude.com/docs/en/legal-and-compliance))
- ลูกค้ารัน `claude mcp add --transport http hoose https://<โดเมน>/mcp` แล้วยืนยันตัวกับแอปเรา
- ไฟล์กลาง `hoose.project.json`: `name, description, stack[], dashboard[{title,value,series[]}], operations[]`
- สิทธิ์: อ่าน / แก้ไฟล์ / รันงาน · เริ่มต้นเปิดแค่อ่าน · แก้และรันต้องอนุมัติใน My jobs ทุกครั้ง
- MCP tools ที่ต้องเขียน: `sync_project`, `next_task`, `report_result`
- MCP เริ่มงานในเครื่องลูกค้าเองไม่ได้ ต้องมีตัวรันที่เปิดไว้ หรือให้ลูกค้ากดรับงาน
