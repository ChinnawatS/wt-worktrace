# wt-worktrace

**Work tracking** ส่วนตัว — บันทึก/ติดตามงานของตัวเองที่คร่อมหลายโปรเจกต์ (CDS, TSS, …)
พร้อม import / export Excel ตาม format ที่ใช้อยู่จริง

Stack: **React (Vite) + Node/Express + SQL Server (Docker)** · i18n (ไทย/อังกฤษ) · ไม่มี Prisma (ใช้ `mssql` driver)

ดูรายละเอียดทั้งหมดที่ [PRD.md](PRD.md)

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
npm run db:init                 # สร้าง database + ตาราง
npm run db:seed                 # ใส่ข้อมูลเริ่มต้น (147 งานจาก Excel)
npm run dev                     # API ที่ http://localhost:4000
```

### 3) Frontend
```bash
cd frontend
npm install
npm run dev                     # เว็บที่ http://localhost:5173 (proxy /api -> 4000)
```

## โครงสร้าง
```
wt-worktrace/
├── backend/     Node + Express + mssql (REST API)
├── frontend/    React (Vite) + i18n
├── docker-compose.yml   SQL Server 2022
└── PRD.md
```
