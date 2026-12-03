# WT WorkTrace — SQL Server schema และข้อมูลปัจจุบัน

เอกสารนี้ตรวจจากฐานข้อมูล SQL Server จริงของโปรเจกต์ เมื่อ `2026-12-03` ไม่ใช่ schema proposal

## สถานะ Business ID migration

รัน `business-id-convention-v1` กับฐานข้อมูลจริงแล้วเมื่อ `2026-12-03`. สำรองฐานข้อมูลและทดสอบ restore ก่อน migration; migration เปลี่ยน project/task foreign keys เป็น Business ID และ `teams_member.team_id` อ้าง `teams.team_id`. Backup ที่ตรวจแล้วเก็บไว้นอก repository.

ผลตรวจหลัง migration: project IDs เป็น `P000000001`/`P000000002`, ข้อมูลงาน 147 รายการยังอยู่ครบ, Task IDs ยังคง `T000000001`–`T000000147`; migration marker ทั้ง `project-model-v1` และ `business-id-convention-v1` มีอยู่.

## สรุปที่ต้องแยกให้ออก

- ตารางหลักของระบบปัจจุบันคือ `dbo.projects`, `dbo.project_tasks`, `dbo.project_members` และ `dbo.task_assignees`.
- `dbo.projects` มี project master 2 แถว: `P000000001` = `CDS` และ `P000000002` = `TSS`.
- `dbo.project_tasks` มีงานจริง 147 รายการ: CDS 121 รายการ (`T000000001`–`T000000121`) และ TSS 26 รายการ (`T000000122`–`T000000147`).
- รหัสงานปัจจุบันเป็น `T` + เลข 9 หลัก รวม 10 ตัวอักษร เช่น `T000000001`.
- `task_code` คือรหัสเดิมจาก Excel เช่น `1.1`; ไม่ใช่ Task ID ของระบบ.
- ตาราง legacy `dbo.tasks` และ `dbo.task_details` ถูกลบหลังตรวจย้ายข้อมูลครบแล้ว; ไม่มีตาราง legacy ใน schema ปัจจุบัน.
- ค่า `assigned_to` เดิมถูกทิ้งตามที่ยืนยัน และไม่ได้แปลงเป็นสมาชิกหรือผู้รับผิดชอบในระบบใหม่.

## Snapshot ข้อมูลจริง

| ตาราง | จำนวนแถว | ความหมาย/สถานะ |
|---|---:|---|
| `projects` | 2 | CDS, TSS |
| `project_tasks` | 147 | ตารางงานจริงที่ API ใช้; CDS 121, TSS 26 |
| `project_members` | 0 | ยังไม่มีผู้ใช้ถูกเพิ่มเข้า project |
| `task_assignees` | 0 | ไม่มีการเดาผู้รับผิดชอบจากข้อความเดิม |
| `users` | 0 | ยังไม่มีผู้ใช้ Google OAuth ที่ล็อกอินและถูกบันทึก |
| `google_tokens` | 0 | ยังไม่มี token |
| `teams` / `teams_member` | 0 / 0 | ยังไม่มีทีมและสมาชิกทีม |
| `activity_logs` | 0 | ไม่มี HTTP request log ใน snapshot นี้ |
| `project_logs` | 0 | ไม่มี project/task change log ใน snapshot นี้ |
| `error_logs` | 0 | ไม่มี error log ใน snapshot นี้ |
| `schema_migrations` | 2 | มี markers `project-model-v1` และ `business-id-convention-v1` |

ขณะ snapshot นี้ `users` และ `project_members` ยังว่าง จึงยังไม่มีผู้ใช้ที่มีสิทธิ์เข้า project. หลังผู้ใช้ล็อกอินครั้งแรก ให้ bootstrap project admin ตาม SQL ใน [README.md](README.md).

ก่อนลบ legacy ได้ตรวจจับคู่ข้อมูลทั้ง 147 งานครบ: ID ที่แปลงคลาดเคลื่อน 0 รายการ และ `title`/`task_code` ไม่ตรงกัน 0 รายการ. ข้อความ `assigned_to` เดิมถูกลบทิ้งตามที่ยืนยัน ไม่ได้ใช้สร้าง `task_assignees`. ค่า `created_by` และ `updated_by` ของงานที่ย้ายมาทั้งหมดเป็น `NULL` ตามที่กำหนดไว้.

`schema_migrations` มี markers `project-model-v1` และ `business-id-convention-v1`. ID ถัดไปจาก sequence คือ Project `P000000003` และ Task `T000000148`.

