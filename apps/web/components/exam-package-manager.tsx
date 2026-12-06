"use client";

import { useCallback, useEffect, useState } from "react";
import { MasterOptions, proxyRequest } from "@/lib/client-api";
import {
  PACKAGE_STATUS_BADGES,
  PACKAGE_STATUS_LABELS,
  QUESTION_TYPE_LABELS,
  formatDate,
} from "@/lib/question-types";

interface PackageItem {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  minDurationMinutes: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showResult: boolean;
  passingScore: number | null;
  maxAttempts: number;
  status: string;
  createdAt: string;
  bank: { id: string; title: string; code: string };
  campus: { id: string; name: string };
  _count: { packageQuestions: number; schedules: number };
}

interface BankQuestion {
  id: string;
  type: string;
  stem: string;
  status: string;
  score: number;
}

interface PackageDetail extends PackageItem {
  packageQuestions: Array<{
    id: string;
    questionId: string;
    sortOrder: number;
    score: number;
    question: BankQuestion;
  }>;
}

interface SessionInfo {
  campusId: string | null;
  permissions: string[];
}

interface AnswerSummary {
  added?: number;
  questionIds?: string[];
}

const PAGE_SIZE = 12;

const emptyForm = {
  name: "",
  description: "",
  bankId: "",
  durationMinutes: "60",
  minDurationMinutes: "0",
  passingScore: "",
  maxAttempts: "1",
  shuffleQuestions: "true",
  shuffleOptions: "true",
  showResult: "false",
};

