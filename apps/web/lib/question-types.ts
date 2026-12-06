export const QUESTION_TYPE_LABELS: Record<string, string> = {
  SINGLE_CHOICE: "Pilihan Ganda",
  MULTI_CHOICE: "PG Kompleks",
  TRUE_FALSE: "Benar / Salah",
  MATCHING: "Menjodohkan",
  SHORT_ANSWER: "Isian Singkat",
  ESSAY: "Uraian",
  FILE_UPLOAD: "Unggah File",
};

export const QUESTION_TYPE_BADGES: Record<string, string> = {
  SINGLE_CHOICE: "bg-sky-50 text-sky-700",
  MULTI_CHOICE: "bg-indigo-50 text-indigo-700",
  TRUE_FALSE: "bg-emerald-50 text-emerald-700",
  MATCHING: "bg-amber-50 text-amber-700",
  SHORT_ANSWER: "bg-fuchsia-50 text-fuchsia-700",
  ESSAY: "bg-rose-50 text-rose-700",
  FILE_UPLOAD: "bg-slate-100 text-slate-600",
};

export const QUESTION_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  REVIEW: "Review",
  PUBLISHED: "Terbit",
  ARCHIVED: "Arsip",
};

export const QUESTION_STATUS_BADGES: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-600",
  REVIEW: "bg-amber-50 text-amber-700",
  PUBLISHED: "bg-emerald-50 text-emerald-700",
  ARCHIVED: "bg-slate-100 text-slate-400",
};

export const PACKAGE_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  READY: "Siap",
  SCHEDULED: "Terjadwal",
  ACTIVE: "Aktif",
  COMPLETED: "Selesai",
  ARCHIVED: "Arsip",
};

export const PACKAGE_STATUS_BADGES: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-600",
  READY: "bg-emerald-50 text-emerald-700",
  SCHEDULED: "bg-sky-50 text-sky-700",
  ACTIVE: "bg-indigo-50 text-indigo-700",
  COMPLETED: "bg-fuchsia-50 text-fuchsia-700",
  ARCHIVED: "bg-slate-100 text-slate-400",
};

export const SCOPE_LABELS: Record<string, string> = {
  PRIVATE: "Pribadi",
  CAMPUS: "Kampus",
  FOUNDATION: "Yayasan",
};

export const DIFFICULTY_LABELS: Record<number, string> = {
  1: "Sangat mudah",
  2: "Mudah",
  3: "Sedang",
  4: "Sulit",
  5: "Sangat sulit",
};

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
