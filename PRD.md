# PRD — wt-worktrace

**Work Tracking** — ระบบบันทึก/ติดตามงานของตัวเอง (Chinnawat) ที่คร่อมหลายโปรเจกต์ (CDS, TSS, …)
พร้อม import/export Excel ตาม format ที่ใช้อยู่จริง

- **ประเภท:** Personal project (ใช้คนเดียวก่อน ยังไม่ทำ multi-user / auth)
- **สถานะเอกสาร:** v0.1 — 2026-12-03
- **Repo:** `ChinnawatS/wt-worktrace`

---

## 1. Purpose & Goals

ตอนนี้ track งานด้วย Excel (`Workload Chinnawat.xlsx`) ซึ่งแก้ยาก สรุปยาก และต้องจัดรูปแบบเอง
เป้าหมายคือทำเว็บที่:

1. **เพิ่ม/แก้/ลบงาน** ผ่านฟอร์ม ตามหัวข้อเดิมของเรา (ไม่ต้องจัด Excel เอง)
2. **Import Excel** ที่เป็น format เดิมเข้าระบบได้
3. **Create template** — ปุ่มดาวน์โหลดไฟล์ Excel เปล่าที่มี format ตรงกับของเรา (ไว้กรอกแล้ว import)
4. **Export** ข้อมูลออกเป็น Excel format เดิมได้
5. ดู **Dashboard** สรุป (จำนวนงาน, สถานะ, mandays, แยกตามโปรเจกต์)

### Auth
- **login ด้วย Google OAuth 2.0 เท่านั้น** (ไม่มี username/password ของระบบเอง)
- ใช้คนเดียว → จำกัดอีเมลที่เข้าได้ผ่าน `ALLOWED_EMAILS` (เช่น เฉพาะอีเมลเรา)

### Non-goals (เฟสแรก)
- ไม่ทำ user management / role (login ได้เฉพาะอีเมลที่อนุญาต)
- ไม่ทำ notification / email
- ไม่ทำ mobile app
- ยังไม่ deploy production (dev บน localhost ก่อน)

---

## 2. Tech Stack

| ส่วน | เทคโนโลยี |
|---|---|
| Frontend | **React** (Vite) + fetch API · ตาราง + ฟอร์ม + dashboard |
| Backend | **Node.js + Express** (REST API) |
| Database | **SQL Server** (localhost **1433**) รันผ่าน **Docker** |
| DB access | **`mssql` driver ตรงๆ** (ไม่ใช้ Prisma) — DDL/seed เป็น SQL + สคริปต์ node |
| Auth | **Google OAuth 2.0** (Google Identity Services) → verify ฝั่ง BE → ออก **JWT** · จำกัดด้วย `ALLOWED_EMAILS` |
| i18n | **react-i18next** (ไทย/อังกฤษ) |
| Excel | `xlsx` / SheetJS (import + export + template) ฝั่ง FE หรือ BE |
| Dev infra | **docker-compose** (db + backend + frontend) |
| Deploy | *พักไว้* — คาดว่า **Railway** หรือ Docker self-host |

---

## 3. โครงโฟลเดอร์ (monorepo, git root เดียว)

```
wt-worktrace/
├── docker-compose.yml
├── backend/
│   ├── server.js                 # entry (listen)
│   ├── src/
│   │   ├── app.js                # express app (mount /api)
│   │   ├── config/db.js          # mssql pool
│   │   ├── middleware/           # auth.js, errorHandler.js
│   │   ├── routes/               # *.routes.js (thin) + index.js
│   │   └── services/             # *.service.js (business + DB logic)
│   └── db/                       # schema.sql, init.mjs, seed.mjs, seed-data.json
└── frontend/
    └── src/
        ├── api/                  # client.js + <feature>.api.js
        ├── components/common/
        ├── features/<f>/{pages,components}   # 1 feature = 1 หน้า sidebar
        ├── layouts/{components,config/menuConfig.js}
        ├── store/                # authStore
        ├── i18n/{index.js,locales}
        └── utils/
```
> **BE แยก routes (thin) + services (logic)** — ดีกว่า cds ที่รวมใน route เดียว
> **FE แยกตาม features** (pages + components) + sidebar จาก `layouts/config/menuConfig.js`

---

## 4. Data Model

### ตาราง `tasks`
| field | type | หมายเหตุ |
|---|---|---|
| id | int PK identity | |
| project | nvarchar | `CDS` / `TSS` / … |
| phase | nvarchar | เช่น `1. CDS ( Website )`, `8. TSS` |
| task_id | nvarchar | `1.48`, `8.17` (เลขงานแบบที่เราใช้) |
| start_date | date null | |
| end_date | date null | |
| category | nvarchar | ดู §6 |
| title | nvarchar | หัวข้อสั้น |
| description | nvarchar(max) | รายละเอียด (รองรับหลายบรรทัด/bullet) |
| assigned_to | nvarchar | default `Chinnawat DIT` |
| status | nvarchar | ดู §6 |
| percent_complete | decimal(5,2) | 0–100 (auto จาก status, แก้ได้) |
| mandays | decimal(6,2) null | |
| note | nvarchar(max) null | |
| sort_order | int | ลำดับแสดงในแต่ละ phase |
| created_at / updated_at | datetime2 | |

> เฟสแรกใช้ตารางเดียวพอ · `project` / `phase` / `category` / `status` เก็บเป็น string (ยังไม่แยกตาราง lookup)

---

## 5. Core Features (MVP)

