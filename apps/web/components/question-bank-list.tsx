"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MasterOptions, proxyRequest } from "@/lib/client-api";
import { SCOPE_LABELS } from "@/lib/question-types";

interface BankItem {
  id: string;
  code: string;
  title: string;
  scope: string;
  isActive: boolean;
  subject: { id: string; name: string; code: string } | null;
  campus: { id: string; name: string } | null;
  createdBy: { id: string; fullName: string } | null;
  _count: { questions: number; examPackages: number };
}

interface SessionInfo {
  campusId: string | null;
  permissions: string[];
}

const PAGE_SIZE = 12;

const emptyForm = {
  code: "",
  title: "",
  subjectId: "",
  scope: "CAMPUS",
  isActive: "true",
  campusId: "",
};

export function QuestionBankList() {
  const [items, setItems] = useState<BankItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [options, setOptions] = useState<MasterOptions>({});
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modal, setModal] = useState<null | { mode: "create" | "edit"; record?: BankItem }>(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canManage = Boolean(session?.permissions.includes("question.manage"));
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (query) params.set("search", query);
      const result = await proxyRequest<{ items: BankItem[]; total: number }>(
        `/question-banks?${params.toString()}`,
      );
      setItems(result.items);
      setTotal(result.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat bank soal");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [page, query]);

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
        // dibiarkan; error muncul saat memuat data
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const subjects = options.subjects ?? [];

  function flash(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 4000);
  }

  function openCreate() {
    setForm({
      ...emptyForm,
      campusId: options.campuses?.[0]?.value ?? "",
    });
    setFormError(null);
    setModal({ mode: "create" });
  }

  function openEdit(record: BankItem) {
    setForm({
      code: record.code,
      title: record.title,
      subjectId: record.subject?.id ?? "",
      scope: record.scope,
      isActive: String(record.isActive),
      campusId: record.campus?.id ?? "",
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
        code: form.code.trim() || undefined,
        title: form.title.trim(),
        subjectId: form.subjectId || null,
        scope: form.scope,
        isActive: form.isActive === "true",
      };
      if (modal.mode === "create" && !session?.campusId && form.campusId) {
        payload.campusId = form.campusId;
      }

      if (modal.mode === "create") {
        await proxyRequest("/question-banks", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        flash("Bank soal berhasil dibuat");
      } else {
        await proxyRequest(`/question-banks/${modal.record?.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        flash("Bank soal berhasil diperbarui");
      }
      setModal(null);
      setPage(1);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan bank soal");
    } finally {
      setSaving(false);
    }
  }

  async function remove(record: BankItem) {
    if (
      !window.confirm(
        `Hapus bank soal "${record.title}"? Bank harus kosong dan tidak dipakai paket ujian.`,
      )
    ) {
      return;
    }
    setError(null);
    try {
      await proxyRequest(`/question-banks/${record.id}`, { method: "DELETE" });
      flash("Bank soal berhasil dihapus");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus bank soal");
    }
  }

  const campusLocked = Boolean(session?.campusId);
  const scopeOptions = useMemo(
    () => (campusLocked ? ["CAMPUS", "PRIVATE"] : ["CAMPUS", "FOUNDATION", "PRIVATE"]),
    [campusLocked],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setQuery(searchInput.trim());
          }}
          className="flex w-full max-w-md items-center gap-2"
        >
          <input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Cari kode, judul, atau mapel…"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
          />
          <button
            type="submit"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cari
          </button>
        </form>
        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-slate-400 sm:inline">{total} bank soal</span>
          {canManage ? (
            <button
              type="button"
              onClick={openCreate}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
            >
              + Bank Soal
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {loading ? (
          <div className="col-span-full rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-slate-400">
            Memuat bank soal…
          </div>
        ) : items.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-slate-500">
            Belum ada bank soal. Buat bank soal pertama untuk mulai menulis soal.
          </div>
        ) : (
          items.map((bank) => (
            <div
              key={bank.id}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-300 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
                    {bank.code}
                  </p>
                  <h3 className="mt-1 text-base font-bold text-slate-900">{bank.title}</h3>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  {SCOPE_LABELS[bank.scope] ?? bank.scope}
                </span>
              </div>

              <p className="mt-2 text-sm text-slate-500">
                {bank.subject ? `${bank.subject.code} — ${bank.subject.name}` : "Tanpa mata pelajaran"}
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 px-2 py-2">
                  <p className="text-lg font-bold text-slate-800">{bank._count.questions}</p>
                  <p className="text-[11px] text-slate-400">Soal</p>
                </div>
                <div className="rounded-xl bg-slate-50 px-2 py-2">
                  <p className="text-lg font-bold text-slate-800">{bank._count.examPackages}</p>
                  <p className="text-[11px] text-slate-400">Paket</p>
                </div>
                <div className="rounded-xl bg-slate-50 px-2 py-2">
                  <p className="text-lg font-bold text-slate-800">{bank.isActive ? "Aktif" : "Nonaktif"}</p>
                  <p className="text-[11px] text-slate-400">Status</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                <Link
                  href={`/dashboard/ujian/bank-soal/${bank.id}`}
                  className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  Kelola Soal
                </Link>
                {canManage ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openEdit(bank)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Ubah
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(bank)}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      Hapus
                    </button>
                  </>
                ) : null}
                <span className="ml-auto text-[11px] text-slate-400">{bank.campus?.name ?? "—"}</span>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm">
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

      {modal ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:items-center">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-lg font-bold text-slate-900">
                {modal.mode === "create" ? "Buat Bank Soal" : "Ubah Bank Soal"}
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
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Kode</span>
                <input
                  value={form.code}
                  onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
                  placeholder="BANK-MTK (opsional)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Mata Pelajaran</span>
                <select
                  value={form.subjectId}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, subjectId: event.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                >
                  <option value="">— Tanpa mapel —</option>
                  {subjects.map((subject) => (
                    <option key={subject.value} value={subject.value}>
                      {subject.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm sm:col-span-2">
                <span className="mb-1 block font-medium text-slate-700">Judul Bank Soal *</span>
                <input
                  required
                  value={form.title}
                  onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                  placeholder="Bank Soal Matematika Kelas X"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Cakupan</span>
                <select
                  value={form.scope}
                  onChange={(event) => setForm((prev) => ({ ...prev, scope: event.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                >
                  {scopeOptions.map((scope) => (
                    <option key={scope} value={scope}>
                      {SCOPE_LABELS[scope]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-slate-700">Status</span>
                <select
                  value={form.isActive}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, isActive: event.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                >
                  <option value="true">Aktif</option>
                  <option value="false">Nonaktif</option>
                </select>
              </label>
              {!campusLocked && modal.mode === "create" ? (
                <label className="text-sm sm:col-span-2">
                  <span className="mb-1 block font-medium text-slate-700">Kampus</span>
                  <select
                    value={form.campusId}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, campusId: event.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                  >
                    {(options.campuses ?? []).map((campus) => (
                      <option key={campus.value} value={campus.value}>
                        {campus.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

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
    </div>
  );
}
