# wt-worktrace

**Work tracking** — จัดการงานร่วมกันในหลายโปรเจกต์ (CDS, TSS, …)
พร้อม import / export Excel ตาม format ที่ใช้อยู่จริง

Stack: **React (Vite) + Node/Express + SQL Server (Docker)** · i18n (ไทย/อังกฤษ) · ไม่มี Prisma (ใช้ `mssql` driver)

ดูรายละเอียดทั้งหมดที่ [PRD.md](PRD.md)
ดู schema และ snapshot ข้อมูลฐานข้อมูลที่ [DATABASE.md](DATABASE.md)

---

## เริ่มใช้งาน (dev)

### 1) DB (SQL Server ใน Docker)
```bash
cp .env.example .env            # ตั้ง MSSQL_SA_PASSWORD
docker compose up -d db
```

### 2) Backend
```bash
cd backend
cp .env.example .env            # ตั้งค่า DB ให้ตรงกับ root .env
npm install
npm run db:init                 # สร้าง database + baseline schema
```

ฐานข้อมูลโปรเจกต์ปัจจุบัน apply Business ID migration แล้วเมื่อ `2026-12-03`. สำหรับฐานข้อมูลใหม่หรือฐานข้อมูลอื่น ให้ backup และทดสอบ restore ก่อนเริ่ม API แล้วรัน migration; สคริปต์จะข้ามถ้า marker ถูก apply แล้ว:

```powershell
$env:BUSINESS_ID_BACKUP_VERIFIED = 'true'
npm run db:migrate:business-ids
Remove-Item Env:BUSINESS_ID_BACKUP_VERIFIED
```

ฐานข้อมูลพัฒนาใหม่ที่ไม่มีข้อมูลงานสามารถใส่ข้อมูลตัวอย่างด้วย `npm run db:seed` หลัง migration; คำสั่งนี้ลบและสร้าง `project_tasks` กับ `task_assignees` ใหม่ ห้ามรันกับฐานข้อมูลที่มีข้อมูลงานอยู่แล้ว. จากนั้นเริ่ม API:

```bash
npm run dev                     # API ที่ http://localhost:4001
```

ตั้งค่า Google OAuth Client ให้มี JavaScript origin `http://localhost:5174` และ redirect URI `http://localhost:4001/api/auth/google/callback`.

เมื่อ Google OAuth สำเร็จ โปรไฟล์บัญชีจะถูกเพิ่ม/อัปเดตใน `dbo.users` โดย `id` เป็น IDENTITY ภายใน และ `google_sub` เป็นรหัส Google แบบ unique; token เก็บแยกใน `dbo.google_tokens` ไม่มี `last_login_at`; `activity_logs` เก็บ HTTP requests ทั้งหมด, `project_logs` เก็บเหตุการณ์เปลี่ยนแปลงข้อมูล project/task, และ `error_logs` เก็บ requests ที่ตอบ status 4xx/5xx. ข้อมูล request จะปกปิดค่าลับก่อนบันทึก

โครงสร้างปัจจุบันใช้ `projects.project_id` (`P` + 9 หลัก), `project_tasks.task_id` (`T` + 9 หลัก), และ Business ID เป็น FK ระหว่าง projects, project_tasks, project_members, task_assignees; `id INT IDENTITY` ยังคงเป็น internal PK. `task_assignees.task_id` อ้าง `project_tasks.task_id`; `teams_member.team_id` อ้าง `teams.team_id` และ `team_member_id` อ้าง `users.id`. ฟอร์มแสดง `project_name` เช่น CDS/TSS ไม่แสดง internal IDs.

อ่านกติกาการตั้งชื่อตาราง/คอลัมน์ได้ที่ [CONTRIBUTING.md](CONTRIBUTING.md)

### Project members / task assignees

ผู้ใช้ต้องเป็นสมาชิก project ก่อนจึงจะเห็นหรือสร้างงานได้; `admin`/`member` แก้ไขได้ ส่วน `viewer` อ่านได้อย่างเดียว. หลัง user ล็อกอินครั้งแรก ให้ bootstrap admin ของ project ด้วย SQL:

