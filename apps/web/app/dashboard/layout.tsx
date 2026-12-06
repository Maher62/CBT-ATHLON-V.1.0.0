import { redirect } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { LogoutButton } from "@/components/logout-button";
import { getSession } from "@/lib/session";

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN_FOUNDATION: "Admin Yayasan",
  ADMIN_CAMPUS: "Admin Kampus",
  TEACHER: "Guru",
  HOMEROOM: "Wali Kelas",
  PROCTOR: "Pengawas",
  STUDENT: "Siswa",
  PARENT: "Orang Tua",
};

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div className="min-h-screen bg-slate-100">
      <Sidebar />
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {session.fullName}
              </div>
              <div className="text-xs text-slate-500">
                {ROLE_LABEL[session.role] ?? session.role} · {session.email}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 sm:inline">
                Sesi aktif
              </span>
              <LogoutButton />
            </div>
          </div>
        </header>
        <main className="px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
