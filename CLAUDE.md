# QUARK · คู่มือสำหรับ Claude Code และทีม

อ่านไฟล์นี้ก่อนแก้ทุกครั้ง · ตอบเจ้าของเป็นภาษาไทย สั้น ตรง · เจ้าของ: HOOSE Official (zhoujirapat@gmail.com)

> **QUARK FIRST** (เจ้าของสั่ง 23 ธ.ค. 2026, `AGENTS.md`): พัฒนา QUARK เท่านั้น GHOLA พักทั้งหมด · QUARK ห้าม import โมดูลหรืออ่านฐานของ GHOLA (`server/test/boundary.test.ts` กันไว้) · ส่วนที่เขียนว่า QUARK ดึงสมองผ่าน `brainFor` ด้านล่างเลิกใช้แล้ว

## สินค้าคืออะไร
แพลตฟอร์มที่ Agentics (AI agents) หลายตัวทำงานร่วมกัน **คนเป็นผู้ควบคุม เช็ก และตัดสินใจ** · AI เสนอ คนอนุมัติ · ขายเป็นแพ็กเกจ credits

## กติกาการพัฒนา (เจ้าของสั่ง 22 ธ.ค. 2026 · ใช้กับทุกงานใน repo นี้)
**กฎเหล็ก**
- ห้าม Mock Data หรือ Hardcoded Data ใน Production Path · ตัวจำลองมีได้เฉพาะใน `server/test/`
- ห้าม API ที่ตอบสำเร็จโดยไม่มี Business Logic จริง · ต้องต่อฐานข้อมูลจริง
- ทุก endpoint ต้องมี Authentication, Authorization (ผูก `account_id`), Validation และ Error Handling
- ห้ามแก้ schema ข้าม migration · ไฟล์ใน `server/sql/` เพิ่มเลขถัดไป รันซ้ำได้ และลองบน Neon branch ก่อน production เสมอ

**ลำดับ:** 1 Database → 2 Backend → 3 Testing → 4 Frontend (loading / empty / error) → 5 Production verification

**ทุก Feature ต้องรายงาน:** Files changed · Database (migration ที่รันจริง) · API (endpoint + status code) · Testing (คำสั่ง + ผลจริง) · Build (ผลจริง) · Known issues · **ยังไม่ได้รันหรือทดสอบ ห้ามบอกว่าเสร็จ**

**มาตรฐาน**
- Stack: Next.js 16 · Node 22 · Postgres 17 (Neon) ผ่าน `pg` · Claude API · Vercel · ไม่เพิ่ม dependency ถ้าไม่จำเป็น
- Database: ตารางขึ้นต้น `eco_` (Ecosystem) หรือ `qs_` (GHOLA) · foreign key + `on delete cascade` · check constraint · index ทุก foreign key ที่ใช้ค้น · เปิด RLS ทุกตาราง
- API: JSON · `401` ไม่ล็อกอิน · `403` ไม่มีสิทธิ์หรือ origin ผิด · `404` ไม่มีหรือไม่ใช่ของบัญชีนี้ · `400` ข้อมูลผิด · `409` ชนกัน · `429` ถี่เกิน · `502/503/504` ฝั่ง AI · error มี `say` เป็นภาษาไทยที่ผู้ใช้อ่านได้
- Security: เก็บ key เป็น hash · ปิดข้อมูลส่วนตัวที่ server · Prompt อยู่ที่ server · ความลับอยู่ใน Vercel env เท่านั้น
- Definition of Done: เทสต์ผ่านกับ Postgres จริง + `npm run build` ผ่าน + migration ลง production + ตรวจบนเว็บจริง + รายงานครบ 6 หัวข้อ

## GHOLA (`/ghola`) · สร้าง สอน และแบ่งปัน agent
- **GHOLA = Agentic Training Labs ไม่ใช่ Workspace** (เจ้าของย้ำ 22 ธ.ค. 2026) · QUARK = Workspace · งานที่สั่งใน GHOLA แก้ในโฟลเดอร์ `ghola` เท่านั้น ห้ามแตะ `design/prototype` และ `app/x` ถ้าไม่ได้สั่ง · ห้ามใช้คำว่า Workspace ในหน้า GHOLA
- **ไม่มีหน้าเข้าสู่ระบบคั่น:** เปิด `/ghola` ได้เลย ถามเข้าสู่ระบบเมื่อต้องบันทึก ดูข้อมูลของตัวเอง หรือใช้ AI · session ของตัวเอง (cookie `ghola_s`, `lib/ghola.ts`) แยกจาก QUARK (`eco_s`) · บัญชีชุดเดียวกัน · ถ้าล็อกอิน QUARK อยู่จะเข้าได้เองเว้นแต่เพิ่งกดออก
- จุดเดียวที่สองแอปคุยกัน: `/api/ghola-link` (ใช้ session ของ QUARK) และ `brainFor` · ชื่อเดิม Quasar เหลือแค่ตาราง `qs_*`, ไฟล์ SQL และลิงก์เก่าที่ redirect ใน `next.config.mjs`
- บัญชี ฐานข้อมูล และ credits ชุดเดียวกับ Ecosystem · หน้า `app/ghola/route.ts` → `public/ghola/` (engine.js วาดตัวละคร + ตัวค้น · data.js กติกาและ Prompt ที่ server ใช้ร่วม · app.js หน้าจอ)
- Server: `server/src/ghola/` api.ts (เส้นทาง + validation) · store.ts (SQL) · sandbox.ts + net.ts (โค้ดของเจ้าของ) · train.ts (เทรนทีละขั้น) · claude.ts (เรียก Claude ผ่าน `eco_ai_begin/end`) · SQL `008_quasar.sql` `009_quasar_link.sql`
- เทรน: `POST agents/:id/train` แล้วเรียก `POST agents/:id/train/:run` ซ้ำจนจบ · ข้อสอบและคะแนนทำที่ server เท่านั้น · lease 75 วิ กันทำซ้อน · ปิดหน้าแล้วทำต่อได้
- API ภายนอก: `GET|POST /api/ghola/v1/agent` ด้วย `Bearer hoose_ag_…` · สิทธิ์จริง = ของ key ∩ ของ agent · 30 ครั้ง/นาที
- ใครใช้ AI ได้: `qs_settings.ai_plans` (ตอนนี้ `{owner}`) · เปิดเพิ่ม: `update qs_settings set ai_plans = '{owner,plus,ent}'` · ราคาใน `eco_ai_actions` แถว `qs_*`
- **Lab = สมอง** (`009_quasar_link.sql`): แก้ใน Lab แล้วทุกที่ที่เชื่อมด้วย key ใช้ของใหม่ทันที · key scope `*` = ความสามารถทั้งหมดของ agent ตอนนั้น · key ที่เลือกสิทธิ์เองจะคงที่
- เลเวล: ใช้งาน 1 งาน = 10 XP, เทรนที่ดีขึ้น = 30 XP, Lv = ⌊√(XP/30)⌋+1 · "ใช้อยู่ที่" มาจาก `qs_key_places` (การเรียกจริง) · Inactive = ทุกที่เรียกไม่ได้ (403 `inactive`)
- เข้า QUARK: Agents › Import › API key วาง `hoose_ag_…` → `/api/ghola-link` เก็บแค่รหัสลิงก์ใน `asset.qs` ไม่เก็บ key · `/api/ai` ดึงสมองล่าสุดผ่าน `brainFor`
- หน้าเว็บอื่น: key `hoose_pk_…` ผูก origin + เพดานต่อวัน · ฝังด้วย `public/ghola/embed.js` · server อื่นส่ง header `x-hoose-app` บอกชื่อแอป
- โค้ดของเจ้าของ (`qs_codes`, เฉพาะ `ai_plans`): `server` รันใน QuickJS (`sandbox.ts` 16 MB, ไม่เห็น env/ไฟล์/DB, fetch ผ่าน `net.ts` กัน SSRF) agent เรียกเองได้ ≤2 ครั้งต่องาน · `page` รันในเว็บที่ฝัง Mod · ไม่ออก Community
- โมเดล Sonnet 5.5 ทุกแพ็กเกจ · ตัวตั้งต้น 6 ตัวอยู่ในตาราง `qs_public_agents` ไม่ได้ฝังในโค้ด

