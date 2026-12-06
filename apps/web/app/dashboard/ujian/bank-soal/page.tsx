import { PageHeader } from "@/components/page-header";
import { QuestionBankList } from "@/components/question-bank-list";

export default function QuestionBankPage() {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Bank Soal"
        description="Kelola kumpulan soal per mata pelajaran. Setiap bank mendukung 5 tipe soal inti, impor Excel, dan dipakai untuk merakit paket ujian."
      />
      <QuestionBankList />
    </div>
  );
}
