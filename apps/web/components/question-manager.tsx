"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { proxyRequest, proxyUrl } from "@/lib/client-api";
import {
  DIFFICULTY_LABELS,
  QUESTION_STATUS_BADGES,
  QUESTION_STATUS_LABELS,
  QUESTION_TYPE_BADGES,
  QUESTION_TYPE_LABELS,
} from "@/lib/question-types";

interface OptionRow {
  label?: string;
  content: string;
  isCorrect: boolean;
}

interface MatchRow {
  leftText: string;
  rightText: string;
}

interface QuestionItem {
  id: string;
  type: string;
  status: string;
  stem: string;
  explanation: string | null;
  difficulty: number;
  score: number;
  metadata: Record<string, unknown> | null;
  options: OptionRow[];
  matches: MatchRow[];
  _count: { packageQuestions: number };
  createdAt: string;
}

interface BankInfo {
  id: string;
  code: string;
  title: string;
  subject: { id: string; name: string; code: string } | null;
  campus: { id: string; name: string } | null;
  _count: { questions: number; examPackages: number };
}

interface SessionInfo {
  campusId: string | null;
  permissions: string[];
}

interface ImportResult {
  imported: number;
  failed: number;
  total: number;
  errors: Array<{ row: number; message: string }>;
}

const PAGE_SIZE = 20;

const STATUS_OPTIONS = ["DRAFT", "REVIEW", "PUBLISHED", "ARCHIVED"];
const TYPE_OPTIONS = [
  "SINGLE_CHOICE",
  "MULTI_CHOICE",
  "TRUE_FALSE",
  "MATCHING",
  "SHORT_ANSWER",
  "ESSAY",
];

const LETTERS = "ABCDEFGHIJ";

function defaultForm() {
  return {
    type: "SINGLE_CHOICE",
    stem: "",
    explanation: "",
    difficulty: "3",
    score: "1",
    status: "DRAFT",
    options: [
      { content: "", isCorrect: true },
      { content: "", isCorrect: false },
      { content: "", isCorrect: false },
      { content: "", isCorrect: false },
    ] as OptionRow[],
    matches: [{ leftText: "", rightText: "" }] as MatchRow[],
    answers: "",
  };
}

function answersFromMetadata(metadata: Record<string, unknown> | null): string {
  const raw = metadata?.answers;
  if (Array.isArray(raw)) return raw.map(String).join(" | ");
  if (typeof raw === "string") return raw;
  return "";
}