## ระบบที่ขึ้นอยู่จริง
| ส่วน | ที่อยู่ |
|---|---|
| เว็บ | https://kuy.world (www พามาที่นี่) · ลิงก์เดิม https://hoose-ecosystem.vercel.app ยังใช้ได้ (Vercel team `hooseofficial`, project `hoose-ecosystem`, ภูมิภาค sin1) |
| Deploy | push เข้า `main` ของ repo นี้ → Vercel build และขึ้นเอง |
| ฐานข้อมูล | Neon project `hoose-ecosystem` (id `spring-hall-64029453`, aws-ap-southeast-1, Postgres 17) |
| ตัวแปรบน Vercel | `DATABASE_URL`, `ANTHROPIC_API_KEY`, `OWNER_EMAIL`, `TOKEN_KEY` (เข้ารหัส token และไฟล์ ห้ามเปลี่ยน) · ยังไม่ใส่: `RESEND_API_KEY` + `MAIL_FROM` (อีเมล), `OAUTH_GOOGLE_ID` + `OAUTH_GOOGLE_SECRET` (Google Login) · **ห้ามใส่ค่าในโค้ดหรือแชต** |
| ต้นแบบหน้าตา | https://claude.ai/artifact/DAgyaKvBHw43JBJ1X4ukqC (Design canvas) = `design/prototype/` |

## โครงไฟล์
```
app/
  [page]/page.tsx        หน้าแอปทุกหน้า: /overview /office /agents ... (ต้องล็อกอิน) · ชื่อลิงก์อยู่ที่ lib/pages.ts ที่เดียว ลิงก์เดิม /X.dc.html พาไปลิงก์สั้น
  x/runtime.tsx          ตัวแสดงผลต้นแบบ: อ่าน .dc.html → React (ของเราเอง ไม่ใช้ runtime ของ Anthropic)
  x/sync.ts              ซิงก์ทีละ Workspace พร้อมเลขรุ่น เก็บร่าง รวมงาน และถามเมื่อชน (x/Clash.ts) · ตัวรวมอยู่ที่ lib/merge.ts
  x/real.ts              สะพานไป API จริง (window.__ecoReal: make / fix / train / sum / ask / plan + meet / proc / upload / link / guard / resume)
  x/Proto.tsx            โหลดหน้า: sync → real → prepare → render
  login/page.tsx         สมัคร / เข้าสู่ระบบ (หน้าเดียวที่ไม่ได้มาจากต้นแบบ)
  logout/route.ts
  api/state              GET ข้อมูลบัญชี + credits · PUT/POST เก็บ (sendBeacon ใช้ POST)
  api/ai                 ทุกงาน AI → server/src/brain.ts · GET ?id= รับคำตอบประชุมทีมที่ค้างไว้
  api/files, api/files/[id]  ไฟล์จริงของ Workspace (server/src/files.ts)
  api/guard              Passcode ยาม ตรวจที่ server (server/src/guard.ts)
  api/problems           ปัญหาจริงของ Workspace (server/src/problems.ts)
  api/read               อ่านข้อความจากลิงก์ https สาธารณะ
  api/proto/[name]       หน้าเฉพาะบัญชีเจ้าของ (ตอนนี้ไม่มีหน้าไหนใช้แล้ว)
  api/admin/ai           เฉพาะเจ้าของ: ตรวจการเชื่อม Claude, เปิด/ปิด AI, เพดานงบ
  api/auth/*, api/usage, api/clients, api/outcomes   (ชุดระยะ 1 ยังใช้ได้)
lib/        db.ts (pg Pool) · auth.ts (scrypt, session cookie) · http.ts (guard, same-origin) · agents.ts
server/
  src/brain.ts           สมอง AI: เลือกโมเดล, prompt caching, JSON schema, จอง/หัก/คืน credits
  src/recommend.ts       อัลกอริทึมแนะนำของใน Pool (ไม่ใช้ LLM)
  sql/001_ai_credits.sql แพ็กเกจ credits การเรียก AI ลูกค้า ผลงาน
  sql/002_rnd_draft.sql  ร่าง R&D (ยังไม่ใช้จริง)
  sql/003_app.sql        ผู้ใช้ session workspace สมาชิก eco_app_state
  sql/004_sources.sql    แหล่งข้อมูลที่เชื่อมจริง (ลิงก์, Webhook)
  sql/005_oauth.sql      token OAuth ที่เข้ารหัสแล้ว
  sql/007_ai_result.sql  ช่องเก็บคำตอบประชุมทีมใน eco_ai_calls
  sql/009_quasar_link.sql  GHOLA รอบ 2
  sql/010_files_guard.sql  eco_files (เข้ารหัส) และ eco_guard_pins
  sql/011_auth.sql       ยืนยันอีเมล ลิงก์ตั้งรหัสใหม่ จำกัดจำนวนครั้ง และค่ารับสมัคร
  src/account.ts         สมัคร ยืนยัน ลืมรหัส Google และ limit (ไม่ผูกกับ Next) · src/mail.ts ส่งอีเมลผ่าน Resend
  sql/014_workspace_map.sql  จับคู่ Workspace ในหน้าจอกับ eco_workspaces + เลขรุ่น · ตรวจผลด้วย sql/checks/workspaces.sql
  src/state.ts           บันทึกข้อมูลหน้าจอแบบเทียบรุ่น · src/space.ts ตรวจสิทธิ์ Workspace
  test/*.test.ts         เทสต์กับ Postgres จริง (ในเครื่องหรือใน CI)
scripts/build-proto.mjs  ตอน build: design/prototype/*.dc.html → public/proto/*.json + จุดต่อ AI จริง (HOOKS, TPL)
design/prototype/        **ต้นฉบับหน้าตาทั้งหมด** แก้หน้าตาที่นี่ แล้ว build
public/_blob/            โลโก้แอปที่ต้นแบบใช้ (ชื่อไฟล์ = id ในต้นแบบ + .png)
docs/ research/          เอกสารทีม และ R&D
```

