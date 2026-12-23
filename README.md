# Hoose · QUARK และ GHOLA

**[Overview / Tasks](TASKS.md) · [Full-stack Roadmap](docs/07-roadmap.md) · [คู่มือ Claude และ Codex](AGENTS.md)**

QUARK จัดการงานและทีม ส่วน GHOLA ใช้สร้างและฝึก Agent เป้าหมายคือแยกฐานข้อมูลทั้งสองแอปและเชื่อมผ่าน Agent API เท่านั้น [ติดตามการแยกฐาน](https://github.com/hooseofficial-png/Hoose-Agentics-Operation-Software/pull/1)

## QUARK

แพลตฟอร์มเดียวที่ Agentics หลายตัวทำงานร่วมกัน โดย**คนเป็นผู้ควบคุม เช็ก และตัดสินใจ** · เป็นหลังบ้านของธุรกิจ ใช้ Claude เป็นสมอง

- ต้นแบบที่กดได้: https://claude.ai/artifact/DAgyaKvBHw43JBJ1X4ukqC (ต้องได้รับสิทธิ์จากเจ้าของ)

## อ่านตามลำดับนี้
| ไฟล์ | เรื่อง |
|---|---|
| [docs/01-product.md](docs/01-product.md) | สินค้าคืออะไร แต่ละหน้าทำอะไร |
| [docs/02-agents.md](docs/02-agents.md) | Agents ระดับ ทีม Process Janitor ผู้ช่วยกลาง |
| [docs/03-design-rules.md](docs/03-design-rules.md) | กติกาหน้าตาที่เจ้าของกำหนด |
| [docs/04-commercial.md](docs/04-commercial.md) | แพ็กเกจ เครดิต ต้นทุน |
| [docs/05-ai-backend.md](docs/05-ai-backend.md) | วิธีต่อ Claude และวิธีตรวจว่าต่อได้จริง |
| [docs/06-claude-code-link.md](docs/06-claude-code-link.md) | เชื่อมโปรเจกต์จาก Claude Code ของลูกค้า |
| [docs/07-roadmap.md](docs/07-roadmap.md) | แผนพัฒนาทั้งสองแอปและเกณฑ์ตรวจรับ |

## โครงไฟล์
- `design/prototype/` ต้นฉบับหน้าจอ QUARK ที่ scripts/build-proto.mjs ใช้สร้างส่วนประกอบ
- `server/` โค้ดหลังบ้าน AI เครดิต ฐานข้อมูล และชุดทดสอบ
- `examples/nextjs/` ตัวอย่าง route

## เริ่ม
```bash
npm install
# ต้องมี Postgres ในเครื่อง · เทสต์จะล้าง schema public ของฐานข้อมูลนี้
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5544/postgres npm test
```
ก่อนส่งงาน อ่าน [CONTRIBUTING.md](CONTRIBUTING.md)