### 5.1 Task management
- ตารางแสดงงาน **group ตาม project → phase**, แถวมีสีตาม status (ดู §6)
- ฟอร์ม Add/Edit: project, phase, task_id, start, end, category, title, description, assigned, status, mandays, note
- `percent_complete` auto จาก status (Complete=100, In Process=50, อื่นๆ=0) แต่แก้เองได้
- ลบงาน (confirm ก่อน)
- filter: project / status / category / ช่วงวันที่ · ค้นหา keyword (title/description)

### 5.2 Import Excel
- อัปโหลด `.xlsx` format เดิม → parse → preview → ยืนยัน → insert ลง DB
- map คอลัมน์ตาม §7 · ข้ามแถว phase header / Total · validate status/category

### 5.3 Create template
- ปุ่มดาวน์โหลด `.xlsx` เปล่าที่มี **header + ลำดับคอลัมน์ตรงกับ §7** (Date Range merge, ตัวอย่าง 1 แถว) ไว้กรอกแล้ว import กลับ

### 5.4 Export
- ปุ่ม export → `.xlsx` format เดิม (ตาม §7) · เลือกได้ทั้งหมด / เฉพาะ project
- (optional) ใส่สีแถวตาม status ตอน export

### 5.5 Dashboard
- KPI: total, complete, in process, not started, pending, canceled, % complete, total mandays
- สรุปตาม status + ตาม project (CDS / TSS)

---

## 6. Enum / ค่าอ้างอิง (ให้ตรงกับ Excel)

**Status** (คำชุดเดียว) + สีแถว:
| Status | สี (hex อ่อน) |
|---|---|
| Complete | เขียว `C6EFCE` |
| In Process | ฟ้า `BDD7EE` |
| Pending | เหลือง `FFEB9C` |
| Not Started | ขาว / ไม่มีสี |
| Canceled | แดง `FFC7CE` |

**Category:** Feature · Enhancement · Bug · Refactor · Migration · Support · Docs · Training · Meeting · Deploy

---

## 7. Excel Format Spec (import/export/template ต้องตรงกันนี้)

ชีตต่อ project (`cds`, `tss`) — แถว 1 = title, แถว 2 = "ข้อมูล ณ วันที่ …", **แถว 3 = header**, ข้อมูลเริ่มแถว 4

ลำดับคอลัมน์:
| คอลัมน์ | หัว |
|---|---|
| A | Phase |
| B | Task ID |
| C–D | **Date Range** (merge หัว · C=Start, D=End) |
| E | Category |
| F | Title |
| G | Task Description |
| H | Assigned To |
| I | Status |
| J | %Complete |
| K | Mandays |
| L | Note |

- วันที่รูปแบบ `yyyy-mm-dd`
- แถว phase = มีค่าเฉพาะคอลัมน์ A (เป็นหัวกลุ่ม), แถว `Total` = ข้ามตอน import
- หัวตารางพื้นน้ำเงิน `1F4E79` ตัวอักษรขาว

---

## 8. API (ร่าง)

```
POST   /api/auth/google      # รับ Google credential -> verify -> ออก JWT (public)
GET    /api/health           # health check (public)
# ต่อไปนี้ต้องแนบ Authorization: Bearer <JWT>
GET    /api/tasks            # list (query: project, status, category, q)
POST   /api/tasks            # create
PUT    /api/tasks/:id        # update
DELETE /api/tasks/:id        # delete
POST   /api/import           # upload xlsx -> parse -> insert
GET    /api/export           # download xlsx (query: project)
GET    /api/template         # download blank template xlsx
GET    /api/dashboard        # KPI summary
```

---

## 9. Docker (dev)

`docker-compose.yml` — เริ่มจาก DB ก่อน:
```yaml
services:
  db:
    image: mcr.microsoft.com/mssql/server:2022-latest
    environment:
      ACCEPT_EULA: "Y"
      MSSQL_SA_PASSWORD: "Your_Strong_Pass123"   # เก็บใน .env
    ports: ["1433:1433"]
    volumes: ["mssql-data:/var/opt/mssql"]
volumes: { mssql-data: {} }
```
- Backend เชื่อม `localhost:1433` (หรือ service name `db` ตอนรันใน compose)
- เฟสถัดไปค่อยเพิ่ม service `backend` + `frontend` เข้า compose

---

## 10. Milestones

| เฟส | งาน |
|---|---|
| **M1 — Setup** | docker-compose (SQL Server), backend skeleton + Prisma schema, migrate ตาราง `tasks`, seed จาก `seed.js` (147 งาน) |
| **M2 — CRUD + Table** | API tasks + React ตาราง group/สี + ฟอร์ม add/edit/delete + filter/search |
| **M3 — Excel** | import + create template + export (ตาม §7) |
| **M4 — Dashboard** | KPI + สรุปตาม status/project |
| **M5 — (later)** | dockerize ครบ, deploy (Railway/Docker), polish |

---

## 11. Open Questions
- Export ต้องใส่สีแถวไหม (ต้องใช้ lib ที่ทำ cell style ได้ เช่น `xlsx-js-style`)
- Import/Template/Export (M3) จะทำฝั่ง FE (SheetJS ในเบราว์เซอร์) หรือ BE?

## 12. สถานะปัจจุบัน (2026-12-03)
- ✅ Scaffold ครบ: backend (Express + mssql + routes + schema/init/seed), frontend (Vite React + i18n + ตาราง/ฟอร์ม), docker-compose, Google OAuth (BE verify + JWT, FE sign-in + gate)
- ✅ `npm install` + frontend build ผ่าน · seed-data.json = 147 งานจาก Excel
- ⏳ ต้องตั้ง `.env` (DB password + Google Client ID) ก่อนรันจริง
- ⏳ M3 (Import/Template/Export Excel) ยังไม่ทำ — ปุ่มขึ้น placeholder ไว้