## หลักการทำงานของหน้าตา (สำคัญที่สุด)
- **ต้นแบบคือแหล่งจริง** ห้ามเขียนหน้าใหม่แยก ถ้าจะเปลี่ยนหน้าตาให้แก้ `design/prototype/*.dc.html` แล้ว `npm run build`
- แม่แบบ: `<x-dc>` มี `<helmet>` (style/link) + HTML ที่มีช่อง `{{a.b}}` (อ่านทีละจุดเท่านั้น), `<sc-for list as>`, `<sc-if value>`, `<dc-import name="X" kebab-props>` · สคริปต์ `<script type="text/x-dc">` มีโค้ดร่วม + `class Component extends DCLogic { renderVals() }`
- ค่าใน `{{}}` เป็นค่าดิบเมื่ออยู่เดี่ยวๆ (ฟังก์ชัน, boolean), ถ้าปนข้อความจะต่อเป็นสตริง · `style` แปลงเป็น object · input ที่ไม่มี onChange ใช้ defaultValue
- **ห้ามมีข้อมูลจริงหรือข้อมูลตัวอย่างของ HOOSE ในต้นแบบ** (`public/proto` ใครก็เปิดได้): ทุกหน้าอ่านจาก Store หรือ API เท่านั้น · build ล้มถ้าเจอคำใน `SECRET`
- เชื่อมของจริงด้วย **hook ตอน build** (`scripts/build-proto.mjs`): หาข้อความในสคริปต์ต้นแบบแล้วต่อท้ายด้วย `window.__ecoReal?.xxx(...)` · หาไม่เจอ build ต้องล้ม (ตั้งใจ) เพื่อไม่ให้หลุดเงียบ

## โครงข้อมูล (data structures)
**ฝั่งหน้าจอ** (localStorage `hoose-eco-v3`, ซิงก์ไป `eco_app_state.data` ต่อบัญชี):
```
{ cur, list: [{id,name,kind}], spaces: { [wsId]: Space } }
Space = { assets[], folders[], data[], mem{}, flows{}, shelf[], rank{}, org{id,name,nodes[],links[]}, teams{}, mind{}, outs[],
          meet, lab, access{}, rules{}, off{}, reps[], trash[], swept, members[], jobs[], skip{}, run, pending[], go, plan,
          jan, links[], chat{open,msgs[]}, notes[], sources[], desk[], sfold[], care{}, lock?, locks[], join?, joined?, sessions? }
asset = { id, kind: deck|contract|scope|template|flow|agent, name, prompt, parts[{key,name,note}], refs[], body[{t,p,who,ref}],
          vers[{body,extra,refs,why}], cur, ver, client, folder, proc, chain, ai: run|done|fail, ... }
```
- `page:hoose-acct` = `{plan, used{[plan]:n}, log[], pack[]}` · แอปจริงเขียนทับ plan/used จาก server ทุกครั้งที่เปิดและหลังใช้ AI
- **ห้ามใช้ Workspace ID จากคำขอโดยไม่ผ่าน `spaceOf()`** · ได้ `id` จริงใน `eco_workspaces` ใช้บันทึกงาน AI ผลงาน และค่าใช้จ่าย · ไม่บอก Workspace และมีหลายพื้นที่ = 400 ห้ามเลือกให้เอง
- `eco-sync` = เลขรุ่นและลายนิ้วมือที่ server ยืนยันล่าสุด · ข้อมูลที่ต่างจากนี้คือร่างที่ยังไม่ถึง server ห้ามเขียนทับ · ค่าใหม่ที่ระบบจดเองใน Space ให้เพิ่มใน `AUTO` ของ `lib/merge.ts`
- `eco-owner` = id ผู้ใช้ของข้อมูลในเบราว์เซอร์ · เปลี่ยนบัญชีแล้วล้างของเก่าก่อน

**ฝั่ง server** (Postgres): `eco_plans`, `eco_accounts(credits_left, plan_until)`, `eco_ai_actions(credits, max_in, max_out)`, `eco_ai_calls`, `eco_ai_settings(enabled, month_cap_usd)`, `eco_users`, `eco_user_sessions(token_hash)`, `eco_workspaces`, `eco_members`, `eco_app_state`, `eco_clients`, `eco_outcomes`, `eco_outcome_rounds` · RLS เปิดทุกตาราง (แอปต่อด้วย owner role)

## อัลกอริทึมหลัก
- **Credits แบบไม่มีวันติดลบ:** `eco_ai_begin` ล็อก advisory → ตรวจซ้ำ/แพ็กเกจ/credits/งบรวมเดือน → หักและจองงบใน transaction เดียว · `eco_ai_end` เก็บต้นทุนจริง ถ้าไม่สำเร็จคืน credits
- **เพดานต้นทุน:** `(max_in × ราคาเขียน cache + max_out × ราคาออก) / credits ≤ $0.004` (บังคับในเทสต์) → 1 credit ≤ 0.136 บาท
- **เลือกโมเดล:** ask/act/train/client_sum/brief/meet/pilot/fix → Haiku 5.5 · งานคิด/สร้าง → Sonnet 5.5 · เจ้าของ → Opus 5.5
- **Prompt caching:** กฎ → งานนี้ → `<context>` → ไฟล์ REF → คำขอ · คุ้มเมื่อใช้ซ้ำใน 5 นาที > 26%
- **ปิดบังข้อมูล:** อีเมล เบอร์โทร เลขยาว 13–16 หลัก ก่อนส่ง Claude ทุกครั้ง (`mask`)
- **แนะนำของใน Pool:** PMI⁺ คู่ที่ใช้ร่วม + Thompson sampling Beta + ความใหม่ (ครึ่งชีวิต 14 วัน) + ลูกศรในโครงสร้าง (`server/src/recommend.ts`)
- **ระดับการคิดของห้อง Office** (029): `HARD`/`deepFor` ในโค้ดร่วมเลือก "คิดลึก" จากคำสั่ง ความยาว และจำนวนไฟล์ → `run_pro` Opus 35 credits · ปกติ `run` Sonnet 15 · คนเห็นราคาและสลับได้ก่อนอนุมัติ · ราคาในโค้ดหน้าจอต้องตรงกับ SQL (`truth.test.ts`)
- **ส่งออกไฟล์** (`server/src/export/`): `source.ts` อ่านเนื้อหาและจับคู่รอบที่ server ห้ามรับเนื้อหาจากหน้าจอ · `text.ts` ตัดบรรทัดไทย · `pdf.ts` ใช้ `pdfkit` + `server/fonts` · `pptx.ts` เขียน OOXML เอง · กติกา Markdown อยู่ที่ `lib/md.ts` และ `Md.dc.html` ต้องตรงกัน (`export.test.ts`)
- **แก้ผลงานยาว:** `server/src/split.ts` แบ่งไฟล์ตามหัวข้อ `##` ให้ Claude แก้ทีละหัวข้อ แล้วรวมกลับก่อนเก็บและส่งหน้าจอ ส่วนที่ไม่ได้สั่งไม่ผ่าน Claude
- **ลำดับทีม:** `chainOf` / `orderTeams` เรียงตามลูกศร "ส่งงานต่อ" ในโครงสร้าง
- **ยาม:** อยู่ทีละหน้า ยืนบนขอบกล่อง ตรวจข้อมูลลับในกล่องที่ผ่าน · คลิกขวาล็อกกล่อง (เจ้าของ Workspace เท่านั้น) · Passcode = 4 หน้าจาก 10 หน้ายาม (≥3 หน้าต่างกัน) ตรวจที่ server ด้วย scrypt · ผิด 5 ครั้งพัก 15 นาที / 10 ครั้ง 1 ชม. / 15 ครั้ง 24 ชม.
- **บันได Janitor:** ขาลงใช้บันไดเฉพาะเมื่อพื้นถัดไปชิดขอบล่างกล่อง ≤16px · ก้าวออกแล้วหยุดดึงบันไดเก็บ