## ความสัมพันธ์

```text
users ──< project_members >── projects (project_id) ──< project_tasks (project_id)
  │                                                               │ task_id
  ├──< task_assignees (user_id) <── task_assignees (task_id) ─────┘
  └──< teams_member (team_member_id) >── teams (team_id)
                                           teams.leader_id ──> users.id
```

- การเป็นสมาชิก project (`project_members`) ให้สิทธิ์เข้าถึง project; การเป็น assignee (`task_assignees`) ระบุผู้รับผิดชอบงาน. เป็นคนละความสัมพันธ์.
- `admin` และ `member` แก้ไขงานได้; `viewer` อ่านได้อย่างเดียว.
- ผู้รับผิดชอบงานต้องเป็น active project member ที่มี role `admin` หรือ `member`.
- `teams`/`teams_member` กำหนดขอบเขตผู้ใช้แบบ recursive ให้ team leader เท่านั้น; `teams_member.team_id` อ้าง `teams.team_id` และ `team_member_id` อ้าง `users.id`; การเป็นสมาชิกทีมไม่ได้ให้สิทธิ์เข้า project โดยอัตโนมัติ.
- `project_tasks` ไม่มี `team_id` หรือ owner `user_id`; ผู้สร้าง/ผู้แก้ไขเก็บใน `created_by`/`updated_by` เพื่อ audit.

## โครงสร้างตารางทั้งหมด

`NULL` หมายถึงอนุญาตให้ไม่มีค่า; `IDENTITY` คือ primary key ภายในที่ SQL Server เพิ่มให้เอง. Default วันเวลาที่ระบุด้านล่างใช้ `SYSUTCDATETIME()`.

### `dbo.projects` — project master (2 แถว)

| คอลัมน์ | SQL type | Null | Key / default |
|---|---|---|---|
| `id` | `int` | ไม่ | `IDENTITY`, PK |
| `project_id` | `varchar(10)` | ไม่ | UNIQUE; DEFAULT `P` + 9 หลัก |
| `project_name` | `nvarchar(255)` | ไม่ | |
| `description` | `nvarchar(max)` | ได้ | |
| `status` | `nvarchar(50)` | ไม่ | DEFAULT `N'Active'` |
| `created_by` | `int` | ได้ | FK → `users.id` |
| `updated_by` | `int` | ได้ | FK → `users.id` |
| `is_active` | `bit` | ไม่ | DEFAULT `1` |
| `created_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |
| `updated_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |

ค่าปัจจุบัน: `P000000001` = `CDS` และ `P000000002` = `TSS`.

### `dbo.project_tasks` — งานจริง (147 แถว)

| คอลัมน์ | SQL type | Null | Key / default |
|---|---|---|---|
| `id` | `int` | ไม่ | `IDENTITY`, PK; ใช้เป็น FK ภายใน |
| `task_id` | `varchar(10)` | ไม่ | UNIQUE; DEFAULT สร้าง `T` + 9 หลัก |
| `project_id` | `varchar(10)` | ไม่ | FK → `projects.project_id` |
| `task_code` | `nvarchar(50)` | ได้ | รหัสเดิมจาก Excel |
| `phase` | `nvarchar(200)` | ได้ | |
| `start_date` | `date` | ได้ | |
| `end_date` | `date` | ได้ | |
| `category` | `nvarchar(50)` | ได้ | |
| `title` | `nvarchar(500)` | ไม่ | |
| `description` | `nvarchar(max)` | ได้ | |
| `status` | `nvarchar(50)` | ได้ | |
| `percent_complete` | `decimal(5,2)` | ไม่ | DEFAULT `0` |
| `mandays` | `decimal(6,2)` | ได้ | |
| `note` | `nvarchar(max)` | ได้ | |
| `sort_order` | `int` | ไม่ | DEFAULT `0` |
| `created_by` | `int` | ได้ | FK → `users.id` |
| `updated_by` | `int` | ได้ | FK → `users.id` |
| `is_active` | `bit` | ไม่ | DEFAULT `1` |
| `created_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |
| `updated_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |

ตัวอย่างจากฐานข้อมูลจริง:

| `task_id` | Project | `task_code` | Title | Status |
|---|---|---|---|---|
| `T000000001` | CDS | `1.1` | Export report (user side) | Canceled |
| `T000000002` | CDS | `1.2` | Multi-checkbox สร้างแผนเยี่ยม | Complete |
| `T000000003` | CDS | `1.3` | หน้า Contact (หลาย contact/ร้าน) | Pending |
| `T000000147` | TSS | `8.26` | Calculator config page | Complete |

