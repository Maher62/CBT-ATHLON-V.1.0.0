import type { FormField, TableColumn } from "@/components/crud-table";

export interface ResourceConfig {
  title: string;
  description: string;
  endpoint: string;
  entityLabel: string;
  fields: FormField[];
  columns: TableColumn[];
  emptyHint?: string;
}

const campusField: FormField = {
  name: "campusId",
  label: "Kampus",
  type: "select",
  optionsKey: "campuses",
  hideForCampusScope: true,
  hideWhenEdit: true,
  help: "Kosongkan untuk memakai kampus pertama bila Anda admin yayasan.",
};

const campusColumn: TableColumn = { key: "campus.name", label: "Kampus" };

const activeField: FormField = {
  name: "isActive",
  label: "Status",
  type: "boolean",
  defaultValue: "true",
};

const GENDER_OPTIONS = [
  { value: "MALE", label: "Laki-laki" },
  { value: "FEMALE", label: "Perempuan" },
];

const STUDENT_STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Aktif" },
  { value: "GRADUATED", label: "Lulus" },
  { value: "TRANSFERRED", label: "Pindah" },
  { value: "DROPPED", label: "Keluar" },
];

export const ACADEMIC_YEARS: ResourceConfig = {
  title: "Tahun Pelajaran",
  description:
    "Kelola tahun pelajaran dan semester. Satu tahun pelajaran dapat ditandai aktif; semester Ganjil/Genap dibuat otomatis.",
  endpoint: "/master/academic-years",
  entityLabel: "Tahun Pelajaran",
  fields: [
    { name: "name", label: "Nama", required: true, placeholder: "2026/2027" },
    { name: "startDate", label: "Tanggal Mulai", type: "date", required: true },
    { name: "endDate", label: "Tanggal Selesai", type: "date", required: true },
    { ...activeField, label: "Jadikan Aktif" },
    campusField,
  ],
  columns: [
    { key: "name", label: "Nama" },
    { key: "startDate", label: "Mulai", type: "date" },
    { key: "endDate", label: "Selesai", type: "date" },
    { key: "isActive", label: "Status", type: "boolean" },
    { key: "_count.classSubjects", label: "Relasi Mapel" },
    campusColumn,
  ],
  emptyHint: "Belum ada tahun pelajaran. Tambahkan tahun pelajaran pertama.",
};

export const DEPARTMENTS: ResourceConfig = {
  title: "Jurusan",
  description: "Daftar jurusan/program keahlian yang tersedia di kampus.",
  endpoint: "/master/departments",
  entityLabel: "Jurusan",
  fields: [
    { name: "code", label: "Kode", required: true, placeholder: "IPA" },
    { name: "name", label: "Nama Jurusan", required: true, placeholder: "Ilmu Pengetahuan Alam" },
    { name: "description", label: "Deskripsi", type: "textarea" },
    { ...activeField, label: "Status" },
    campusField,
  ],
  columns: [
    { key: "code", label: "Kode" },
    { key: "name", label: "Nama" },
    { key: "description", label: "Deskripsi" },
    { key: "_count.students", label: "Siswa" },
    { key: "isActive", label: "Status", type: "boolean" },
    campusColumn,
  ],
  emptyHint: "Belum ada jurusan.",
};

export const SUBJECTS: ResourceConfig = {
  title: "Mata Pelajaran",
  description: "Master mata pelajaran per kampus, dipakai bank soal dan jadwal ujian.",
  endpoint: "/master/subjects",
  entityLabel: "Mata Pelajaran",
  fields: [
    { name: "code", label: "Kode", required: true, placeholder: "MTK" },
    { name: "name", label: "Nama Mapel", required: true, placeholder: "Matematika" },
    { name: "category", label: "Kategori", placeholder: "Wajib / Peminatan" },
    campusField,
  ],
  columns: [
    { key: "code", label: "Kode" },
    { key: "name", label: "Nama" },
    { key: "category", label: "Kategori" },
    { key: "_count.classSubjects", label: "Kelas" },
    { key: "_count.questionBanks", label: "Bank Soal" },
    campusColumn,
  ],
  emptyHint: "Belum ada mata pelajaran.",
};

export const CLASSES: ResourceConfig = {
  title: "Kelas / Rombel",
  description: "Kelola rombongan belajar, tingkat, dan wali kelas.",
  endpoint: "/master/classes",
  entityLabel: "Kelas",
  fields: [
    { name: "name", label: "Nama Kelas", required: true, placeholder: "X-1" },
    { name: "level", label: "Tingkat", type: "number", required: true, placeholder: "10" },
    {
      name: "homeroomTeacherId",
      label: "Wali Kelas",
      type: "select",
      optionsKey: "teachers",
      nullable: true,
    },
    campusField,
  ],
  columns: [
    { key: "name", label: "Kelas" },
    { key: "level", label: "Tingkat" },
    { key: "homeroomTeacher.user.fullName", label: "Wali Kelas" },
    { key: "_count.students", label: "Siswa" },
    campusColumn,
  ],
  emptyHint: "Belum ada kelas.",
};

