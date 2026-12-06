import { BadRequestException, NotFoundException, Injectable } from "@nestjs/common";
import { Prisma, QuestionStatus, QuestionType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../common/types";
import {
  MatchInput,
  MediaInput,
  OptionInput,
  normalizeMatches,
  normalizeOptions,
  validateQuestion,
} from "./question.validation";

export interface QuestionPayload {
  type: QuestionType;
  stem: string;
  explanation?: string | null;
  difficulty?: number;
  score?: number;
  status?: QuestionStatus;
  metadata?: Record<string, unknown> | null;
  options?: OptionInput[];
  matches?: MatchInput[];
  media?: MediaInput[];
}

const questionInclude = {
  options: { orderBy: { sortOrder: "asc" as const } },
  matches: { orderBy: { sortOrder: "asc" as const } },
  media: true,
  _count: { select: { packageQuestions: true } },
};

@Injectable()
export class QuestionBankService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Bank soal dapat diakses pemilik kampus, atau semua kampus pada yayasan
   * yang sama bila bank ditandai FOUNDATION.
   */
  bankScope(
    user: AuthenticatedUser,
    requestedCampusId?: string | null,
  ): Prisma.QuestionBankWhereInput {
    if (user.campusId) {
      return {
        OR: [
          { campusId: user.campusId },
          { scope: "FOUNDATION", campus: { foundationId: user.foundationId } },
        ],
      };
    }
    return {
      campus: { foundationId: user.foundationId },
      ...(requestedCampusId ? { campusId: requestedCampusId } : {}),
    };
  }

  async getBank(user: AuthenticatedUser, bankId: string) {
    const bank = await this.prisma.questionBank.findFirst({
      where: { id: bankId, ...this.bankScope(user) },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        campus: { select: { id: true, name: true } },
        _count: { select: { questions: true, examPackages: true } },
      },
    });
    if (!bank) throw new NotFoundException("Bank soal tidak ditemukan");
    return bank;
  }

  async createQuestion(bankId: string, payload: QuestionPayload) {
    validateQuestion(payload);

    const created = await this.prisma.question.create({
      data: {
        bankId,
        type: payload.type,
        status: payload.status ?? QuestionStatus.DRAFT,
        stem: payload.stem.trim(),
        explanation: payload.explanation ?? null,
        difficulty: this.clamp(payload.difficulty ?? 3, 1, 5),
        score: payload.score !== undefined ? Math.max(0, payload.score) : 1,
        metadata: (payload.metadata ?? {}) as Prisma.InputJsonValue,
        options: this.buildOptions(payload),
        matches: {
          create: normalizeMatches(payload.matches),
        },
        media: {
          create: (payload.media ?? []).map((item) => ({
            kind: item.kind,
            url: item.url,
            alt: item.alt ?? null,
          })),
        },
      },
      include: questionInclude,
    });

    return created;
  }

  async updateQuestion(bankId: string, questionId: string, payload: Partial<QuestionPayload>) {
    const existing = await this.prisma.question.findFirst({
      where: { id: questionId, bankId },
    });
    if (!existing) throw new NotFoundException("Soal tidak ditemukan");

    const type = payload.type ?? existing.type;
    const merged: QuestionPayload = {
      type,
      stem: payload.stem ?? existing.stem,
      explanation:
        payload.explanation !== undefined ? payload.explanation : existing.explanation,
      difficulty: payload.difficulty ?? existing.difficulty,
      score: payload.score ?? existing.score,
      status: payload.status ?? existing.status,
      metadata: (payload.metadata ?? existing.metadata) as Record<string, unknown>,
      options: payload.options,
      matches: payload.matches,
      media: payload.media,
    };

    // Jika tipe berubah tetapi opsi tidak dikirim ulang, ambil opsi lama
    // agar validasi tetap memeriksa isi yang sebenarnya.
    if (!payload.options) {
      merged.options = await this.prisma.questionOption.findMany({
        where: { questionId },
        orderBy: { sortOrder: "asc" },
      });
    }
    if (!payload.matches) {
      merged.matches = await this.prisma.questionMatch.findMany({
        where: { questionId },
        orderBy: { sortOrder: "asc" },
      });
    }

    validateQuestion(merged);

    const updated = await this.prisma.$transaction(async (tx) => {
      if (payload.options) {
        await tx.questionOption.deleteMany({ where: { questionId } });
      }
      if (payload.matches) {
        await tx.questionMatch.deleteMany({ where: { questionId } });
      }
      if (payload.media) {
        await tx.questionMedia.deleteMany({ where: { questionId } });
      }

      return tx.question.update({
        where: { id: questionId },
        data: {
          type,
          stem: merged.stem.trim(),
          explanation: merged.explanation ?? null,
          difficulty: this.clamp(merged.difficulty ?? 3, 1, 5),
          score: Math.max(0, merged.score ?? 1),
          status: merged.status ?? existing.status,
          metadata: (merged.metadata ?? {}) as Prisma.InputJsonValue,
          ...(payload.options ? { options: this.buildOptions(merged) } : {}),
          ...(payload.matches
            ? { matches: { create: normalizeMatches(payload.matches) } }
            : {}),
          ...(payload.media
            ? {
                media: {
                  create: payload.media.map((item) => ({
                    kind: item.kind,
                    url: item.url,
                    alt: item.alt ?? null,
                  })),
                },
              }
            : {}),
        },
        include: questionInclude,
      });
    });

    return updated;
  }

  async deleteQuestion(bankId: string, questionId: string) {
    const existing = await this.prisma.question.findFirst({
      where: { id: questionId, bankId },
      include: { _count: { select: { packageQuestions: true } } },
    });
    if (!existing) throw new NotFoundException("Soal tidak ditemukan");
    if (existing._count.packageQuestions > 0) {
      throw new BadRequestException(
        "Soal masih dipakai paket ujian. Lepas soal dari paket terlebih dahulu.",
      );
    }
    return this.prisma.question.delete({ where: { id: questionId } });
  }

  private buildOptions(payload: QuestionPayload) {
    return {
      create: normalizeOptions(payload.options, payload.type).map((option) => ({
        label: option.label,
        content: option.content,
        isCorrect: option.isCorrect,
        sortOrder: option.sortOrder,
      })),
    };
  }

  private clamp(value: number, min: number, max: number) {
    return Math.min(max, Math.max(min, Math.round(value)));
  }
}
