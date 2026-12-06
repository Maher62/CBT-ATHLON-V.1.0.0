# CBT Multi-Kampus

Platform **Computer Based Test** multi-kampus: parity fitur GarudaCBT + isolasi
yayasan/kampus, RBAC, PWA offline (bertahap), dan Cloudflare Tunnel + Zero Trust.

> Status: **Sprint 2 — Master Data** (auth, tenant, RBAC, dashboard, CRUD master
> data akademik, audit log). Modul CBT berikutnya dibangun sesuai
> `cbt-implementation-plan.md`.

---

## Stack

| Lapisan | Teknologi |
|---|---|
| Web | Next.js 15 (App Router) + React 19 + Tailwind CSS |
| API | NestJS 11 + Prisma 6 |
| Database | PostgreSQL 16 (lokal: embedded Postgres portable) |
| Auth | JWT access + refresh rotation (cookie httpOnly) |
| Monorepo | npm workspaces + Turborepo |
| Shared types | `packages/types` (`@cbt/types`) |

> Catatan: rencana awal memakai pnpm; di mesin ini pnpm tidak tersedia sehingga
> dipakai **npm workspaces**. Perintah tetap kompatibel dengan struktur Turbo.

---

## Struktur

```
apps/
├── api/                # NestJS API (/api/v1)
│   ├── prisma/         # schema + seed
│   ├── scripts/        # dev-db (embedded Postgres)
│   └── src/
│       ├── auth/       # login, refresh, logout, me
│       ├── common/     # guard, interceptor, filter, decorator
│       ├── dashboard/  # ringkasan tenant
│       ├── health/     # GET /health
│       ├── master/     # kampus, role, mapel, kelas
│       └── prisma/     # PrismaService
└── web/                # Next.js (port 3000)
    ├── app/
    │   ├── login/      # form login
    │   ├── dashboard/  # shell + menu parity GarudaCBT
    │   └── api/auth/   # route handler cookie httpOnly
    ├── components/
    └── lib/
packages/
└── types/              # tipe & enum bersama
```

---

## Menjalankan

### 1. Install

```bash
npm install
```

### 2. Environment

```bash
copy apps\api\.env.example apps\api\.env
copy apps\web\.env.local.example apps\web\.env.local
```

### 3. Database

**Opsi A — portable (tanpa Docker, dipakai saat ini):**

```bash
npm run dev:db
```

Perintah ini menyalakan PostgreSQL portable di `localhost:5432`
(user `cbt`, password `cbt`, database `cbt`, data di `apps/api/.pgdata`).
Biarkan terminal ini tetap terbuka.

**Opsi B — Docker:**

```bash
docker compose up -d postgres redis minio
```

### 4. Migrasi + seed (terminal lain)

```bash
npm run db:push
npm run db:seed
```

### 5. Jalankan aplikasi

```bash
npm run dev
```

- Web: http://localhost:3000
- API: http://localhost:4000/api/v1
- Health: http://localhost:4000/api/v1/health

---

## Akun demo (hasil seed)

| Role | Login | Password |
|---|---|---|
| Super Admin | `admin@demo.local` | `Admin123!` |
| Guru | `guru@demo.local` | `Admin123!` |
| Siswa | `siswa@demo.local` | `Admin123!` |

---

## Endpoint Sprint 1

| Method | Endpoint | Keterangan |
|---|---|---|
| POST | `/api/v1/auth/login` | login (email/username) |
| POST | `/api/v1/auth/refresh` | rotasi refresh token |
| POST | `/api/v1/auth/logout` | cabut sesi |
| GET | `/api/v1/auth/me` | profil + role + permission |
| GET | `/api/v1/health` | status DB |
| GET | `/api/v1/dashboard/summary` | KPI tenant |
| GET | `/api/v1/dashboard/recent-activity` | audit log terbaru |
| GET | `/api/v1/master/campuses` | daftar kampus |
| GET | `/api/v1/master/roles` | daftar role |
| GET | `/api/v1/master/options` | dropdown master data (kampus, kelas, mapel, jurusan, guru, tahun) |
| GET/POST | `/api/v1/master/academic-years` | tahun pelajaran + semester otomatis |
| PATCH/DELETE | `/api/v1/master/academic-years/:id` | ubah/hapus tahun pelajaran |
| GET/POST | `/api/v1/master/departments` | jurusan |
| PATCH/DELETE | `/api/v1/master/departments/:id` | ubah/hapus jurusan |
| GET/POST | `/api/v1/master/subjects` | mata pelajaran |
| PATCH/DELETE | `/api/v1/master/subjects/:id` | ubah/hapus mapel |
| GET/POST | `/api/v1/master/classes` | kelas / rombel |
| PATCH/DELETE | `/api/v1/master/classes/:id` | ubah/hapus kelas |
| GET/POST | `/api/v1/master/teachers` | guru + akun login otomatis |
| PATCH/DELETE | `/api/v1/master/teachers/:id` | ubah/hapus guru |
| GET/POST | `/api/v1/master/students` | siswa (akun opsional) |
| PATCH/DELETE | `/api/v1/master/students/:id` | ubah/hapus siswa |
| GET/POST | `/api/v1/master/extracurriculars` | ekstrakurikuler |
| PATCH/DELETE | `/api/v1/master/extracurriculars/:id` | ubah/hapus ekstrakurikuler |
| GET | `/api/v1/audit-logs` | audit log (permission `audit.view`) |

Semua endpoint (kecuali login/refresh/health) memerlukan
`Authorization: Bearer <access_token>`.

---

## Keputusan keamanan

- Password di-hash dengan **bcryptjs** (kompatibel Node 26 tanpa build native).
  Target jangka panjang: Argon2id.
- Access token 15 menit, refresh token 7 hari, **refresh rotation** + deteksi reuse.
- Cookie `httpOnly`, `sameSite=lax`, `secure` di production.
- Tenant context diambil dari JWT (`foundationId`, `campusId`), bukan dari input klien.
- Mutasi master data dijaga `PermissionsGuard` (`master.manage`); audit log butuh `audit.view`.
- Setiap mutasi master data tercatat di `audit_logs` (aktor, entitas, before/after).
- `ValidationPipe` whitelist + error envelope konsisten.

---

## Langkah berikutnya (Sprint 4–5)

1. Bank soal 5 tipe (pilihan ganda, multi jawaban, benar/salah, menjodohkan, isian/uraian).
2. Import soal dari Excel + editor soal dengan media.
3. Paket ujian, blueprint/acak soal, dan jadwal + sesi + ruang.
4. Token ujian, nomor peserta, dan pengawas.