export function QuestionManager({ bankId }: { bankId: string }) {
  const [bank, setBank] = useState<BankInfo | null>(null);
  const [items, setItems] = useState<QuestionItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editor, setEditor] = useState<null | { mode: "create" | "edit"; record?: QuestionItem }>(null);
  const [form, setForm] = useState(defaultForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState("DRAFT");
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const canManage = Boolean(session?.permissions.includes("question.manage"));
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (query) params.set("search", query);
      if (typeFilter) params.set("type", typeFilter);
      if (statusFilter) params.set("status", statusFilter);
      const result = await proxyRequest<{
        items: QuestionItem[];
        total: number;
        bank: { id: string; title: string };
      }>(`/question-banks/${bankId}/questions?${params.toString()}`);
      setItems(result.items);
      setTotal(result.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat soal");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [bankId, page, query, typeFilter, statusFilter]);

  const loadBank = useCallback(async () => {
    try {
      const result = await proxyRequest<BankInfo>(`/question-banks/${bankId}`);
      setBank(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat bank soal");
    }
  }, [bankId]);

  useEffect(() => {
    void loadBank();
    void load();
  }, [loadBank, load]);

  useEffect(() => {
    let cancelled = false;
    proxyRequest<SessionInfo>("/auth/me")
      .then((me) => {
        if (!cancelled) setSession(me);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const typeBadgeClass = useMemo(
    () => (type: string) => QUESTION_TYPE_BADGES[type] ?? "bg-slate-100 text-slate-600",
    [],
  );

  function flash(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 4000);
  }

  function openCreate() {
    setForm(defaultForm());
    setFormError(null);
    setEditor({ mode: "create" });
  }

  function openEdit(record: QuestionItem) {
    setForm({
      type: record.type,
      stem: record.stem,
      explanation: record.explanation ?? "",
      difficulty: String(record.difficulty),
      score: String(record.score),
      status: record.status,
      options: record.options.length
        ? record.options.map((option) => ({
            content: option.content,
            isCorrect: option.isCorrect,
          }))
        : defaultForm().options,
      matches: record.matches.length
        ? record.matches.map((match) => ({
            leftText: match.leftText,
            rightText: match.rightText,
          }))
        : [{ leftText: "", rightText: "" }],
      answers: answersFromMetadata(record.metadata),
    });
    setFormError(null);
    setEditor({ mode: "edit", record });
  }

  function changeType(next: string) {
    setForm((prev) => {
      let options = prev.options;
      let matches = prev.matches;
      if (next === "TRUE_FALSE") {
        options = [
          { content: "Benar", isCorrect: true },
          { content: "Salah", isCorrect: false },
        ];
      } else if (next === "SINGLE_CHOICE" || next === "MULTI_CHOICE") {
        if (prev.type !== "SINGLE_CHOICE" && prev.type !== "MULTI_CHOICE") {
          options = defaultForm().options;
        }
      }
      if (next === "MATCHING" && prev.type !== "MATCHING") {
        matches = [
          { leftText: "", rightText: "" },
          { leftText: "", rightText: "" },
        ];
      }
      return { ...prev, type: next, options, matches };
    });
  }

  function setOption(index: number, patch: Partial<OptionRow>) {
    setForm((prev) => ({
      ...prev,
      options: prev.options.map((option, i) => (i === index ? { ...option, ...patch } : option)),
    }));
  }

  function markCorrect(index: number) {
    setForm((prev) => ({
      ...prev,
      options: prev.options.map((option, i) => ({
        ...option,
        isCorrect:
          prev.type === "MULTI_CHOICE" ? (i === index ? !option.isCorrect : option.isCorrect) : i === index,
      })),
    }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    setSaving(true);
    setFormError(null);

    try {
      const payload: Record<string, unknown> = {
        type: form.type,
        stem: form.stem.trim(),
        explanation: form.explanation.trim() || null,
        difficulty: Number(form.difficulty),
        score: Number(form.score),
        status: form.status,
      };

      if (["SINGLE_CHOICE", "MULTI_CHOICE", "TRUE_FALSE"].includes(form.type)) {
        payload.options = form.options
          .filter((option) => option.content.trim())
          .map((option, index) => ({
            label: LETTERS[index],
            content: option.content.trim(),
            isCorrect: option.isCorrect,
          }));
      }
      if (form.type === "MATCHING") {
        payload.matches = form.matches
          .filter((match) => match.leftText.trim() && match.rightText.trim())
          .map((match) => ({
            leftText: match.leftText.trim(),
            rightText: match.rightText.trim(),
          }));
      }
      if (form.type === "SHORT_ANSWER") {
        payload.metadata = {
          answers: form.answers
            .split(/[|,\n]/)
            .map((answer) => answer.trim())
            .filter(Boolean),
        };
      }

      if (editor.mode === "create") {
        await proxyRequest(`/question-banks/${bankId}/questions`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        flash("Soal berhasil ditambahkan");
      } else {
        await proxyRequest(`/question-banks/${bankId}/questions/${editor.record?.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        flash("Soal berhasil diperbarui");
      }
      setEditor(null);
      setPage(1);
      await Promise.all([load(), loadBank()]);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan soal");
    } finally {
      setSaving(false);
    }
  }

  async function remove(record: QuestionItem) {
    if (!window.confirm("Hapus soal ini? Soal yang dipakai paket ujian tidak dapat dihapus.")) {
      return;
    }
    setError(null);
    try {
      await proxyRequest(`/question-banks/${bankId}/questions/${record.id}`, {
        method: "DELETE",
      });
      flash("Soal berhasil dihapus");
      await Promise.all([load(), loadBank()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus soal");
    }
  }

  async function importFile(file: File) {
    setImporting(true);
    setImportResult(null);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("status", importStatus);
      const result = await proxyRequest<ImportResult>(
        `/question-banks/${bankId}/questions/import`,
        { method: "POST", body },
      );
      setImportResult(result);
      flash(`${result.imported} soal berhasil diimpor`);
      setPage(1);
      await Promise.all([load(), loadBank()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengimpor soal");
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const isTrueFalse = form.type === "TRUE_FALSE";
  const isChoice = ["SINGLE_CHOICE", "MULTI_CHOICE", "TRUE_FALSE"].includes(form.type);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2">
        <Link
          href="/dashboard/ujian/bank-soal"
          className="text-sm font-medium text-brand-600 hover:text-brand-700"
        >
          ← Kembali ke daftar bank soal
        </Link>
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
              {bank?.code ?? "Bank Soal"}
            </p>
            <h1 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
              {bank?.title ?? "Memuat…"}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {bank?.subject ? `${bank.subject.code} — ${bank.subject.name}` : "Tanpa mata pelajaran"}
              {bank?.campus ? ` · ${bank.campus.name}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="rounded-xl bg-slate-50 px-3 py-2 text-center">
              <p className="text-lg font-bold text-slate-800">{bank?._count.questions ?? total}</p>
              <p className="text-[11px] text-slate-400">Soal</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2 text-center">
              <p className="text-lg font-bold text-slate-800">{bank?._count.examPackages ?? 0}</p>
              <p className="text-[11px] text-slate-400">Paket</p>
            </div>
          </div>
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

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm xl:flex-row xl:items-center xl:justify-between">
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
              placeholder="Cari pertanyaan…"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100 sm:w-60"
            />
            <button
              type="submit"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cari
            </button>
          </form>
          <select
            value={typeFilter}
            onChange={(event) => {
              setPage(1);
              setTypeFilter(event.target.value);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
          >
            <option value="">Semua tipe</option>
            {TYPE_OPTIONS.map((type) => (
              <option key={type} value={type}>
                {QUESTION_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(event) => {
              setPage(1);
              setStatusFilter(event.target.value);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
          >
            <option value="">Semua status</option>
            {STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {QUESTION_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>

        {canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={importStatus}
              onChange={(event) => setImportStatus(event.target.value)}
              title="Status soal hasil impor"
              className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs outline-none focus:border-brand-500"
            >
              <option value="DRAFT">Impor sebagai Draft</option>
              <option value="PUBLISHED">Impor sebagai Terbit</option>
            </select>
            <a
              href={proxyUrl(`/question-banks/${bankId}/questions/import/template`)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Template Excel
            </a>
            <label className="cursor-pointer rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
              {importing ? "Mengimpor…" : "Impor Excel"}
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls"
                className="sr-only"
                disabled={importing}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void importFile(file);
                }}
              />
            </label>
            <button
              type="button"
              onClick={openCreate}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              + Tambah Soal
            </button>
          </div>
        ) : null}
      </div>

      {importResult ? (
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-slate-800">
              Hasil impor: {importResult.imported} berhasil, {importResult.failed} gagal dari{" "}
              {importResult.total} baris
            </p>
            <button
              type="button"
              onClick={() => setImportResult(null)}
              className="text-xs text-slate-500 hover:text-slate-700"
            >
              Tutup
            </button>
          </div>
          {importResult.errors.length > 0 ? (
            <ul className="max-h-40 space-y-1 overflow-y-auto rounded-xl bg-red-50 p-3 text-xs text-red-700">
              {importResult.errors.map((item) => (
                <li key={`${item.row}-${item.message}`}>
                  Baris {item.row}: {item.message}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-emerald-600">Semua baris berhasil diimpor tanpa error.</p>
          )}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr>
                {["No", "Tipe", "Pertanyaan", "Kesulitan", "Skor", "Status", "Dipakai"].map(
                  (heading) => (
                    <th
                      key={heading}
                      className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500"
                    >
                      {heading}
                    </th>
                  ),
                )}
                {canManage ? (
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Aksi
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={canManage ? 8 : 7} className="px-4 py-10 text-center text-slate-400">
                    Memuat soal…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 8 : 7} className="px-4 py-10 text-center text-slate-500">
                    Belum ada soal pada bank ini. Tambahkan soal atau impor dari Excel.
                  </td>
                </tr>
              ) : (
                items.map((question, index) => (
                  <tr key={question.id} className="align-top hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-slate-400">
                      {(page - 1) * PAGE_SIZE + index + 1}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${typeBadgeClass(question.type)}`}
                      >
                        {QUESTION_TYPE_LABELS[question.type] ?? question.type}
                      </span>
                    </td>
                    <td className="max-w-md px-4 py-3 text-slate-700">
                      <p className="line-clamp-2">{question.stem}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                      {DIFFICULTY_LABELS[question.difficulty] ?? question.difficulty}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{question.score}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${QUESTION_STATUS_BADGES[question.status] ?? "bg-slate-100 text-slate-600"}`}
                      >
                        {QUESTION_STATUS_LABELS[question.status] ?? question.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {question._count.packageQuestions} paket
                    </td>
                    {canManage ? (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(question)}
                            className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            onClick={() => remove(question)}
                            disabled={question._count.packageQuestions > 0}
                            title={
                              question._count.packageQuestions > 0
                                ? "Soal masih dipakai paket ujian"
                                : "Hapus soal"
                            }
                            className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm">
          <span className="text-slate-500">
            Halaman {page} dari {totalPages} · {total} soal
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

      {editor ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4">
          <div className="my-6 w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editor.mode === "create" ? "Tambah Soal" : "Ubah Soal"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Kunci jawaban tidak pernah dikirim ke sisi siswa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm text-slate-600 hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>

            <form onSubmit={submit} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Tipe Soal *</span>
                  <select
                    value={form.type}
                    onChange={(event) => changeType(event.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                  >
                    {TYPE_OPTIONS.map((type) => (
                      <option key={type} value={type}>
                        {QUESTION_TYPE_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Kesulitan</span>
                  <select
                    value={form.difficulty}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, difficulty: event.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
                  >
                    {[1, 2, 3, 4, 5].map((level) => (
                      <option key={level} value={level}>
                        {level} — {DIFFICULTY_LABELS[level]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-slate-700">Skor</span>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={form.score}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, score: event.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                  />
                </label>
              </div>

              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Pertanyaan *</span>
                <textarea
                  required
                  rows={4}
                  value={form.stem}
                  onChange={(event) => setForm((prev) => ({ ...prev, stem: event.target.value }))}
                  placeholder="Tulis pertanyaan. Dukungan LaTeX mis. $x^2 + 1$."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                />
              </label>

              {isChoice ? (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-700">Opsi Jawaban & Kunci</p>
                    {!isTrueFalse ? (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            options: [...prev.options, { content: "", isCorrect: false }],
                          }))
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white"
                      >
                        + Opsi
                      </button>
                    ) : null}
                  </div>

                  {form.options.map((option, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <input
                        type={form.type === "MULTI_CHOICE" ? "checkbox" : "radio"}
                        name="correct-answer"
                        checked={option.isCorrect}
                        onChange={() => markCorrect(index)}
                        className="h-4 w-4 accent-brand-600"
                        title="Tandai kunci jawaban"
                      />
                      <span className="w-6 text-xs font-bold text-slate-500">
                        {LETTERS[index]}
                      </span>
                      <input
                        value={option.content}
                        readOnly={isTrueFalse}
                        onChange={(event) => setOption(index, { content: event.target.value })}
                        placeholder={`Opsi ${LETTERS[index]}`}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-500"
                      />
                      {!isTrueFalse && form.options.length > 2 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              options: prev.options.filter((_, i) => i !== index),
                            }))
                          }
                          className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                        >
                          ×
                        </button>
                      ) : null}
                    </div>
                  ))}
                  <p className="text-xs text-slate-400">
                    {form.type === "MULTI_CHOICE"
                      ? "Centang semua jawaban benar."
                      : "Pilih satu kunci jawaban benar."}
                  </p>
                </div>
              ) : null}

              {form.type === "MATCHING" ? (
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-slate-700">Pasangan Menjodohkan</p>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          matches: [...prev.matches, { leftText: "", rightText: "" }],
                        }))
                      }
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white"
                    >
                      + Pasangan
                    </button>
                  </div>
                  {form.matches.map((match, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <input
                        value={match.leftText}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            matches: prev.matches.map((row, i) =>
                              i === index ? { ...row, leftText: event.target.value } : row,
                            ),
                          }))
                        }
                        placeholder={`Kiri ${index + 1}`}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-500"
                      />
                      <span className="text-slate-400">↔</span>
                      <input
                        value={match.rightText}
                        onChange={(event) =>
                          setForm((prev) => ({
                            ...prev,
                            matches: prev.matches.map((row, i) =>
                              i === index ? { ...row, rightText: event.target.value } : row,
                            ),
                          }))
                        }
                        placeholder={`Kanan ${index + 1}`}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-500"
                      />
                      {form.matches.length > 2 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              matches: prev.matches.filter((_, i) => i !== index),
                            }))
                          }
                          className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                        >
                          ×
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}

              {form.type === "SHORT_ANSWER" ? (
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-slate-700">
                    Kunci Jawaban (pisahkan dengan | untuk alternatif)
                  </span>
                  <input
                    value={form.answers}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, answers: event.target.value }))
                    }
                    placeholder="144 | seratus empat puluh empat"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                  />
                </label>
              ) : null}

              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Pembahasan</span>
                <textarea
                  rows={2}
                  value={form.explanation}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, explanation: event.target.value }))
                  }
                  placeholder="Opsional, tampil saat review hasil."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                />
              </label>

              <label className="block text-sm sm:w-56">
                <span className="mb-1 block font-medium text-slate-700">Status</span>
                <select
                  value={form.status}
                  onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
                >
                  {STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {QUESTION_STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </label>

              {formError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {formError}
                </div>
              ) : null}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setEditor(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {saving ? "Menyimpan…" : "Simpan Soal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
