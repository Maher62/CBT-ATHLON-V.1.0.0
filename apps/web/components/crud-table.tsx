"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export interface LookupOption {
  value: string;
  label: string;
}

export type FieldType =
  | "text"
  | "email"
  | "number"
  | "date"
  | "textarea"
  | "select"
  | "boolean";

export interface FormField {
  name: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  optionsKey?: string;
  options?: LookupOption[];
  placeholder?: string;
  defaultValue?: string;
  /** Path pembacaan saat edit, jika berbeda dari nama payload. */
  valueKey?: string;
  /** Sembunyikan untuk pengguna yang terkunci ke satu kampus. */
  hideForCampusScope?: boolean;
  /** Hanya tampil saat membuat data baru. */
  hideWhenEdit?: boolean;
  /** Hanya tampil saat mengubah data. */
  hideWhenCreate?: boolean;
  /** Kirim null jika dikosongkan (untuk mengosongkan relasi). */
  nullable?: boolean;
  help?: string;
}

export interface TableColumn {
  key: string;
  label: string;
  optionsKey?: string;
  map?: Record<string, string>;
  type?: "date" | "boolean" | "text";
}

interface CrudTableProps {
  endpoint: string;
  entityLabel: string;
  fields: FormField[];
  columns: TableColumn[];
  emptyHint?: string;
}

type Row = Record<string, any>;

interface SessionInfo {
  campusId: string | null;
  permissions: string[];
}

const PAGE_SIZE = 20;

function getValue(source: Row | null | undefined, path: string): any {
  if (!source) return undefined;
  return path.split(".").reduce<any>((acc, key) => (acc == null ? undefined : acc[key]), source);
}

async function proxyRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/proxy${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (response.status === 401) {
    if (typeof window !== "undefined") window.location.href = "/login";
    throw new Error("Sesi berakhir");
  }

  const json = (await response.json().catch(() => null)) as
    | { data?: T; error?: { message?: string } }
    | null;

  if (!response.ok || !json || json.error) {
    throw new Error(json?.error?.message ?? `Permintaan gagal (${response.status})`);
  }

  return json.data as T;
}