### `dbo.project_members` — สมาชิกและ role ของ project (0 แถว)

| คอลัมน์ | SQL type | Null | Key / default |
|---|---|---|---|
| `id` | `int` | ไม่ | `IDENTITY`, PK |
| `project_id` | `varchar(10)` | ไม่ | FK → `projects.project_id` |
| `user_id` | `int` | ไม่ | FK → `users.id` |
| `role` | `nvarchar(50)` | ไม่ | DEFAULT `N'member'`; CHECK: `admin`, `member`, `viewer` |
| `is_active` | `bit` | ไม่ | DEFAULT `1` |
| `joined_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |
| `created_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |
| `updated_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |

มี filtered UNIQUE index ที่ `(project_id, user_id)` เฉพาะแถว active.

### `dbo.task_assignees` — ผู้รับผิดชอบงานหลายคน (0 แถว)

| คอลัมน์ | SQL type | Null | Key / default |
|---|---|---|---|
| `id` | `int` | ไม่ | `IDENTITY`, PK |
| `task_id` | `varchar(10)` | ไม่ | FK → `project_tasks.task_id` |
| `user_id` | `int` | ไม่ | FK → `users.id` |
| `assigned_by` | `int` | ไม่ | FK → `users.id` |
| `assigned_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |
| `is_active` | `bit` | ไม่ | DEFAULT `1` |

มี filtered UNIQUE index ที่ `(task_id, user_id)` เฉพาะแถว active.

### `dbo.users` — บัญชี Google ที่เข้าใช้ระบบ (0 แถว)

| คอลัมน์ | SQL type | Null | Key / default |
|---|---|---|---|
| `id` | `int` | ไม่ | `IDENTITY`, PK |
| `google_sub` | `nvarchar(255)` | ไม่ | UNIQUE; ID เฉพาะของบัญชี Google |
| `email` | `nvarchar(320)` | ไม่ | |
| `name` | `nvarchar(200)` | ได้ | |
| `picture_url` | `nvarchar(2048)` | ได้ | |
| `email_verified` | `bit` | ไม่ | DEFAULT `0` |
| `created_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |
| `updated_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |

ไม่มีคอลัมน์ `last_login_at`. Token แยกเก็บใน `google_tokens`.

### `dbo.google_tokens` — OAuth tokens (0 แถว)

| คอลัมน์ | SQL type | Null | Key / default |
|---|---|---|---|
| `id` | `int` | ไม่ | `IDENTITY`, PK |
| `email` | `nvarchar(200)` | ไม่ | UNIQUE |
| `refresh_token` | `nvarchar(max)` | ได้ | ข้อมูลลับ |
| `access_token` | `nvarchar(max)` | ได้ | ข้อมูลลับ |
| `expiry_date` | `bigint` | ได้ | |
| `updated_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |

### `dbo.teams` — ทีม (0 แถว)

| คอลัมน์ | SQL type | Null | Key / default |
|---|---|---|---|
| `id` | `int` | ไม่ | `IDENTITY`, PK |
| `team_id` | `varchar(10)` | ไม่ | UNIQUE; DEFAULT `TM` + 8 หลัก |
| `leader_id` | `int` | ไม่ | FK → `users.id` |
| `name` | `nvarchar(150)` | ไม่ | |
| `description` | `nvarchar(1000)` | ได้ | |
| `is_active` | `bit` | ไม่ | DEFAULT `1` |
| `created_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |
| `updated_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |

มี filtered UNIQUE index ที่ `leader_id` เฉพาะทีม active.

### `dbo.teams_member` — สมาชิกทีม (0 แถว)

| คอลัมน์ | SQL type | Null | Key / default |
|---|---|---|---|
| `id` | `int` | ไม่ | `IDENTITY`, PK |
| `team_id` | `varchar(10)` | ไม่ | FK → `teams.team_id` |
| `team_member_id` | `int` | ไม่ | FK → `users.id` |
| `is_active` | `bit` | ไม่ | DEFAULT `1` |
| `created_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |
| `updated_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |

มี filtered UNIQUE index ที่ `team_member_id` เฉพาะแถว active และ index ที่ `team_id`. ทีมลูกเกิดจากการเพิ่มหัวหน้าทีมลูกเป็นสมาชิกของทีมแม่; ไม่มี `parent_team_id`.

### `dbo.activity_logs` — HTTP request log (0 แถว)

| คอลัมน์ | SQL type | Null | Key / default |
|---|---|---|---|
| `id` | `int` | ไม่ | `IDENTITY`, PK |
| `created_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |
| `method` | `nvarchar(10)` | ไม่ | |
| `type` | `nvarchar(50)` | ไม่ | DEFAULT `N'HTTP Request'` |
| `path` | `nvarchar(2048)` | ไม่ | |
| `user_id` | `int` | ได้ | |
| `user_uid` | `nvarchar(255)` | ได้ | |
| `user_name` | `nvarchar(200)` | ได้ | |
| `ip` | `nvarchar(100)` | ได้ | |
| `req_query` | `nvarchar(max)` | ได้ | |
| `req_params` | `nvarchar(max)` | ได้ | |
| `req_body` | `nvarchar(max)` | ได้ | |
| `status_code` | `int` | ได้ | |
| `duration_ms` | `int` | ได้ | |
| `error` | `nvarchar(max)` | ได้ | |

