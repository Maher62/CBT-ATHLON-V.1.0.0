import { BadRequestException } from "@nestjs/common";
import { QuestionType } from "@prisma/client";

export interface OptionInput {
  label?: string;
  content: string;
  isCorrect?: boolean;
  sortOrder?: number;
}

export interface MatchInput {
  leftText: string;
  rightText: string;
  sortOrder?: number;
}

export interface MediaInput {
  kind: "IMAGE" | "AUDIO" | "VIDEO" | "FILE";
  url: string;
  alt?: string;
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * Menerima tipe soal dari form/Excel dalam berbagai penulisan
 * (PG, PG_KOMPLEKS, BENAR_SALAH, ...) lalu memetakan ke enum Prisma.
 */
export function normalizeQuestionType(input: unknown): QuestionType {
  const key = String(input ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s./-]+/g, "_");
  const aliases: Record<string, QuestionType> = {
    PG: QuestionType.SINGLE_CHOICE,
    PILIHAN_GANDA: QuestionType.SINGLE_CHOICE,
    SINGLE_CHOICE: QuestionType.SINGLE_CHOICE,
    PG_KOMPLEKS: QuestionType.MULTI_CHOICE,
    PILIHAN_GANDA_KOMPLEKS: QuestionType.MULTI_CHOICE,
    MULTI_CHOICE: QuestionType.MULTI_CHOICE,
    BENAR_SALAH: QuestionType.TRUE_FALSE,
    TRUE_FALSE: QuestionType.TRUE_FALSE,
    MENJODOHKAN: QuestionType.MATCHING,
    MATCHING: QuestionType.MATCHING,
    ISIAN: QuestionType.SHORT_ANSWER,
    ISIAN_SINGKAT: QuestionType.SHORT_ANSWER,
    SHORT_ANSWER: QuestionType.SHORT_ANSWER,
    URAIAN: QuestionType.ESSAY,
    ESAI: QuestionType.ESSAY,
    ESSAY: QuestionType.ESSAY,
    FILE_UPLOAD: QuestionType.FILE_UPLOAD,
  };

  const type = aliases[key];
  if (!type) {
    throw new BadRequestException(
      `Tipe soal tidak dikenal: "${String(input ?? "")}". Gunakan PG, PG_KOMPLEKS, BENAR_SALAH, MENJODOHKAN, ISIAN, atau URAIAN.`,
    );
  }
  return type;
}

export function readAnswers(metadata?: Record<string, unknown> | null): string[] {
  const raw = metadata?.answers;
  if (Array.isArray(raw)) {
    return raw.map((value) => String(value).trim()).filter(Boolean);
  }
  if (typeof raw === "string") {
    return raw
      .split("|")
      .map((value) => value.trim())
      .filter(Boolean);
  }
  return [];
}

export function normalizeOptions(
  options: OptionInput[] | undefined,
  type: QuestionType,
): Array<{ label: string; content: string; isCorrect: boolean; sortOrder: number }> {
  const cleaned = (options ?? []).filter((option) => String(option.content ?? "").trim());

  if (type === QuestionType.TRUE_FALSE) {
    return cleaned.slice(0, 2).map((option, index) => ({
      label: index === 0 ? "B" : "S",
      content: String(option.content).trim(),
      isCorrect: Boolean(option.isCorrect),
      sortOrder: index,
    }));
  }

  return cleaned.map((option, index) => ({
    label: LETTERS[index] ?? String(index + 1),
    content: String(option.content).trim(),
    isCorrect: Boolean(option.isCorrect),
    sortOrder: index,
  }));
}

export function normalizeMatches(
  matches: MatchInput[] | undefined,
): Array<{ leftText: string; rightText: string; sortOrder: number }> {
  return (matches ?? [])
    .filter((match) => String(match.leftText ?? "").trim() && String(match.rightText ?? "").trim())
    .map((match, index) => ({
      leftText: String(match.leftText).trim(),
      rightText: String(match.rightText).trim(),
      sortOrder: index,
    }));
}

/**
 * Aturan validasi per tipe soal, dipakai bersama oleh endpoint CRUD dan import.
 */
export function validateQuestion(input: {
  type: QuestionType;
  stem: string;
  options?: OptionInput[];
  matches?: MatchInput[];
  metadata?: Record<string, unknown> | null;
}): void {
  if (!String(input.stem ?? "").trim()) {
    throw new BadRequestException("Pertanyaan wajib diisi");
  }

  const options = normalizeOptions(input.options, input.type);
  const matches = normalizeMatches(input.matches);

  switch (input.type) {
    case QuestionType.SINGLE_CHOICE:
      if (options.length < 2) {
        throw new BadRequestException("Soal pilihan ganda minimal memiliki 2 opsi jawaban");
      }
      if (options.filter((option) => option.isCorrect).length !== 1) {
        throw new BadRequestException("Soal pilihan ganda wajib memiliki tepat satu kunci jawaban");
      }
      break;

    case QuestionType.MULTI_CHOICE:
      if (options.length < 2) {
        throw new BadRequestException("Soal pilihan ganda kompleks minimal memiliki 2 opsi jawaban");
      }
      if (!options.some((option) => option.isCorrect)) {
        throw new BadRequestException("Soal pilihan ganda kompleks minimal memiliki satu kunci jawaban");
      }
      break;

    case QuestionType.TRUE_FALSE:
      if (options.length !== 2) {
        throw new BadRequestException("Soal benar/salah wajib memiliki tepat dua opsi (Benar & Salah)");
      }
      if (options.filter((option) => option.isCorrect).length !== 1) {
        throw new BadRequestException("Soal benar/salah wajib memiliki tepat satu kunci jawaban");
      }
      break;

    case QuestionType.MATCHING: {
      if (matches.length < 2) {
        throw new BadRequestException("Soal menjodohkan minimal memiliki 2 pasangan");
      }
      const lefts = matches.map((match) => match.leftText.toLowerCase());
      if (new Set(lefts).size !== lefts.length) {
        throw new BadRequestException("Pernyataan kiri pada soal menjodohkan tidak boleh duplikat");
      }
      break;
    }

    case QuestionType.SHORT_ANSWER:
      if (readAnswers(input.metadata).length === 0) {
        throw new BadRequestException("Soal isian singkat minimal memiliki satu kunci jawaban");
      }
      break;

    case QuestionType.ESSAY:
    case QuestionType.FILE_UPLOAD:
      break;

    default:
      break;
  }
}