export function CrudTable({
  endpoint,
  entityLabel,
  fields,
  columns,
  emptyHint,
}: CrudTableProps) {
  const [items, setItems] = useState<Row[]>([]);
  const [options, setOptions] = useState<Record<string, LookupOption[]>>({});
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modal, setModal] = useState<null | { mode: "create" | "edit"; record?: Row }>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canManage = Boolean(session?.permissions.includes("master.manage"));
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      if (query) params.set("search", query);
      const result = await proxyRequest<{ items: Row[]; total: number }>(
        `${endpoint}?${params.toString()}`,
      );
      setItems(result.items);
      setTotal(result.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [endpoint, page, query]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [me, opts] = await Promise.all([
          proxyRequest<SessionInfo>("/auth/me"),
          proxyRequest<Record<string, LookupOption[]>>("/master/options"),
        ]);
        if (!cancelled) {
          setSession(me);
          setOptions(opts);
        }
      } catch {
        // Error sesi/opsi akan terlihat saat load data.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleFields = useMemo(() => {
    return fields.filter((field) => {
      if (field.name === "campusId" && session?.campusId) return false;
      if (modal?.mode === "edit" && field.hideWhenEdit) return false;
      if (modal?.mode === "create" && field.hideWhenCreate) return false;
      return true;
    });
  }, [fields, modal, session?.campusId]);

  function resolveOptions(field: FormField): LookupOption[] {
    if (field.options) return field.options;
    if (field.optionsKey) return options[field.optionsKey] ?? [];
    return [];
  }

  function openCreate() {
    const next: Record<string, string> = {};
    for (const field of fields) {
      if (field.name === "campusId" && session?.campusId) continue;
      const fallback =
        field.name === "campusId" ? options.campuses?.[0]?.value : undefined;
      next[field.name] = field.defaultValue ?? fallback ?? "";
    }
    setForm(next);
    setFormError(null);
    setModal({ mode: "create" });
  }

  function openEdit(record: Row) {
    const next: Record<string, string> = {};
    for (const field of fields) {
      const raw = getValue(record, field.valueKey ?? field.name);
      if (field.type === "date" && typeof raw === "string") {
        next[field.name] = raw.slice(0, 10);
      } else if (field.type === "boolean") {
        next[field.name] = String(Boolean(raw));
      } else if (raw === null || raw === undefined) {
        next[field.name] = "";
      } else {
        next[field.name] = String(raw);
      }
    }
    setForm(next);
    setFormError(null);
    setModal({ mode: "edit", record });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal) return;
    setSaving(true);
    setFormError(null);

    try {
      const payload: Record<string, unknown> = {};
      for (const field of visibleFields) {
        const raw = form[field.name] ?? "";
        if (raw === "") {
          if (field.nullable) payload[field.name] = null;
          continue;
        }
        if (field.type === "number") payload[field.name] = Number(raw);
        else if (field.type === "boolean") payload[field.name] = raw === "true";
        else payload[field.name] = raw;
      }

      if (modal.mode === "create") {
        await proxyRequest(endpoint, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setNotice(`${entityLabel} berhasil ditambahkan`);
      } else {
        await proxyRequest(`${endpoint}/${modal.record?.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setNotice(`${entityLabel} berhasil diperbarui`);
      }

      setModal(null);
      setPage(1);
      await load();
      window.setTimeout(() => setNotice(null), 4000);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan data");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(record: Row) {
    if (!window.confirm(`Hapus ${entityLabel.toLowerCase()} ini? Tindakan tidak dapat dibatalkan.`)) {
      return;
    }
    setError(null);
    try {
      await proxyRequest(`${endpoint}/${record.id}`, { method: "DELETE" });
      setNotice(`${entityLabel} berhasil dihapus`);
      if (items.length === 1 && page > 1) setPage((p) => p - 1);
      else await load();
      window.setTimeout(() => setNotice(null), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus data");
    }
  }

  function renderCell(column: TableColumn, record: Row) {
    const value = getValue(record, column.key);
    if (value === null || value === undefined || value === "") {
      return <span className="text-slate-300">—</span>;
    }
    if (column.optionsKey) {
      const option = options[column.optionsKey]?.find((opt) => opt.value === value);
      return <span>{option?.label ?? String(value)}</span>;
    }
    if (column.map) {
      return <span>{column.map[String(value)] ?? String(value)}</span>;
    }
    if (column.type === "date") {
      return (
        <span>
          {new Date(value).toLocaleDateString("id-ID", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          })}
        </span>
      );
    }
    if (column.type === "boolean") {
      return value ? (
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
          Aktif
        </span>
      ) : (
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
          Nonaktif
        </span>
      );
    }
    return <span>{String(value)}</span>;
  }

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
            placeholder={`Cari ${entityLabel.toLowerCase()}…`}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
          />
          <button
            type="submit"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cari
          </button>
        </form>

        <div className="flex items-center gap-2">
          <span className="hidden text-xs text-slate-400 sm:inline">
            {total} data
          </span>
          {canManage ? (
            <button
              type="button"
              onClick={openCreate}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700"
            >
              + Tambah {entityLabel}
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
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  No
                </th>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500"
                  >
                    {column.label}
                  </th>
                ))}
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
                  <td
                    colSpan={columns.length + (canManage ? 2 : 1)}
                    className="px-4 py-10 text-center text-slate-400"
                  >
                    Memuat data…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + (canManage ? 2 : 1)}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    {emptyHint ?? "Belum ada data."}
                  </td>
                </tr>
              ) : (
                items.map((record, index) => (
                  <tr key={record.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-slate-400">
                      {(page - 1) * PAGE_SIZE + index + 1}
                    </td>
                    {columns.map((column) => (
                      <td key={column.key} className="px-4 py-3 text-slate-700">
                        {renderCell(column, record)}
                      </td>
                    ))}
                    {canManage ? (
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(record)}
                            className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(record)}
                            className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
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
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {modal.mode === "create" ? `Tambah ${entityLabel}` : `Ubah ${entityLabel}`}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {modal.mode === "create"
                    ? "Isi data berikut, lalu simpan."
                    : "Perbarui data yang diperlukan."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm text-slate-600 hover:bg-slate-50"
              >
                Tutup
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 grid gap-4 sm:grid-cols-2">
              {visibleFields.map((field) => {
                const value = form[field.name] ?? "";
                const isWide = field.type === "textarea";
                return (
                  <div key={field.name} className={isWide ? "sm:col-span-2" : undefined}>
                    <label
                      htmlFor={`field-${field.name}`}
                      className="mb-1 block text-sm font-medium text-slate-700"
                    >
                      {field.label}
                      {field.required ? <span className="text-red-500"> *</span> : null}
                    </label>

                    {field.type === "textarea" ? (
                      <textarea
                        id={`field-${field.name}`}
                        value={value}
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, [field.name]: event.target.value }))
                        }
                        rows={3}
                        placeholder={field.placeholder}
                        required={field.required}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                      />
                    ) : field.type === "select" || field.type === "boolean" ? (
                      <select
                        id={`field-${field.name}`}
                        value={value}
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, [field.name]: event.target.value }))
                        }
                        required={field.required}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                      >
                        <option value="">
                          {field.type === "boolean" ? "Pilih…" : "— Pilih —"}
                        </option>
                        {field.type === "boolean"
                          ? [
                              { value: "true", label: "Aktif" },
                              { value: "false", label: "Nonaktif" },
                            ].map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))
                          : resolveOptions(field).map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                      </select>
                    ) : (
                      <input
                        id={`field-${field.name}`}
                        type={
                          field.type === "number"
                            ? "number"
                            : field.type === "date"
                              ? "date"
                              : field.type === "email"
                                ? "email"
                                : "text"
                        }
                        value={value}
                        onChange={(event) =>
                          setForm((prev) => ({ ...prev, [field.name]: event.target.value }))
                        }
                        placeholder={field.placeholder}
                        required={field.required}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                      />
                    )}

                    {field.help ? (
                      <p className="mt-1 text-xs text-slate-400">{field.help}</p>
                    ) : null}
                  </div>
                );
              })}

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
