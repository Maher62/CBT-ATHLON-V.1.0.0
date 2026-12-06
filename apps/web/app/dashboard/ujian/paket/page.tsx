import { ExamPackageManager } from "@/components/exam-package-manager";
import { PageHeader } from "@/components/page-header";

export default function ExamPackagePage() {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Paket Ujian"
        description="Rakit paket dari bank soal, atur durasi, acak soal/opsi, KKTP, dan jumlah percobaan. Paket siap dipakai pada jadwal ujian."
      />
      <ExamPackageManager />
    </div>
  );
}
