import { QuestionManager } from "@/components/question-manager";

export default async function QuestionBankDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <QuestionManager bankId={id} />;
}