export function ExamPackageManager() {
  const [items, setItems] = useState<PackageItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [options, setOptions] = useState<MasterOptions>({});
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modal, setModal] = useState<null | { mode: "create" | "edit"; record?: PackageItem }>(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [assembly, setAssembly] = useState<PackageDetail | null>(null);
  const [bankQuestions, setBankQuestions] = useState<BankQuestion[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [assemblyBusy, setAssemblyBusy] = useState(false);
  const [autoCount, setAutoCount] = useState("5");

  const canManage = Boolean(session?.permissions.includes("exam.manage"));
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (query) params.set("search", query);
      if (statusFilter) params.set("status", statusFilter);
      const result = await proxyRequest<{ items: PackageItem[]; total: number }>(
        `/exam-packages?${params.toString()}`,
      );
      setItems(result.items);
      setTotal(result.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat paket ujian");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [page, query, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [me, opts] = await Promise.all([
          proxyRequest<SessionInfo>("/auth/me"),
          proxyRequest<MasterOptions>("/master/options"),
        ]);
        if (!cancelled) {
          setSession(me);
          setOptions(opts);
        }
      } catch {
        // ditampilkan saat load
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function flash(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 4000);
  }

  function openCreate() {
    setForm({
      ...emptyForm,
      bankId: options.questionBanks?.[0]?.value ?? "",
    });
    setFormError(null);
    setModal({ mode: "create" });
  }

  function openEdit(record: PackageItem) {
    setForm({
      name: record.name,
      description: record.description ?? "",
      bankId: record.bank.id,
      durationMinutes: String(record.durationMinutes),
      minDurationMinutes: String(record.minDurationMinutes),
      passingScore: record.passingScore != null ? String(record.passingScore) : "",
      maxAttempts: String(record.maxAttempts),
      shuffleQuestions: String(record.shuffleQuestions),
      shuffleOptions: String(record.shuffleOptions),
      showResult: String(record.showResult),
    });
    setFormError(null);
    setModal({ mode: "edit", record });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal) return;
    setSaving(true);
    setFormError(null);

    try {
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        durationMinutes: Number(form.durationMinutes),
        minDurationMinutes: Number(form.minDurationMinutes),
        passingScore: form.passingScore === "" ? undefined : Number(form.passingScore),
        maxAttempts: Number(form.maxAttempts),
        shuffleQuestions: form.shuffleQuestions === "true",
        shuffleOptions: form.shuffleOptions === "true",
        showResult: form.showResult === "true",
      };

      if (modal.mode === "create") {
        payload.bankId = form.bankId;
        await proxyRequest("/exam-packages", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        flash("Paket ujian berhasil dibuat");
      } else {
        await proxyRequest(`/exam-packages/${modal.record?.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        flash("Paket ujian berhasil diperbarui");
      }
      setModal(null);
      setPage(1);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan paket ujian");
    } finally {
      setSaving(false);
    }
  }

  async function remove(record: PackageItem) {
    if (!window.confirm(`Hapus paket "${record.name}"? Tindakan tidak dapat dibatalkan.`)) return;
    setError(null);
    try {
      await proxyRequest(`/exam-packages/${record.id}`, { method: "DELETE" });
      flash("Paket ujian berhasil dihapus");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus paket");
    }
  }

  async function openAssembly(record: PackageItem) {
    setAssembly(null);
    setSelected([]);
    setError(null);
    setAssemblyBusy(true);
    try {
      const [detail, questions] = await Promise.all([
        proxyRequest<PackageDetail>(`/exam-packages/${record.id}`),
        proxyRequest<{ items: BankQuestion[] }>(
          `/question-banks/${record.bank.id}/questions?page=1&pageSize=200`,
        ),
      ]);
      setAssembly(detail);
      setBankQuestions(questions.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat isi paket");
    } finally {
      setAssemblyBusy(false);
    }
  }

  async function refreshAssembly(packageId: string) {
    const detail = await proxyRequest<PackageDetail>(`/exam-packages/${packageId}`);
    setAssembly(detail);
  }

  async function addSelected() {
    if (!assembly || selected.length === 0) return;
    setAssemblyBusy(true);
    try {
      const result = await proxyRequest<AnswerSummary>(
        `/exam-packages/${assembly.id}/questions`,
        { method: "POST", body: JSON.stringify({ questionIds: selected }) },
      );
      flash(`${result.added ?? 0} soal ditambahkan ke paket`);
      setSelected([]);
      await Promise.all([refreshAssembly(assembly.id), load()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menambah soal");
    } finally {
      setAssemblyBusy(false);
    }
  }

  async function autoFill() {
    if (!assembly) return;
    setAssemblyBusy(true);
    try {
      const result = await proxyRequest<AnswerSummary>(
        `/exam-packages/${assembly.id}/auto-fill`,
        {
          method: "POST",
          body: JSON.stringify({ count: Number(autoCount) || 5, random: true }),
        },
      );
      flash(`${result.added ?? 0} soal ditambahkan otomatis`);
      await Promise.all([refreshAssembly(assembly.id), load()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengisi soal otomatis");
    } finally {
      setAssemblyBusy(false);
    }
  }

  async function removeQuestion(questionId: string) {
    if (!assembly) return;
    setAssemblyBusy(true);
    try {
      await proxyRequest(`/exam-packages/${assembly.id}/questions/${questionId}`, {
        method: "DELETE",
      });
      await Promise.all([refreshAssembly(assembly.id), load()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal melepas soal");
    } finally {
      setAssemblyBusy(false);
    }
  }

  async function changeStatus(status: string) {
    if (!assembly) return;
    setAssemblyBusy(true);
    try {
      await proxyRequest(`/exam-packages/${assembly.id}/status`, {
        method: "POST",
        body: JSON.stringify({ status }),
      });
      flash(`Status paket diubah menjadi ${PACKAGE_STATUS_LABELS[status] ?? status}`);
      await Promise.all([refreshAssembly(assembly.id), load()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah status paket");
    } finally {
      setAssemblyBusy(false);
    }
  }

  const includedIds = new Set(assembly?.packageQuestions.map((row) => row.questionId) ?? []);
  const availableQuestions = bankQuestions.filter((question) => !includedIds.has(question.id));
  const totalScore =
    assembly?.packageQuestions.reduce((sum, row) => sum + row.score, 0) ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setQuery(searchInput.trim());
            }}
            className="flex items-center gap-2"
          >
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Cari nama paket…"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100 sm:w-60"
            />
            <button
              type="submit"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cari
            </button>
          </form>
          <select
            value={statusFilter}
            onChange={(event) => {
              setPage(1);
              setStatusFilter(event.target.value);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
          >
            <option value="">Semua status</option>
            {Object.keys(PACKAGE_STATUS_LABELS).map((status) => (
              <option key={status} value={status}>
                {PACKAGE_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-slate-400 sm:inline">{total} paket</span>
          {canManage ? (
            <button
              type="button"
              onClick={openCreate}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              + Paket Ujian
            </button>
          ) : null}
        </div>
      </div>

      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </div>
      ) : null}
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
                {["Paket", "Bank Soal", "Durasi", "Soal", "Status", "Dibuat", "Aksi"].map(
                  (heading) => (
                    <th
                      key={heading}
                      className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500"
                    >
                      {heading}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Memuat paket ujian…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    Belum ada paket ujian. Buat paket dari bank soal yang sudah tersedia.
                  </td>
                </tr>
              ) : (
                items.map((record) => (
                  <tr key={record.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{record.name}</p>
                      <p className="text-xs text-slate-400">{record.campus.name}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <p>{record.bank.title}</p>
                      <p className="text-xs text-slate-400">{record.bank.code}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {record.durationMinutes} menit
                      {record.minDurationMinutes > 0 ? (
                        <span className="block text-xs text-slate-400">
                          min {record.minDurationMinutes} menit
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {record._count.packageQuestions}
                      {record.passingScore != null ? (
                        <span className="block text-xs text-slate-400">
                          KKTP {record.passingScore}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${PACKAGE_STATUS_BADGES[record.status] ?? "bg-slate-100 text-slate-600"}`}
                      >
                        {PACKAGE_STATUS_LABELS[record.status] ?? record.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                      {formatDate(record.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => openAssembly(record)}
                          className="rounded-lg bg-brand-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-700"
                        >
                          Kelola Soal
                        </button>
                        {canManage ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(record)}
                              className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Ubah
                            </button>
                            <button
                              type="button"
                              onClick={() => remove(record)}
                              className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                            >
                              Hapus
                            </button>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm">
          <span className="text-slate-500">
            Halaman {page} dari {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Berikutnya
            </button>
          </div>
        </div>
      </div>

      {modal ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:items-center">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-lg font-bold text-slate-900">
                {modal.mode === "create" ? "Buat Paket Ujian" : "Ubah Paket Ujian"}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm text-slate-600 hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>

            <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm sm:col-span-2">
                <span className="mb-1 block font-medium text-slate-700">Nama Paket *</span>
                <input
                  required
                  value={form.name}
                  onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                  placeholder="UTS Matematika Semester Ganjil"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                />
              </label>

              <label className="text-sm sm:col-span-2">
                <span className="mb-1 block font-medium text-slate-700">Bank Soal *</span>
                <select
                  required
                  disabled={modal.mode === "edit"}
                  value={form.bankId}
                  onChange={(event) => setForm((prev) => ({ ...prev, bankId: event.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 disabled:bg-slate-100"
                >
                  <option value="">— Pilih bank soal —</option>
                  {(options.questionBanks ?? []).map((bank) => (
                    <option key={bank.value} value={bank.value}>
                      {bank.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm sm:col-span-2">
                <span className="mb-1 block font-medium text-slate-700">Deskripsi</span>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, description: event.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                />
              </label>

              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Durasi (menit) *</span>
                <input
                  required
                  type="number"
                  min={1}
                  max={1440}
                  value={form.durationMinutes}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, durationMinutes: event.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Durasi Minimal (menit)</span>
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={form.minDurationMinutes}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, minDurationMinutes: event.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">KKTP / Nilai Lulus</span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={form.passingScore}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, passingScore: event.target.value }))
                  }
                  placeholder="Opsional"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Maks. Percobaan</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={form.maxAttempts}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, maxAttempts: event.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
                />
              </label>

              {[
                { key: "shuffleQuestions", label: "Acak urutan soal" },
                { key: "shuffleOptions", label: "Acak opsi jawaban" },
                { key: "showResult", label: "Tampilkan hasil ke siswa" },
              ].map((toggle) => (
                <label key={toggle.key} className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={form[toggle.key as keyof typeof form] === "true"}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        [toggle.key]: event.target.checked ? "true" : "false",
                      }))
                    }
                    className="h-4 w-4 accent-brand-600"
                  />
                  {toggle.label}
                </label>
              ))}

              {formError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:col-span-2">
                  {formError}
                </div>
              ) : null}

              <div className="flex justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {saving ? "Menyimpan…" : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {assembly || assemblyBusy ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4">
          <div className="my-6 w-full max-w-5xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Kelola Soal {assembly ? `— ${assembly.name}` : ""}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {assembly
                    ? `${assembly.bank.title} · ${assembly.packageQuestions.length} soal · total skor ${totalScore}`
                    : "Memuat isi paket…"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {assembly && canManage ? (
                  <>
                    <button
                      type="button"
                      disabled={assemblyBusy || assembly.packageQuestions.length === 0}
                      onClick={() => changeStatus("READY")}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                    >
                      Tandai Siap
                    </button>
                    <button
                      type="button"
                      disabled={assemblyBusy}
                      onClick={() => changeStatus("DRAFT")}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Kembali Draft
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setAssembly(null);
                    setSelected([]);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Tutup
                </button>
              </div>
            </div>

            {assembly ? (
              <div className="mt-5 grid gap-5 lg:grid-cols-2">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-700">Soal dalam paket</p>
                    {assembly.status ? (
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${PACKAGE_STATUS_BADGES[assembly.status] ?? "bg-slate-100 text-slate-600"}`}
                      >
                        {PACKAGE_STATUS_LABELS[assembly.status] ?? assembly.status}
                      </span>
                    ) : null}
                  </div>
                  <div className="max-h-80 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3">
                    {assembly.packageQuestions.length === 0 ? (
                      <p className="py-6 text-center text-sm text-slate-400">
                        Paket belum memiliki soal.
                      </p>
                    ) : (
                      assembly.packageQuestions.map((row, index) => (
                        <div
                          key={row.id}
                          className="flex items-start gap-3 rounded-lg border border-slate-100 bg-slate-50/60 p-2"
                        >
                          <span className="mt-0.5 text-xs font-bold text-slate-400">
                            {index + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-sm text-slate-700">{row.question.stem}</p>
                            <p className="mt-1 text-xs text-slate-400">
                              {QUESTION_TYPE_LABELS[row.question.type] ?? row.question.type} ·{" "}
                              skor {row.score}
                            </p>
                          </div>
                          {canManage ? (
                            <button
                              type="button"
                              disabled={assemblyBusy}
                              onClick={() => removeQuestion(row.questionId)}
                              className="rounded border border-red-200 px-1.5 py-0.5 text-xs text-red-600 hover:bg-red-50 disabled:opacity-40"
                            >
                              ×
                            </button>
                          ) : null}
                        </div>
                      ))
                    )}
                  </div>

                  {canManage ? (
                    <div className="flex items-end gap-2 rounded-xl border border-slate-200 p-3">
                      <label className="flex-1 text-sm">
                        <span className="mb-1 block text-xs font-medium text-slate-600">
                          Isi otomatis dari soal terbit
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={autoCount}
                          onChange={(event) => setAutoCount(event.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm outline-none focus:border-brand-500"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={assemblyBusy}
                        onClick={autoFill}
                        className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
                      >
                        Auto Isi
                      </button>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-700">Tambah dari bank soal</p>
                    <span className="text-xs text-slate-400">
                      {availableQuestions.length} tersedia
                    </span>
                  </div>
                  <div className="max-h-80 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-3">
                    {availableQuestions.length === 0 ? (
                      <p className="py-6 text-center text-sm text-slate-400">
                        Semua soal bank sudah masuk paket.
                      </p>
                    ) : (
                      availableQuestions.map((question) => {
                        const checked = selected.includes(question.id);
                        return (
                          <label
                            key={question.id}
                            className="flex cursor-pointer items-start gap-2 rounded-lg p-1.5 text-sm hover:bg-slate-50"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) =>
                                setSelected((prev) =>
                                  event.target.checked
                                    ? [...prev, question.id]
                                    : prev.filter((id) => id !== question.id),
                                )
                              }
                              className="mt-0.5 h-4 w-4 accent-brand-600"
                            />
                            <span className="min-w-0">
                              <span className="line-clamp-2 text-slate-700">{question.stem}</span>
                              <span className="mt-0.5 block text-xs text-slate-400">
                                {QUESTION_TYPE_LABELS[question.type] ?? question.type} ·{" "}
                                {question.status}
                              </span>
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                  {canManage ? (
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          setSelected(
                            selected.length === availableQuestions.length
                              ? []
                              : availableQuestions.map((question) => question.id),
                          )
                        }
                        className="text-xs font-medium text-brand-600 hover:text-brand-700"
                      >
                        {selected.length === availableQuestions.length ? "Batal pilih" : "Pilih semua"}
                      </button>
                      <button
                        type="button"
                        disabled={assemblyBusy || selected.length === 0}
                        onClick={addSelected}
                        className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
                      >
                        Tambahkan ({selected.length})
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="mt-8 text-center text-sm text-slate-400">Memuat…</p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