## กติกาของเจ้าของ (ห้ามฝ่า)
- หน้าตา V1 สะอาด: การ์ดขาว เส้น #ECECF0 มุม 20 · ม่วง #6E56CF · ปุ่มดำ #18181B · ตัวละคร ≤ 20% ของหน้า · อุปกรณ์ตัวละครละไม่เกิน 1 ชิ้น
- Janitor และยามเป็น pixel ห้ามวาร์ป · เฉพาะ Chief อยู่หน้า Overview · ทุก Process ต้องมีคนรับผิดชอบ
- ข้อมูลต้องลับ: ปิดบังก่อนส่ง AI · Workspace แยกกัน · **ห้ามขอ/พิมพ์/เก็บ API key หรือรหัสผ่านในแชตหรือในหน้า** · key อยู่ใน Vercel env เท่านั้น
- ห้าม push ไป `hooseofficial-png/Hooseofficialtech` (public และ deploy แอปหลักอัตโนมัติ)
- แพ็กเกจ: เริ่มต้น 0 บาท 100 credits ครั้งเดียว (จำกัดฟังก์ชัน) · Plus 599 บาท/เดือน 1,000 · Enterprise 1,490 บาท/เดือน 2,500 · Unlock Premium = เจ้าของ ใช้ API ตัวเอง

## ทำงานในเครื่อง
```bash
npm install
npm run build                       # สร้าง public/proto + next build
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres npm test   # ล้าง schema public ของ DB นี้!
TEST_DATABASE_URL=... npm run e2e   # หลัง build · ยิง API กับ server จริง (server/e2e) · ล้าง schema เช่นกัน
DATABASE_URL=... ANTHROPIC_API_KEY=... OWNER_EMAIL=... npm run dev
```
migration: รัน `server/sql/001` `003` `004` `005` `006` `007` `008` `009` `010` `011` `012` (หลัง `007`) `014` `015` (หลัง `012` และ `014`) `016` (หลัง `015`) `017` (หลัง `016`) `018` (หลัง `017`) `019` (หลัง `001`) `020` (หลัง `005`) `021` (หลัง `006`) `022` `023` (หลัง `020`) `024` (หลัง `004` `005` `014`) `025` (หลัง `003`) `026` (หลัง `001`) `027` `028` `029` `030` (หลัง `012`) `031` (หลัง `004`) `032` (หลัง `012`) `033` (หลัง `011`) `034` (หลัง `003`) · ต้องลงก่อน deploy โค้ด (013 = Agent API อยู่ใน PR อื่น · ทุกคำสั่งเป็น if not exists ซ้ำได้) · Neon ใช้ MCP `run_sql_transaction`

**ตัวรัน migration** (`server/scripts/migrate.ts`, จดใน `eco_migrations`): `npm run migrate -- --check` ดูที่เหลือ · `npm run migrate` ลงไฟล์ที่เหลือตามเลข (ข้าม `002`) · ฐานที่ลงด้วยมือมาก่อน เช่น production ต้องใช้ `-- --baseline=<เลขล่าสุดที่ลงแล้ว>` ครั้งแรกครั้งเดียว · ใช้ host ที่ไม่มี `-pooler` · Preview ลงฐาน staging เองตอน build (`vercel-build`) production ไม่ลงเอง · ไฟล์ที่ลงแล้วห้ามแก้ ให้เพิ่มเลขถัดไป · ถ้าลงผ่าน Neon MCP ต้องเพิ่มแถวใน `eco_migrations` ด้วย

## สถานะ (22 ธ.ค. 2026) และสิ่งที่ต้องทำต่อ
**ใช้ Claude จริงแล้ว:** Sandbox สร้าง (deliver/deliver_ref/agent/think) · แก้ใหม่ (fix/refine) · เทรน Agent (train) · สรุปลูกค้า (client_sum) · ลองคิดตาม Process และประชุมทีม (team) · ตัวชมพูตอบคำถาม (ask) · AI เปิดแล้ว (เพดาน $50/เดือน)
**Connect (ของจริง, `app/x/Connect.tsx`):** เชื่อมด้วยลิงก์ (server อ่าน https สาธารณะ กัน SSRF, `lib/fetchsafe.ts`) · Webhook ต่อแอป (`/api/hook/<token>`, เก็บ 200 รายการล่าสุด, จำกัด 60/นาที) · การ์ด Claude: สถานะ key + เปิด/ปิด AI (เจ้าของ) · ข้อมูลที่เข้าไปอยู่ใน `sources` ของ Workspace ลากเข้า Pool ได้ · OAuth และ API key ของลูกค้ายังไม่เปิด
**Connectors แบบกด + (23 ธ.ค., `lib/mcp.ts`, `app/api/connectors/*`):** MCP + Dynamic Client Registration (Notion, ClickUp, Linear, Canva, Supabase, Neon, Sentry, Stripe) · redirect เดียว `/api/connectors/callback` · ตอนนี้เก็บการอนุญาตและรายการเครื่องมือเท่านั้น Agents ยังไม่เรียกใช้ · หน้าจอเลิกเชื่อมด้วยลิงก์แล้ว
**Workspace ใหม่ / บัญชีใหม่:** ว่างเปล่า (`fresh: true`) · Agents เริ่มต้นซ่อนในแท็บ Inactive จนกว่าจะเปิดเพิ่ม (`hired`) · Janitor มีเสมอ
**ฉลองเล็กๆ:** `app/x/fx.ts` (confetti pixel + toast) เมื่อมีของใหม่ใน Library หรือ Claude เขียนเสร็จ · ปิดเองเมื่อผู้ใช้ตั้งลดการเคลื่อนไหว
**แพ็กเกจเจ้าของ:** ชื่อ Unlock Premium (เดิม Full Option)
**ยังเป็นกฎ ไม่ใช่ Claude:** Janitor แก้ปัญหา, จัดผังอัตโนมัติ, คะแนนพลัง
**ไม่มีข้อมูลตัวอย่างแล้ว:** `clean()` ใน Store เอาของตัวอย่างเก่าออกครั้งเดียวต่อ Workspace (`real: 1`) · Claude ไม่สำเร็จ = ขึ้นเหตุผลและปุ่มลองใหม่ ห้ามใส่ร่างจากกฎแทน
**ยังไม่มี:** ชำระเงิน (Plus/Enterprise), เชิญสมาชิกเข้า Workspace จริง (ตอนนี้ข้อมูลอยู่ต่อบัญชี), ไฟล์ Word/Excel/รูป, ไฟล์เกิน 4 MB, เชื่อม Claude Code ของลูกค้าผ่าน MCP, โดเมนจริง, Vercel Pro ก่อนเก็บเงิน

**แผน: ฟีเจอร์ตามที่ผู้ใช้เลือก** — เปิดทีละโมดูลต่อ Workspace (ตาราง `eco_features(workspace_id, key, on, at)`) · หน้าตาที่ยังไม่เปิดแสดงเป็นกล่องเส้นประ "เปิดใช้" แทนข้อมูลตัวอย่าง · ลำดับแนะนำ: 1 เทรน/สรุปลูกค้าด้วย Claude 2 เชิญสมาชิก + Workspace ร่วม 3 ชำระเงิน 4 เชื่อมแอปภายนอก

