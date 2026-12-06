export interface MenuItem {
  label: string;
  href: string;
}

export interface MenuGroup {
  title: string;
  items: MenuItem[];
}

export const MENU_GROUPS: MenuGroup[] = [
  {
    title: "Utama",
    items: [{ label: "Dashboard", href: "/dashboard" }],
  },
  {
    title: "Data Umum",
    items: [
      { label: "Tahun Pelajaran", href: "/dashboard/data-umum/tahun-pelajaran" },
      { label: "Mata Pelajaran", href: "/dashboard/data-umum/mata-pelajaran" },
      { label: "Jurusan", href: "/dashboard/data-umum/jurusan" },
      { label: "Siswa", href: "/dashboard/data-umum/siswa" },
      { label: "Kelas / Rombel", href: "/dashboard/data-umum/kelas" },
      { label: "Ekstrakurikuler", href: "/dashboard/data-umum/ekstrakurikuler" },
      { label: "Guru", href: "/dashboard/data-umum/guru" },
    ],
  },
  {
    title: "E-Learning",
    items: [
      { label: "Jadwal Pelajaran", href: "/dashboard/e-learning/jadwal" },
      { label: "Materi", href: "/dashboard/e-learning/materi" },
      { label: "Tugas", href: "/dashboard/e-learning/tugas" },
      { label: "Nilai Harian", href: "/dashboard/e-learning/nilai-harian" },
      { label: "Kehadiran", href: "/dashboard/e-learning/kehadiran" },
    ],
  },
  {
    title: "Data Ujian",
    items: [
      { label: "Jenis Ujian", href: "/dashboard/ujian/jenis" },
      { label: "Sesi", href: "/dashboard/ujian/sesi" },
      { label: "Ruang", href: "/dashboard/ujian/ruang" },
      { label: "Atur Ruang / Sesi", href: "/dashboard/ujian/atur-ruang" },
      { label: "Nomor Peserta", href: "/dashboard/ujian/nomor-peserta" },
      { label: "Bank Soal", href: "/dashboard/ujian/bank-soal" },
      { label: "Paket Ujian", href: "/dashboard/ujian/paket" },
      { label: "Jadwal Ujian", href: "/dashboard/ujian/jadwal" },
      { label: "Alokasi Waktu", href: "/dashboard/ujian/alokasi-waktu" },
      { label: "Pengawas", href: "/dashboard/ujian/pengawas" },
      { label: "Token", href: "/dashboard/ujian/token" },
    ],
  },
  {
    title: "Pelaksanaan",
    items: [
      { label: "Rekap Nilai", href: "/dashboard/pelaksanaan/rekap-nilai" },
      { label: "Cetak", href: "/dashboard/pelaksanaan/cetak" },
      { label: "Status Siswa", href: "/dashboard/pelaksanaan/status-siswa" },
      { label: "Hasil Ujian", href: "/dashboard/pelaksanaan/hasil-ujian" },
      { label: "Analisis Soal", href: "/dashboard/pelaksanaan/analisis-soal" },
    ],
  },
  {
    title: "Rapor",
    items: [
      { label: "Setting Rapor", href: "/dashboard/rapor/setting" },
      { label: "Kumpulan Nilai", href: "/dashboard/rapor/kumpulan-nilai" },
      { label: "Buku Induk", href: "/dashboard/rapor/buku-induk" },
      { label: "Alumni", href: "/dashboard/rapor/alumni" },
    ],
  },
  {
    title: "Pengaturan",
    items: [
      { label: "Profil Sekolah", href: "/dashboard/pengaturan/profil" },
      { label: "User Management", href: "/dashboard/pengaturan/users" },
      { label: "Audit Log", href: "/dashboard/pengaturan/audit" },
      { label: "Backup & Restore", href: "/dashboard/pengaturan/backup" },
    ],
  },
];

export function titleFromSlug(slug: string[]): string {
  const last = slug[slug.length - 1] ?? "Modul";
  return last
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