```sql
SELECT id, email FROM dbo.users;
SELECT id, project_id, project_name FROM dbo.projects;

DECLARE @user_id INT = (SELECT id FROM dbo.users WHERE email = N'user@example.com');
DECLARE @project_id VARCHAR(10) = (SELECT project_id FROM dbo.projects WHERE project_name = N'CDS');
INSERT INTO dbo.project_members (project_id, user_id, role)
VALUES (@project_id, @user_id, N'admin');
```

จากนั้น admin ตรวจ `users.id`/email ที่ต้องการเพิ่ม และเพิ่มสมาชิกผ่าน `POST /api/projects/P000000001/members` โดยส่ง `user_id` และ `role` (`admin`, `member`, `viewer`). หน้าสร้าง/แก้ไข task เลือก assignees ได้หลายคนจาก active project members ที่เป็น `admin`/`member`. Team leader เห็น project/task เมื่อผู้ใช้ใน team scope มีสิทธิ์ project หรือได้รับมอบหมาย task; การอยู่ทีมอย่างเดียวไม่เปิดทุก project.

### Teams / leaders

ตาราง `teams` เก็บ `id` (IDENTITY), `team_id` business ID (`TM00000001` ต่อเนื่อง), `leader_id` ที่อ้างถึง `users.id`, ชื่อ/คำอธิบาย/สถานะ และ timestamps. `teams_member.team_id VARCHAR(10)` อ้างถึง `teams.team_id`; `team_member_id INT` อ้างถึง `users.id`. ผู้ใช้มีสมาชิกภาพทีมแบบ active ได้หนึ่งทีม. ตารางทีมกำหนดขอบเขตผู้ใช้ที่หัวหน้ามองเห็นแบบ recursive เท่านั้น ไม่ได้ให้สิทธิ์เข้า project โดยอัตโนมัติ: หัวหน้าทีมเห็นงานเมื่อผู้ใช้ใน team scope เป็นสมาชิก project หรือเป็น assignee ที่ยังเป็นสมาชิก project อยู่. ข้อมูลปัจจุบันและความสัมพันธ์ทั้งหมดดูได้ที่ [DATABASE.md](DATABASE.md).

สร้างทีมลูกโดยเพิ่มหัวหน้าทีมนั้นเป็นสมาชิกของทีมแม่ (ไม่ใช้ `parent_team_id`):

หลังผู้ใช้ล็อกอิน Google แล้ว สามารถสร้างทีมและเพิ่มสมาชิกใน SQL Server ได้ดังนี้:

```sql
SELECT id, email FROM dbo.users;

DECLARE @leader_id INT = 1; -- users.id ของหัวหน้า
DECLARE @team TABLE (id INT, team_id VARCHAR(10));
INSERT INTO dbo.teams (leader_id, name, description)
OUTPUT INSERTED.id, INSERTED.team_id INTO @team
VALUES (@leader_id, N'ทีมตัวอย่าง', N'คำอธิบายทีม');
DECLARE @team_id VARCHAR(10);
SELECT @team_id = team_id FROM @team;

DECLARE @member_id INT = 2; -- users.id ของสมาชิก
INSERT INTO dbo.teams_member (team_id, team_member_id)
VALUES (@team_id, @member_id);

-- สร้างทีมลูก; หัวหน้าทีมแม่จะเห็นข้อมูลในทีมลูกทุกชั้น
DECLARE @child_leader_id INT = 3;
INSERT INTO dbo.teams (leader_id, name, description)
VALUES (@child_leader_id, N'ทีมลูก', N'คำอธิบายทีมลูก');
INSERT INTO dbo.teams_member (team_id, team_member_id)
SELECT team_id, @child_leader_id FROM @team;
```

`teams.team_id` (`TM...`) ใช้เป็น Business ID สำหรับ foreign key ของ `teams_member`. ตาราง `dbo.tasks`/`dbo.task_details` ไม่อยู่ในฐานข้อมูลปัจจุบันแล้ว; ดู snapshot และสถานะ migration ได้ใน [DATABASE.md](DATABASE.md).

### 3) Frontend
```bash
cd frontend
npm install
npm run dev                     # เว็บที่ http://localhost:5174 (proxy /api -> 4001)
```

## โครงสร้าง
```
wt-worktrace/
├── backend/     Node + Express + mssql (REST API)
├── frontend/    React (Vite) + i18n
├── docker-compose.yml   SQL Server 2022
└── PRD.md
```