## Round 22 Dec 2026 (afternoon)
- Base Agents start Inactive in every Workspace (build SHARED: isOff unless `hired[key]`). Turning one on adds it to `hired`.
- `title()` in every prototype strips polite filler words such as "ให้ฉัน" and title-cases English. The Claude `agent` job is told to give a short role name, never the user's command.
- Sandbox: the save button now says "บันทึกลง Library". Command guides only appear after typing `/`. The three columns stretch to equal height.
- Structure: org boxes only need name + `text` (details), like a mind map. Agents get the `structure` (boxes and links) in the context of every `make` (app/x/real.ts). RULES tells Claude to follow it.
- Client folder: every part has an editable text note (a source with `memo: true`), plus a completeness line "ครบ x/6 ส่วน".
- Guard passcode: 4 faces (was 6).
- OAuth "Authorize" (lib/oauth.ts, lib/connect.ts, lib/seal.ts, app/api/oauth/*, sql 005):
  - Providers: github, google, notion, clickup, calendly, canva, supabase, vercel.
  - Each provider needs env `OAUTH_<P>_ID` / `OAUTH_<P>_SECRET` (Vercel also needs `OAUTH_VERCEL_SLUG`).
  - Tokens are AES-256-GCM encrypted with `TOKEN_KEY` (set in Vercel; never change it).
  - Refresh is automatic. The Connect page pulls data again when it is older than 1 hour.
  - The owner sees the callback URL to register on each provider's card.

## Round 22 Dec 2026 (evening)
- Connect: customers never see setup instructions. Providers that aren't set up show "เร็วๆ นี้". The owner-only `<Setup>` panel at the bottom lists each app's console, callback URL and env names. One Google OAuth client serves both Drive/Calendar and Login (it needs 2 redirect URIs).
- Structure: right-clicking a node deletes it. A capture-phase contextmenu listener runs before the guard menu. Undo with "ย้อนกลับ".
- Guard:
  - Menu options: lock now; lock for 30 min / 2 h / until end of day (`until`, auto-unlock checked every 10 s); "+ เลือกไว้" picks several boxes and locks them together.
  - Reset passcode: `__ecoGuardReset` → logout → login again → `/api/auth/fresh` (session less than 5 min old) → clears `lock` and `locks` → opens the set-passcode dialog.
- Effects: `celebrate()` now also does a 🎉 emoji burst. `eco-yay` event shows confetti plus a toast. `watch()` fires on: new workspace, AI done, Library save, team output, new process/team, passcode set.
- Live dashboard (app/x/Live.tsx, portal into Main):
  - SSE `/api/live?ws=` sends every 3 s and reconnects every 50 s.
  - Webhook data shows within 3 s.
  - OAuth sources are pulled every 2 min while the dashboard is open.
  - New items flash the card and push a note to the bell.
- Notifications: `hello()` sends Agentics welcome notes on first entry (per user per device) and a welcome-back note once per session.
- Onboarding: `/start` (create workspace via `/api/start`, or join with a Party Code). `[page]` redirects there when the account has no workspace.
- Party (sql 006, lib/party.ts):
  - Spaces with members live in `eco_shared_space` (data, ver).
  - Client space id is `p_<hash>` with `shared: true`.
  - PUT /api/state sends `vers`; a write whose base ver is stale is rejected and the server copy wins.
  - Clients poll `/api/shared` every 5 s.
  - Party codes come from each space's `join` field and are registered on save.
- Google login: `/api/auth/google` + callback (openid email profile; email must be verified). New accounts go to /start. Needs `OAUTH_GOOGLE_ID` / `OAUTH_GOOGLE_SECRET`.

## Round 22 Dec 2026 (QUARK production)
- **งาน AI ที่รับต่อได้:** ทุกคำขอมี `rq` (request id) เก็บกับตัวงาน (asset / data / folder) · คำตอบอยู่ใน `eco_ai_calls.result` 7 วัน · `settle()` ใน real.ts ใส่คำตอบให้งานที่ `ai: 'run'` หรือไปถามต่อที่ `GET /api/ai?id=` · เปลี่ยนหน้า รีเฟรช สลับ Workspace ได้ ไม่หัก credits ซ้ำ
- **ไฟล์:** ตรวจชนิดจากเนื้อไฟล์ (PDF, ข้อความ UTF-8 หรือ windows-874) · ≤ 4 MB (เพดาน body ของ Vercel 4.5 MB) · 100 MB / 300 ไฟล์ต่อบัญชี · AES-256-GCM ผูกกับ `account_id` · สมาชิก Party เปิดไฟล์ใน Workspace นั้นได้ · ลบออกจาก Workspace จนไม่มีใครอ้างถึงแล้ว server ลบตามใน 15 วินาที
- **เทรน:** `data[].learned / avoid` = สิ่งที่ Claude สกัด · `knows(key)` ส่งให้ทุกงานที่ Agent ตัวนั้นทำ
- **สรุปลูกค้า:** `folders[].sum` · ถ้าไม่มีไฟล์ใหม่หลังสรุป งานใน Pool ใช้สรุปแทนการอ่านทุกไฟล์
- **Passcode:** `eco_guard_pins` · รหัส SHA-256 เดิมใน `lock.hash` ถูกรับมาอัตโนมัติและเปลี่ยนเป็น scrypt เมื่อใส่ถูกครั้งแรก · การล็อกกล่องยังเป็นการบังหน้าจอ ไม่ได้กันข้อมูลที่ API
- **ปิดหน้า API Keys** (เดิมเป็นภาพ key สมมติ ไม่มีระบบจริง) ลิงก์เก่าพาไปหน้า Connect · เปิดใหม่ได้เมื่อมีตารางและ API จริง
- **ออกจากระบบเองของ GHOLA** มีผลเฉพาะ GHOLA ไม่ทำให้ QUARK หลุด

## Round 23 Dec 2026 (สมัครและเข้าสู่ระบบ)
- **QUARK กับ GHOLA เป็นคนละแอป แยกกัน 100%** (เจ้าของย้ำ 23 ธ.ค. 2026) · ห้ามเอาชื่อ GHOLA มาใส่ในหน้า อีเมล หรือข้อตกลงของ QUARK และกลับกัน · Google Login ใช้คนละ client: QUARK = `OAUTH_GOOGLE_*` (โปรเจกต์ Google Cloud `quark-518604` ของ zhoujirapat@gmail.com), GHOLA = `OAUTH_GHOLA_*` · ปุ่มเชื่อม Drive/Calendar ในหน้า Connect เปิดแยกด้วย `OAUTH_GOOGLE_CONNECT=1` หลัง Google ตรวจแอปแล้ว · ตอนนี้ตารางบัญชียังเป็นชุดเดียวกัน (`eco_users`)
- Terms of Service และนโยบาย: เป็นลิงก์เล็กกดเพื่ออ่าน ไม่โชว์เด่น
- **สมัครทุกทางผ่าน `join()` ใน `lib/auth.ts`** หรือ `googleUser()` · ห้ามเพิ่มผู้ใช้ด้วย SQL ตรงจากที่อื่น
- **Credits ฟรีให้หลังยืนยันอีเมลเท่านั้น** ครั้งเดียวต่อคน: `eco_free_grants` เก็บ hash ของอีเมลแบบมาตรฐาน (`eco_email_key` ตัด +tag และจุดของ Gmail) · ลบบัญชีแล้วสมัครใหม่ก็ไม่ได้ซ้ำ · บัญชีก่อน 011 บันทึกว่าได้แล้ว
- `user.trusted` = ยืนยันอีเมลแล้ว หรือบัญชีก่อน 011 หรือแพ็กเกจเสียเงิน · ยังไม่ trusted: credits 0, อัปโหลดไฟล์ไม่ได้ (403 `verify`), มีแถบ `VerifyBar` บนทุกหน้า
- สิทธิ์ `owner` ของ QUARK คิดใหม่ทุกคำขอ (`server/src/owner.ts`): อีเมลยืนยันแล้ว **และ** อยู่ในรายชื่อ `OWNER_EMAIL` (หลายอีเมลคั่นด้วย `,`) · ไม่เขียนลง `eco_accounts.plan` และไม่เชื่อค่า `owner` ที่ค้างในนั้น · งานหัก credits ของ QUARK ต้องใช้ `planOf()` กับ `eco_ai_begin_quark` (026)
- ลิงก์ในอีเมล: token อยู่หลัง `#` · DB เก็บแค่ sha256 · ยืนยัน 24 ชม. / ตั้งรหัส 30 นาที · ใช้ครั้งเดียว · ตั้งรหัสใหม่แล้วออกทุกเครื่อง
- เข้าด้วย Google ในบัญชีที่ไม่เคยยืนยันอีเมล: ยกเลิกรหัสและ session เก่า (กันคนแอบสมัครไว้ก่อน)
- จำกัดด้วย `eco_hit`: สมัคร 8/ชม. และ 15/วัน ต่อ IP · ล็อกอิน 40/15 นาที ต่อ IP · ลืมรหัส 10/ชม. ต่อ IP และ 3/ชม. ต่ออีเมล · key เป็น HMAC ไม่เก็บ IP จริง
- เจ้าของคุมที่ Connect › การสมัคร (`/api/admin/signup`): เปิด/ปิด, จำนวนต่อวัน, ชื่อและอีเมลติดต่อที่ใช้ใน `/terms` `/privacy`
- แก้ข้อความใน `/terms` หรือ `/privacy` ในเรื่องสำคัญ ให้เปลี่ยน `TERMS` ใน `account.ts` ด้วย

## Round 22 Dec 2026 (design-v2 · Software mod)
- Janitor และ Security guard (เจ้าแดง) เป็น **Software mod**: `SOFT = new Set(['janitor','guard'])` ในโค้ดร่วมทุกหน้า · ปิดจนกว่า `hired[key]` เป็น true · ไม่เข้าทีม (`people()` ตัดออก)
- หน้า Agents: แท็บ Inactive มีทั้งสองตัว · เปิดแล้วอยู่ในกลุ่ม "Software mod" แยกจาก Chief / ควบคุมงาน / พนักงาน · ยามใช้หน้าพิกเซลของตัวเอง (`v.gd` → canvas data-gpose)
- ยามปิดอยู่: ไม่เดิน ไม่เปิดเมนูคลิกขวา (ยกเว้นบนกุญแจกล่องที่ล็อก) · Passcode และกล่องที่ล็อกยังใช้ได้ · ปุ่มยามที่แถบบนยังเปิดรายงาน และมี "ตั้ง/เปลี่ยน Passcode" กับ "ลืม Passcode? รีเซ็ตรหัส" เสมอ
- build-proto FRESH: ทุกตัวใน BASE (รวม Software mod) ปิดจนกว่าจะเปิด

## Round 23 Dec 2026 (Office · คิวงาน AI)
- **ประวัติผลงาน Sandbox** (017): `/api/ai` เก็บผลสร้าง/แก้ทุกรอบลง `eco_outcome_rounds` (ผูก `asset_id`, ครั้งเดียวต่อ request) · เก็บไม่ได้ตอบ `kept:false` · Library › ประวัติ เปิด ใช้รอบเก่า (ไม่หัก credits) และดาวน์โหลด · `GET|DELETE /api/outcomes?ws&asset[&round]` · ลบได้เมื่อชิ้นนั้นออกจาก Library และถังแล้ว
- **ห้ามแต่งผลงานในหน้า Office**: โครง ไฟล์ และคำพูดในที่ประชุมมาจาก Claude เท่านั้น · ไม่สำเร็จ = เหตุผล + ปุ่มลองใหม่ · ไม่แสดงเปอร์เซ็นต์ที่ไม่มีที่มา บอกแค่เวลาที่ผ่านไป
- ข้อมูลใน Space: `office{maps,cur,seat,known,obj,meet}` · `work{[ห้อง]:{oid,phase,n,rq,by,at,outline,prompt,files,err}}` · `rfiles[]` · `late[]` (งานของ Objective ก่อนที่ยังรัน) · `backlog[]` แยกชิ้นเพื่อให้รวมงานสองเครื่องได้
- phase: `outline` → `review` → `run` → `done` · `fail` · รหัสคำขอ = Objective + ห้อง + ครั้งที่ (`n`) กดซ้ำหรือเปิดสองแท็บคืองานเดิม · `by` = บัญชีที่สั่งและจ่าย credits (งานอื่นใน real.ts ใช้ `rqBy`)
- **ชิ้นหนึ่งมีงาน Claude เปิดได้งานเดียว** (018 `eco_asset_take` · Sandbox, เทรน และสรุปลูกค้า · ชื่อที่จองมาจาก `slotOf`): คนที่สองได้ 409 `busy` ไม่หัก credits หน้าจอถอยค่าที่เพิ่งจดกลับ · เปิดค้างเกิน 3 นาทีจองทับได้
- **งาน Office เป็นของ Workspace** (015 `eco_office_jobs`, `eco_office_take`): ห้องหนึ่งใน Objective หนึ่งมีงานเปิดได้งานเดียว คนกดตามได้งานเดิม (202 `joined`) สมาชิกทุกคนถามผลได้ด้วย `ws` + รหัสงาน · รหัส คนสั่ง และเวลาใช้ค่าจาก server เพื่อไม่ให้ชนตอนซิงก์ · ยกเลิกได้เฉพาะคนสั่งหรือเจ้าของ Workspace
- `/api/office/brief|meet|run|status|cancel` → `server/src/office.ts` (ตรวจข้อมูล + `spaceOf`) → `batch.ts` · หน้าจอผ่าน `app/x/office.ts` (`send` / `take` / `cancel`)
- คิว: จด `eco_ai_batches` ก่อนส่งเสมอ · ส่งแล้วไม่รู้ผล = รอ แล้วถาม Claude หลัง 10 นาที ห้ามคืน credits โดยเดา · ยกเลิกคืน credits เมื่อ Claude ยืนยัน · `closeStale` ปิดงานค้างเมื่อเปิดหน้าปัญหาหรือถามผล
- ข้อความ error ของงาน AI อยู่ที่ `lib/aierr.ts` ที่เดียว
- **ผลงาน Office** (016): `status` เก็บเข้า `eco_outcomes` ครั้งเดียวต่อ `request_id` ผลจึงไม่หายหลัง 7 วัน · หน้าจอสร้าง asset `of-<รหัสงาน>` ใน Library · Markdown แสดงผ่าน `<dc-import name="Md" text>` เป็นตัวหนังสือล้วน ห้ามใช้ innerHTML และจำกัดความยาวบรรทัดกันหน้าค้าง
- **ค่าระบบจาก Gmail** (020, `server/src/receipts.ts`): `OAUTH_GMAIL_ID` + `OAUTH_GMAIL_SECRET` (Google Cloud คนละโปรเจกต์กับ Login) · เปิดเฉพาะแพ็กเกจ owner จนกว่า `OAUTH_GMAIL_PUBLIC=1` · ห้ามเก็บเนื้ออีเมลหรือใส่ `eco_source_items` (สมาชิกและ AI อ่านได้)

## Round 23 Dec 2026 (สมาชิกจริง · Import จาก GHOLA · staging)
- **สมาชิก** (021, `server/src/members.ts`, `app/x/members.ts`): คนในทีมต้องมีบัญชีและเข้าร่วมผ่าน `/join/<รหัส>` เท่านั้น · สิทธิ์มีสองแบบ `edit` / `view` ตั้งที่ลิงก์เชิญ · **เส้นทางที่เขียนข้อมูล Workspace ต้องใช้ `editOf()` หรือ `canEdit()`** ไม่ใช่แค่ `spaceOf()` · รหัสเชิญสร้างที่ server ไม่รับจากข้อมูลหน้าจอ · ออนไลน์ = เห็นใน 45 วินาที · ห้ามส่ง id บัญชีหรืออีเมลของสมาชิกออกหน้าจอ (`face()`)
- **Import Agent** (`server/src/agentkeys.ts`): รับเฉพาะ key `hoose_ag_…` เรียก GHOLA ผ่าน API ที่เผยแพร่เท่านั้น · หน้าจอเก็บแค่รหัสลิงก์ `mod.link`
- **Subscription** (เดิมชื่อ ค่าระบบ · 023): นับเฉพาะที่ตัดซ้ำรายเดือนหรือมีข้อความเตือน/ตัดไม่สำเร็จ · คนเอาออกหรือนับเพิ่มได้ · ไม่มีการจดเอง ห้ามเพิ่มกลับ · ห้ามเปิดลิงก์หรือโหลดรูปจากอีเมล และห้ามล็อกอินเข้าเว็บผู้ขาย
- ยอดรวม Subscription แสดงเป็นบาทสกุลเดียว: เรทจริงจาก Frankfurter (`server/src/fx.ts`, ส่งมากับ `GET /api/subs` เป็น `fx`) · ดึงไม่ได้แสดงแยกสกุล ห้ามใส่เรทตายตัว · รายการย่อยคงสกุลที่ตัดจริง
- Webhook บิล (`/api/hook/<token>` ของแหล่ง `billing`) เก็บเฉพาะชื่อ ยอด วันที่ สถานะ ลง `eco_receipts` · ผู้ช่วย Mouse เห็นยอดเมื่อมีแถวใน `eco_mouse_access` และ Workspace ไม่มีสมาชิกอื่น
- **Staging:** Preview ใช้ Neon project `hoose-ecosystem-staging` (`empty-mouse-07168095`) แยกจาก production · migration ใหม่ต้องลงที่นี่ก่อน production

## Round 24 Dec 2026 (Overview จัดเองได้)
- หน้าตาและตัวจัดกล่องอยู่ใน `design/prototype/Main.dc.html` (`SRCS` = ข้อมูล, `VIS` = รูปแบบ, `LAYS` = Layout, `HOME` = ค่าเริ่มต้น: เรื่องสั้นและสำคัญอยู่แถวบน กล่องใหญ่อยู่กลางถึงล่าง · Subscription เป็นป้ายในแถวหัวข้อ (`SubsBoard vis="chip"`) เพิ่มเป็นกล่องได้จาก Edit dashboard) · เพิ่มข้อมูลใหม่ = เพิ่มใน `SRCS` และ `INFO` · เทสต์ `server/test/dash.test.ts`
- เก็บใน Space `dash{v,tiles[{id,src,vis,x,y,w,h,auto,name?}]}` ใช้ร่วมกันทั้ง Workspace · อ่านผ่าน `readDash()` เสมอ · สิทธิ์ดูอย่างเดียวไม่มีปุ่มแก้
- กล่อง React ที่ใช้ข้อมูลสด (`AppsBoard`, `SubsBoard`, `LiveBoard`) ลงทะเบียนด้วย `provide()` แล้วแม่แบบเรียกด้วย `<dc-import>` · กล่องใช้ `/api/live` สตรีมเดียวกัน
- ยามล็อกกล่องบน Overview ด้วยรหัสกล่อง (`@id`) ไม่ใช่ตำแหน่ง · ล็อกเก่าแบบตำแหน่งจะบังทั้งแดชบอร์ดจนกว่าจะปลด

## Round 24 Dec 2026 (ตัวชมพูอ่านและแก้ตามสิทธิ์)
- **ตัวชมพู** (024, `server/src/pilot.ts`, `app/x/pilot.ts`, งาน AI `pilot` 4 credits): Claude อ่าน Workspace และแอปที่เชื่อมผ่าน MCP ได้เอง · การแก้ทุกอย่างเป็นการ์ดใน `eco_pilot_actions` ที่คนกดอนุมัติก่อนเสมอ ใช้ได้ครั้งเดียว · ห้ามเพิ่มทางให้แก้โดยไม่ผ่านการ์ด
- **สิทธิ์:** แอป = `eco_sources.access` (เริ่มที่ `view`) · Workspace = `eco_pilot_access` ต่อคน · สมาชิกแบบ `view` แก้ไม่ได้ทุกกรณี · Stripe เปิดได้แค่ View · ตั้งที่หน้าตั้งค่าบัญชีหรือ Connect · `/api/pilot`, `/api/pilot/[id]`, `PATCH /api/sources/[id]`
- `kindOf()` ปิดไว้ก่อน: ชื่อเครื่องมือที่ไม่รู้จัก ลบ การเงิน SQL และรหัสลับ = ห้าม · `readOnlyHint` จากแอปใช้ลดสิทธิ์ได้เท่านั้น · `forbidden()` ห้ามช่องข้อมูลที่ลบได้ ตรวจทั้งตอนเสนอและตอนอนุมัติ
- **การ์ดผูกกับ Workspace ที่เสนอ** (`ok` → หน้าจอแก้ด้วย `Store.put(ws)` → ซิงก์ → `saved`): กดซ้ำได้ไม่เกิดของซ้ำ เพราะใช้รหัสการ์ดเป็นรหัสของที่เพิ่ม · `was` กันทับงานที่คนอื่นเพิ่งแก้
- **คำตอบที่มาจากแอป** ห้ามเก็บข้อความลงแชตของ Workspace (สมาชิกเห็นแชตเดียวกัน) เก็บแค่ `rq` + `by` แล้วเจ้าของคำถามดึงจาก `GET /api/ai?id=` (อยู่ 7 วัน) · ยอด Subscription ใช้กฎเดียวกัน อ่านผ่าน `mouseSubs()` ตาม `eco_mouse_access`
- **Agent ตั้งต้น** (`CHIEFS` ในโค้ดร่วมทุกหน้า): CEO COO CFO CMO CTO CHRO เปิดให้ทุก Workspace ปิดเปิดเองได้ · ไม่เกิน 6 ตัว · BASE ตัวอื่นยังปิดจนกว่าจะเปิด
- **หน้า Agents** แสดงตัวที่นำเข้าจาก API และตัวที่เปิดอยู่เท่านั้น ไม่มีแท็บ Inactive · ไม่ได้ลบข้อมูลในฐาน · Janitor และยามเปิดปิดที่หน้าตั้งค่าบัญชี
- **โครงสร้าง** ลากได้ 3 แบบ: กล่องเปล่า ทีมเปล่า ข้อความ (`node.memo`, ไม่มีลูกศรและไม่นับเป็นกล่อง) · **Office** พื้นแบบเดียวทุกห้อง ไม่มีปุ่มซูม (ใช้ล้อเมาส์หรือนิ้ว)

## Round 24 Dec 2026 (เข้าสู่ระบบและเริ่มใช้งาน ธีมดำ)
- `/login` `/start` `/reset` `/verify` `/join` ใช้ `app/components/Quark.tsx` + `app/auth.css` (ทุกกฎอยู่ใต้ `.qk` ไม่กระทบหน้าในแอป) · ไม่ได้มาจาก `design/prototype`
- `/start`: โปรไฟล์ → ด้านงาน → บริษัท → เชื่อมแอป → Party Code · `GET|PATCH /api/onboarding` (`server/src/profile.ts`, ตาราง `eco_profiles`, 025) · กดเชื่อมส่ง `?from=start` ให้ `/api/connectors/*` พากลับมาที่เดิม · ตัวเลือกด้านงานและขนาดอยู่ที่ `lib/onboarding.ts`
- **ทัวร์ครั้งแรก** (`lib/tour.ts` ขั้นและข้อความ, `app/x/Tour.tsx`): ตัวชมพูพาชี้ Overview → โครงสร้าง → ออฟฟิศ → Library → Agents → ยาม · เปิดเองบน Overview เมื่อบัญชีอายุไม่เกิน 1 วันและยังไม่เคยดูในเบราว์เซอร์นี้ · เปิดซ้ำที่เมนูบัญชี › ทัวร์แนะนำ (`/overview?tour=1`) · ของตัวอย่างวาดทับหน้าจอเท่านั้น ห้ามเขียนลง Store และห้ามมีตัวเลข · เปลี่ยนชื่อปุ่มหรือ `aria-label` ที่ทัวร์ชี้ ต้องแก้ `lib/tour.ts` ด้วย (`server/test/tour.test.ts` กันไว้)

## Round 24 Dec 2026 (ลิงก์สั้นและโดเมน)
- ในต้นแบบยังเขียน `href="Main.dc.html"` ตามเดิม `runtime.tsx` แปลงเป็นลิงก์สั้นด้วย `cleanHref()` · ใน `app/` ห้ามเขียนลิงก์ `.dc.html` (`server/test/pages.test.ts` กันไว้) · เพิ่มหน้าใหม่ = เพิ่มใน `PATHS`
- ลิงก์ในอีเมลใช้ `APP_URL` · เปลี่ยนโดเมนต้องเพิ่ม redirect URI ใน Google Cloud ก่อน

## Round 24 Dec 2026 (O-02.1 · วิธีสั่งงานใน Office) · รายละเอียด `docs/office-working-logic.md`
- **Objective ไม่ใช่คำสั่ง:** ตั้ง แก้ ปิด ห้ามสร้างงาน เรียก AI หรือใช้ credits · อยู่จนกว่าคนเปลี่ยน · `office.obj{id,text,subs}`
- **งาน** อยู่ที่ `work[รหัสงาน]` (`oid` = รหัสตัวเอง มี `room`) ขั้น `outline → ask | run → done | fail | off` · ช่องที่ชื่อเป็นรหัสห้องคืองานแบบเดิมก่อนรอบนี้ (ยังรอคนอนุมัติ) ห้ามลบทางรองรับ
- `POST /api/office/task` (`task()` ใน `office.ts`) วางแผน 1 credit แล้วเริ่มเองเมื่อ `ctas` ว่าง · ปิดหน้าไปก่อน `go()` เริ่มต่อตอนมีคนถามผล ในนามคนสั่ง · รหัสคู่กัน `b<งาน>-<n>` / `r<งาน>-<n>` · รวมทั้งงานต้องไม่เกิน `budget` ที่คนยอมรับ (409 `cap`)
- ข้อความถามว่าทำอะไรต่อมาจากข้อมูลที่มี (`followUp()`) ห้ามเรียก AI หรือเริ่มงานเอง · เทสต์หน้าจอ `npm run e2e:browser`

## Round 25 Dec 2026 (ปิดโดเมนให้เฉพาะคนที่ได้รับเชิญ)
- `eco_auth_settings.private_mode` (033, เริ่มที่ปิด) · คนที่เข้าได้ = เจ้าของตาม `OWNER_EMAIL` หรืออีเมลใน `eco_access_invites` **และ** ยืนยันอีเมลแล้ว · กติกาอยู่ที่ `server/src/access.ts` ที่เดียว ตรวจทุกคำขอใน `currentUser()` เอาอีเมลออกแล้วหลุดทันที
- `startSession()` ไม่ให้ session คนที่ไม่ได้รับเชิญ · `createUser()` ไม่รับสมัคร · `session()` คือค่าดิบ ใช้ได้เฉพาะ `/private` กับการส่งลิงก์ยืนยัน ห้ามใช้ตรวจสิทธิ์ที่อื่น
- หน้า `/private` (`app/private`) ใช้แทนหน้าแรกตอนปิด · ส่งคนที่ยังไม่มีสิทธิ์ไปด้วย `door()` · `/login` เดิมอยู่ครบ
- เจ้าของจัดการที่ Connect › ใครเข้าเว็บได้ (`/api/admin/access`) · Webhook, Agent API ด้วย key, `/terms` และ `/privacy` ยังเปิดตามปกติ
- เทสต์ที่สมัครผ่าน API ต้องตั้ง `private_mode = false` หลังลง migration

## Round 26 Dec 2026 (กุญแจเจ้าของ)
- **คำสั่งเจ้าของทุกคำสั่งที่เขียนต้องผ่าน `ownerDoes()`** (`lib/owner.ts`) และใช้ข้อมูลจาก `b` ที่คืนมา ห้ามเรียก `body(req)` เอง · อ่านอย่างเดียวใช้ `ownerOnly()` · หน้าจอเรียกผ่าน `ownerCall()` (`app/x/ownerkey.ts`)
- `OWNER_ROOT_KEY` (Vercel, กุญแจสาธารณะ `qok1_…` ไม่ใช่ความลับ): ไม่ตั้ง = กติกาเดิม · ตั้งแล้ว = ต้องยืนยันด้วย passkey · ตั้งผิด = 503 ปิดคำสั่งเจ้าของ ห้ามเปลี่ยนให้กลายเป็นไม่ล็อก
- `server/src/ownerkey.ts` (034): ไม่มีลายเซ็น = 428 `owner_key` พร้อมใบคำสั่ง · ใบผูกกับคำสั่ง ข้อมูล เว็บ ใช้ครั้งเดียวใน 2 นาที · ยังไม่มี passkey ของเว็บนั้น = 403 `owner_nokey` · passkey ผูกกับชื่อเว็บ เปลี่ยนโดเมนต้องเพิ่มใหม่
- เพิ่มและถอน passkey ต้องมีลายเซ็นกุญแจแม่จากโปรแกรม `quark-owner-key` (repo ส่วนตัวแยก) · รูปแบบใบใน `statement()` ต้องตรงกับ `core.mjs` ของโปรแกรมนั้น
- **ห้ามขอ รับ หรือเก็บรหัสลับ รหัสกู้คืน และไฟล์กุญแจแม่** ในแชต repo ฐานข้อมูล หรือหน้าเว็บ
