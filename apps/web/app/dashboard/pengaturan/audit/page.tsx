import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { apiServer } from "@/lib/api";
import { getAccessToken } from "@/lib/session";

interface AuditLogItem {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  createdAt: string;
  actor: { fullName: string; email: string } | null;
  campus: { name: string } | null;
}

interface AuditResponse {
  items: AuditLogItem[];
  total: number;
}

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const token = await getAccessToken();
  if (!token) redirect("/login");

  const params = await searchParams;
  const search = params.search?.trim() ?? "";
  const query = new URLSearchParams({ page: "1", pageSize: "50" });
  if (search) query.set("search", search);

  let data: AuditResponse = { items: [], total: 0 };
  let error: string | null = null;

  try {
    data = await apiServer<AuditResponse>(`/audit-logs?${query.toString()}`, token);
  } catch (err) {
    error = err instanceof Error ? err.message : "Gagal memuat audit log";
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit Log"
        description="Jejak seluruh mutasi data penting: siapa, kapan, entitas apa, dan perubahan sebelum/sesudah."
      />

      <form
        action="/dashboard/pengaturan/audit"
        method="get"
        className="flex max-w-md gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <input
          name="search"
          defaultValue={search}
          placeholder="Cari aksi atau entitas…"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
        />
        <button
          type="submit"
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Cari
        </button>
      </form>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                {["Waktu", "Aktor", "Aksi", "Entitas", "Kampus"].map((heading) => (
                  <th
                    key={heading}
                    className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    Belum ada audit log.
                  </td>
                </tr>
              ) : (
                data.items.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                      {new Date(log.createdAt).toLocaleString("id-ID")}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-700">
                        {log.actor?.fullName ?? "Sistem"}
                      </div>
                      <div className="text-xs text-slate-400">
                        {log.actor?.email ?? "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-brand-700">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {log.entity}
                      {log.entityId ? (
                        <span className="ml-1 text-xs text-slate-400">
                          {log.entityId.slice(0, 8)}…
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {log.campus?.name ?? "Yayasan"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
          Menampilkan {data.items.length} dari {data.total} log terbaru.
        </div>
      </div>
    </div>
  );
}