ทุก HTTP request จะถูกบันทึก รวมถึง GET และ health checks; request body/query ที่เป็น credentials หรือ OAuth values จะถูก redact ก่อนจัดเก็บ.

### `dbo.project_logs` — project/task change audit (0 แถว)

| คอลัมน์ | SQL type | Null | Key / default |
|---|---|---|---|
| `id` | `int` | ไม่ | `IDENTITY`, PK |
| `user_id` | `int` | ได้ | |
| `entity_type` | `nvarchar(50)` | ไม่ | |
| `entity_id` | `int` | ไม่ | |
| `action` | `nvarchar(50)` | ไม่ | |
| `details` | `nvarchar(max)` | ได้ | |
| `created_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |

### `dbo.error_logs` — request errors (0 แถว)

| คอลัมน์ | SQL type | Null | Key / default |
|---|---|---|---|
| `id` | `int` | ไม่ | `IDENTITY`, PK |
| `created_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |
| `method` | `nvarchar(10)` | ไม่ | |
| `path` | `nvarchar(2048)` | ไม่ | |
| `user_id` | `int` | ได้ | |
| `user_uid` | `nvarchar(255)` | ได้ | |
| `user_name` | `nvarchar(200)` | ได้ | |
| `ip` | `nvarchar(100)` | ได้ | |
| `req_query` | `nvarchar(max)` | ได้ | |
| `req_params` | `nvarchar(max)` | ได้ | |
| `req_body` | `nvarchar(max)` | ได้ | |
| `status_code` | `int` | ได้ | |
| `duration_ms` | `int` | ได้ | |
| `error` | `nvarchar(max)` | ได้ | |

### `dbo.schema_migrations` — migration markers (2 แถว)

| คอลัมน์ | SQL type | Null | Key / default |
|---|---|---|---|
| `version` | `nvarchar(100)` | ไม่ | PK; `project-model-v1`, `business-id-convention-v1` |
| `applied_at` | `datetime2(7)` | ไม่ | DEFAULT `SYSUTCDATETIME()` |

## ตัวอย่าง query ตรวจข้อมูลปัจจุบัน

```sql
-- จำนวนงานจริงแยกตาม project และช่วง Task ID
SELECT p.project_id, p.project_name, COUNT(*) AS task_count,
       MIN(t.task_id) AS first_task_id, MAX(t.task_id) AS last_task_id
FROM dbo.project_tasks AS t
JOIN dbo.projects AS p ON p.project_id = t.project_id
GROUP BY p.project_id, p.project_name
ORDER BY p.project_id;

-- งานจริง: internal id, system Task ID และรหัสเดิมเป็นคนละค่า
SELECT t.id, t.task_id, p.project_id, p.project_name, t.task_code, t.title, t.status
FROM dbo.project_tasks AS t
JOIN dbo.projects AS p ON p.project_id = t.project_id
ORDER BY t.id;

-- ตรวจสมาชิกและผู้รับผิดชอบที่ตั้งค่าในระบบใหม่
SELECT * FROM dbo.project_members WHERE is_active = 1;
SELECT * FROM dbo.task_assignees WHERE is_active = 1;
SELECT tm.id, tm.team_id, tm.team_member_id
FROM dbo.teams_member AS tm
WHERE tm.is_active = 1;
```

ไม่แสดงค่า `access_token`/`refresh_token` หรือข้อมูล OAuth ในเอกสารนี้.