export const TEACHERS: ResourceConfig = {
  title: "Guru",
  description:
    "Data guru sekaligus akun login. Akun baru otomatis mendapat role Guru pada kampus terkait.",
  endpoint: "/master/teachers",
  entityLabel: "Guru",
  fields: [
    { name: "fullName", label: "Nama Lengkap", required: true, valueKey: "user.fullName" },
    {
      name: "email",
      label: "Email",
      type: "email",
      required: true,
      valueKey: "user.email",
    },
    { name: "username", label: "Username", valueKey: "user.username" },
    {
      name: "password",
      label: "Password Awal",
      type: "text",
      hideWhenEdit: true,
      placeholder: "Kosongkan untuk default Guru123!",
      help: "Hanya dipakai saat membuat akun baru.",
    },
    { name: "nip", label: "NIP", nullable: true },
    { name: "phone", label: "No. HP", nullable: true },
    campusField,
  ],
  columns: [
    { key: "user.fullName", label: "Nama" },
    { key: "user.email", label: "Email" },
    { key: "nip", label: "NIP" },
    { key: "phone", label: "No. HP" },
    { key: "_count.classSubjects", label: "Mapel" },
    { key: "_count.homeroomClasses", label: "Wali" },
    campusColumn,
  ],
  emptyHint: "Belum ada guru.",
};

export const STUDENTS: ResourceConfig = {
  title: "Siswa",
  description:
    "Data siswa dapat dibuat dengan atau tanpa akun login. Email bersifat opsional; jika diisi, akun siswa otomatis dibuat.",
  endpoint: "/master/students",
  entityLabel: "Siswa",
  fields: [
    { name: "fullName", label: "Nama Lengkap", required: true },
    { name: "nis", label: "NIS", required: true, hideWhenEdit: true },
    { name: "nisn", label: "NISN", nullable: true },
    { name: "email", label: "Email (opsional)", type: "email", valueKey: "user.email" },
    { name: "username", label: "Username", valueKey: "user.username" },
    {
      name: "password",
      label: "Password Awal",
      hideWhenEdit: true,
      placeholder: "Kosongkan untuk default Siswa123!",
    },
    { name: "classId", label: "Kelas", type: "select", optionsKey: "classes", nullable: true },
    {
      name: "departmentId",
      label: "Jurusan",
      type: "select",
      optionsKey: "departments",
      nullable: true,
    },
    { name: "gender", label: "Jenis Kelamin", type: "select", options: GENDER_OPTIONS, nullable: true },
    { name: "birthDate", label: "Tanggal Lahir", type: "date", nullable: true },
    { name: "phone", label: "No. HP", nullable: true },
    { name: "address", label: "Alamat", type: "textarea", nullable: true },
    {
      name: "status",
      label: "Status Siswa",
      type: "select",
      options: STUDENT_STATUS_OPTIONS,
      hideWhenCreate: true,
    },
    campusField,
  ],
  columns: [
    { key: "fullName", label: "Nama" },
    { key: "nis", label: "NIS" },
    { key: "class.name", label: "Kelas" },
    { key: "department.name", label: "Jurusan" },
    {
      key: "gender",
      label: "L/P",
      map: { MALE: "L", FEMALE: "P" },
    },
    { key: "user.email", label: "Akun" },
    {
      key: "status",
      label: "Status",
      map: {
        ACTIVE: "Aktif",
        GRADUATED: "Lulus",
        TRANSFERRED: "Pindah",
        DROPPED: "Keluar",
      },
    },
    campusColumn,
  ],
  emptyHint: "Belum ada siswa.",
};

export const EXTRACURRICULARS: ResourceConfig = {
  title: "Ekstrakurikuler",
  description: "Kegiatan ekstrakurikuler, pembina, dan status keaktifannya.",
  endpoint: "/master/extracurriculars",
  entityLabel: "Ekstrakurikuler",
  fields: [
    { name: "name", label: "Nama Kegiatan", required: true, placeholder: "Pramuka" },
    { name: "coach", label: "Pembina", nullable: true },
    { name: "description", label: "Deskripsi", type: "textarea", nullable: true },
    { ...activeField, label: "Status" },
    campusField,
  ],
  columns: [
    { key: "name", label: "Nama" },
    { key: "coach", label: "Pembina" },
    { key: "description", label: "Deskripsi" },
    { key: "isActive", label: "Status", type: "boolean" },
    campusColumn,
  ],
  emptyHint: "Belum ada ekstrakurikuler.",
};
