import Link from "next/link";
import { StatCard } from "@/components/stat-card";
import { apiServer } from "@/lib/api";
import { getAccessToken, getSession } from "@/lib/session";
import { redirect } from "next/navigation";

interface Summary {
  students: number;
  teachers: number;
  questionBanks: number;
  questions: number;
  schedules: number;
  attemptsInProgress: number;
  submitted: number;
}

interface Campus {
  id: string;
  code: string;
  name: string;
  address: string | null;
  timezone: string;
  isActive: boolean;
}

interface AuditLog {
  id: string;
  action: string;
  entity: string;
  createdAt: string;
}

const QUICK_ACTIONS = [
  { label: "Bank Soal", href: "/dashboard/ujian/bank-soal", desc: "5 tipe soal + bobot" },
  { label: "Jadwal Ujian", href: "/dashboard/ujian/jadwal", desc: "Sesi, ruang, token" },
  { label: "Status Siswa", href: "/dashboard/pelaksanaan/status-siswa", desc: "Reset & paksa selesai" },
  { label: "Analisis Soal", href: "/dashboard/pelaksanaan/analisis-soal", desc: "p, D, pengecoh" },
];

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const token = await getAccessToken();
  if (!token) redirect("/login");

  let summary: Summary | null = null;
  let campuses: Campus[] = [];
  let activity: AuditLog[] = [];
  let error: string | null = null;

  try {
    [summary, campuses, activity] = await Promise.all([
      apiServer<Summary>("/dashboard/summary", token),
      apiServer<Campus[]>("/master/campuses", token),
      apiServer<AuditLog[]>("/dashboard/recent-activity", token),
    ]);
  } catch (e) {
    error = e instanceof Error ? e.message : "Gagal memuat data dashboard";
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-r from-brand-700 to-brand-500 p-6 text-white sm:p-8">
        <div className="text-sm font-medium text-brand-100">Selamat datang</div>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{session.fullName}</h1>
        <p className="mt-2 max-w-2xl text-sm text-brand-50/90">
          Fondasi aplikasi sudah aktif: autentikasi JWT, isolasi yayasan–kampus,
          RBAC, dan dashboard. Modul CBT dibangun bertahap sesuai matriks parity.
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-white/15 px-3 py-1">Role: {session.role}</span>
          <span className="rounded-full bg-white/15 px-3 py-1">
            {session.permissions.length} permission
          </span>
          <span className="rounded-full bg-white/15 px-3 py-1">
            {campuses.length} kampus
          </span>
        </div>
      </section>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Siswa" value={summary?.students ?? 0} hint="Tenant aktif" tone="brand" />
        <StatCard label="Guru" value={summary?.teachers ?? 0} hint="Tenaga pengajar" tone="emerald" />
        <StatCard
          label="Bank Soal"
          value={summary?.questionBanks ?? 0}
          hint={`${summary?.questions ?? 0} soal`}
          tone="violet"
        />
        <StatCard
          label="Ujian"
          value={summary?.schedules ?? 0}
          hint={`${summary?.attemptsInProgress ?? 0} sedang berlangsung`}
          tone="amber"
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="xl:col-span-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Aksi Cepat</h2>
              <span className="text-xs text-slate-400">Parity GarudaCBT</span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {QUICK_ACTIONS.map((action) => (
                <Link
                  key={action.href}
                  href={action.href}
                  className="group rounded-xl border border-slate-200 p-4 transition hover:border-brand-400 hover:bg-brand-50/40"
                >
                  <div className="text-sm font-semibold text-slate-800 group-hover:text-brand-700">
                    {action.label}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">{action.desc}</div>
                </Link>
              ))}
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Kampus</h2>
            <div className="mt-3 divide-y divide-slate-100">
              {campuses.length === 0 ? (
                <div className="py-6 text-sm text-slate-500">Belum ada kampus.</div>
              ) : (
                campuses.map((campus) => (
                  <div key={campus.id} className="flex items-center justify-between py-3">
                    <div>
                      <div className="text-sm font-medium text-slate-800">
                        {campus.name}{" "}
                        <span className="text-xs text-slate-400">({campus.code})</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        {campus.address ?? "Alamat belum diisi"} · {campus.timezone}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        campus.isActive
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {campus.isActive ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Status Parity</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                ["Fondasi auth + tenant", true],
                ["RBAC & permission", true],
                ["Master data", true],
                ["Bank soal 5 tipe", false],
                ["Engine ujian + offline", false],
              ].map(([label, done]) => (
                <li key={String(label)} className="flex items-center gap-2">
                  <span
                    className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${
                      done ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {done ? "✓" : "•"}
                  </span>
                  <span className={done ? "text-slate-700" : "text-slate-500"}>{label}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">Aktivitas Terbaru</h2>
            {activity.length === 0 ? (
              <div className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                Belum ada aktivitas tercatat. Audit log akan terisi saat modul master
                data dan ujian mulai dipakai.
              </div>
            ) : (
              <ul className="mt-3 space-y-3">
                {activity.map((log) => (
                  <li key={log.id} className="text-sm">
                    <div className="font-medium text-slate-700">{log.action}</div>
                    <div className="text-xs text-slate-400">
                      {log.entity} · {new Date(log.createdAt).toLocaleString("id-ID")}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
