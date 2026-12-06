import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import { Prisma, QuestionStatus, QuestionType } from "@prisma/client";
import * as XLSX from "xlsx";
import type { Response } from "express";
import { AuditService } from "../common/audit/audit.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { ListQueryDto, pagination } from "../common/dto/list-query.dto";
import { AuthenticatedUser } from "../common/types";
import { PrismaService } from "../prisma/prisma.service";
import { QuestionBankService, QuestionPayload } from "./question-bank.service";
import {
  normalizeQuestionType,
  validateQuestion,
} from "./question.validation";

class OptionDto {
  @IsOptional()
  @IsString()
  @MaxLength(5)
  label?: string;

  @IsString()
  @MaxLength(2000)
  content!: string;

  @IsOptional()
  @IsBoolean()
  isCorrect?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}

class MatchDto {
  @IsString()
  @MaxLength(1000)
  leftText!: string;

  @IsString()
  @MaxLength(1000)
  rightText!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;
}

class MediaDto {
  @IsIn(["IMAGE", "AUDIO", "VIDEO", "FILE"])
  kind!: "IMAGE" | "AUDIO" | "VIDEO" | "FILE";

  @IsString()
  @MaxLength(1000)
  url!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  alt?: string;
}

class CreateQuestionDto {
  @IsEnum(QuestionType)
  type!: QuestionType;

  @IsString()
  @MinLength(1)
  stem!: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  difficulty?: number;

  @IsOptional()
  @Type(() => Number)
  @Min(0)
  score?: number;

  @IsOptional()
  @IsEnum(QuestionStatus)
  status?: QuestionStatus;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OptionDto)
  options?: OptionDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MatchDto)
  matches?: MatchDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MediaDto)
  media?: MediaDto[];
}

class UpdateQuestionDto {
  @IsOptional()
  @IsEnum(QuestionType)
  type?: QuestionType;

  @IsOptional()
  @IsString()
  @MinLength(1)
  stem?: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  difficulty?: number;

  @IsOptional()
  @Type(() => Number)
  @Min(0)
  score?: number;

  @IsOptional()
  @IsEnum(QuestionStatus)
  status?: QuestionStatus;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OptionDto)
  options?: OptionDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MatchDto)
  matches?: MatchDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MediaDto)
  media?: MediaDto[];
}

class QuestionListQueryDto extends ListQueryDto {
  @IsOptional()
  @IsEnum(QuestionType)
  type?: QuestionType;

  @IsOptional()
  @IsEnum(QuestionStatus)
  status?: QuestionStatus;
}

class ImportError {
  row!: number;
  message!: string;
}

const IMPORT_HEADERS = [
  "tipe",
  "pertanyaan",
  "pembahasan",
  "kesulitan",
  "skor",
  "kunci",
  "opsi_a",
  "opsi_b",
  "opsi_c",
  "opsi_d",
  "opsi_e",
  "kiri_1",
  "kanan_1",
  "kiri_2",
  "kanan_2",
  "kiri_3",
  "kanan_3",
  "kiri_4",
  "kanan_4",
  "kiri_5",
  "kanan_5",
];

const IMPORT_EXAMPLES: Array<Record<string, string | number>> = [
  {
    tipe: "PG",
    pertanyaan: "Ibu kota Indonesia adalah…",
    pembahasan: "Jakarta adalah ibu kota Indonesia.",
    kesulitan: 1,
    skor: 1,
    kunci: "A",
    opsi_a: "Jakarta",
    opsi_b: "Bandung",
    opsi_c: "Surabaya",
    opsi_d: "Medan",
    opsi_e: "",
  },
  {
    tipe: "PG_KOMPLEKS",
    pertanyaan: "Pilih semua bilangan prima di bawah ini.",
    pembahasan: "2, 3, dan 5 adalah bilangan prima.",
    kesulitan: 3,
    skor: 2,
    kunci: "A,B,C",
    opsi_a: "2",
    opsi_b: "3",
    opsi_c: "5",
    opsi_d: "4",
    opsi_e: "",
  },
  {
    tipe: "BENAR_SALAH",
    pertanyaan: "Air membeku pada suhu 100 derajat Celsius.",
    pembahasan: "Air membeku pada 0 derajat Celsius.",
    kesulitan: 1,
    skor: 1,
    kunci: "S",
  },
  {
    tipe: "MENJODOHKAN",
    pertanyaan: "Jodohkan tokoh dengan bidangnya.",
    pembahasan: "",
    kesulitan: 2,
    skor: 4,
    kunci: "",
    kiri_1: "Albert Einstein",
    kanan_1: "Fisika",
    kiri_2: "Isaac Newton",
    kanan_2: "Gravitasi",
  },
  {
    tipe: "ISIAN",
    pertanyaan: "Hasil dari 12 x 12 adalah…",
    pembahasan: "12 x 12 = 144",
    kesulitan: 2,
    skor: 1,
    kunci: "144|seratus empat puluh empat",
  },
  {
    tipe: "URAIAN",
    pertanyaan: "Jelaskan proses fotosintesis secara singkat.",
    pembahasan: "Fotosintesis mengubah cahaya menjadi energi kimia.",
    kesulitan: 4,
    skor: 10,
    kunci: "",
  },
];

function normalizeRow(row: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    const normalized = key.trim().toLowerCase().replace(/\s+/g, "_");
    result[normalized] = value === null || value === undefined ? "" : String(value).trim();
  }
  return result;
}

function pick(row: Record<string, string>, ...keys: string[]): string {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== "") return row[key];
  }
  return "";
}

function parseImportRow(raw: Record<string, unknown>, fallbackStatus: QuestionStatus): QuestionPayload {
  const row = normalizeRow(raw);
  const type = normalizeQuestionType(pick(row, "tipe", "type", "jenis"));
  const stem = pick(row, "pertanyaan", "soal", "stem", "question");
  if (!stem) throw new BadRequestException("Kolom pertanyaan kosong");

  const key = pick(row, "kunci", "kunci_jawaban", "answer", "jawaban");
  const keySet = new Set(
    key
      .split(/[,;|]/)
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean),
  );

  const options: Array<{ content: string; isCorrect: boolean }> = [];
  if (type === QuestionType.TRUE_FALSE) {
    const truthy = ["B", "BENAR", "TRUE", "1", "T"];
    options.push({ content: "Benar", isCorrect: truthy.includes(key.toUpperCase()) });
    options.push({ content: "Salah", isCorrect: ["S", "SALAH", "FALSE", "0", "F"].includes(key.toUpperCase()) });
  } else {
    for (const letter of ["a", "b", "c", "d", "e"]) {
      const content = pick(row, `opsi_${letter}`, letter);
      if (content) {
        options.push({
          content,
          isCorrect: keySet.has(letter.toUpperCase()),
        });
      }
    }
  }

  const matches: Array<{ leftText: string; rightText: string }> = [];
  if (type === QuestionType.MATCHING) {
    for (let index = 1; index <= 10; index += 1) {
      const leftText = pick(row, `kiri_${index}`, `left_${index}`);
      const rightText = pick(row, `kanan_${index}`, `right_${index}`);
      if (leftText || rightText) matches.push({ leftText, rightText });
    }
  }

  const metadata: Record<string, unknown> = {};
  if (type === QuestionType.SHORT_ANSWER) {
    metadata.answers = key
      .split("|")
      .map((value) => value.trim())
      .filter(Boolean);
  }

  const difficultyRaw = Number(pick(row, "kesulitan", "difficulty"));
  const scoreRaw = Number(pick(row, "skor", "score"));
  const statusRaw = pick(row, "status").toUpperCase();
  const status = (QuestionStatus as Record<string, QuestionStatus>)[statusRaw] ?? fallbackStatus;

  return {
    type,
    stem,
    explanation: pick(row, "pembahasan", "explanation") || null,
    difficulty: Number.isFinite(difficultyRaw) && difficultyRaw > 0 ? difficultyRaw : 3,
    score: Number.isFinite(scoreRaw) && scoreRaw >= 0 ? scoreRaw : 1,
    status,
    metadata,
    options,
    matches,
  };
}

@Controller("question-banks")
export class QuestionController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly banks: QuestionBankService,
  ) {}

  @Get(":bankId/questions")
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bankId") bankId: string,
    @Query() query: QuestionListQueryDto,
  ) {
    const bank = await this.banks.getBank(user, bankId);
    const { page, pageSize, skip, take } = pagination(query);
    const where: Prisma.QuestionWhereInput = {
      bankId: bank.id,
      ...(query.type ? { type: query.type } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? { stem: { contains: query.search, mode: "insensitive" } }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.question.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        include: {
          options: { orderBy: { sortOrder: "asc" } },
          matches: { orderBy: { sortOrder: "asc" } },
          media: true,
          _count: { select: { packageQuestions: true } },
        },
      }),
      this.prisma.question.count({ where }),
    ]);

    return { items, total, page, pageSize, bank: { id: bank.id, title: bank.title } };
  }

  @Post(":bankId/questions")
  @RequirePermissions("question.manage")
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bankId") bankId: string,
    @Body() dto: CreateQuestionDto,
  ) {
    const bank = await this.banks.getBank(user, bankId);
    const created = await this.banks.createQuestion(bank.id, dto);
    await this.audit.record({
      user,
      action: "question.create",
      entity: "Question",
      entityId: created.id,
      after: { bankId: bank.id, type: created.type, stem: created.stem },
    });
    return created;
  }

  @Patch(":bankId/questions/:questionId")
  @RequirePermissions("question.manage")
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bankId") bankId: string,
    @Param("questionId") questionId: string,
    @Body() dto: UpdateQuestionDto,
  ) {
    const bank = await this.banks.getBank(user, bankId);
    const updated = await this.banks.updateQuestion(bank.id, questionId, dto);
    await this.audit.record({
      user,
      action: "question.update",
      entity: "Question",
      entityId: updated.id,
      after: { bankId: bank.id, type: updated.type, status: updated.status },
    });
    return updated;
  }

  @Delete(":bankId/questions/:questionId")
  @RequirePermissions("question.manage")
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bankId") bankId: string,
    @Param("questionId") questionId: string,
  ) {
    const bank = await this.banks.getBank(user, bankId);
    await this.banks.deleteQuestion(bank.id, questionId);
    await this.audit.record({
      user,
      action: "question.delete",
      entity: "Question",
      entityId: questionId,
      before: { bankId: bank.id },
    });
    return { ok: true };
  }

  @Post(":bankId/questions/import")
  @RequirePermissions("question.manage")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 5 * 1024 * 1024 } }))
  async import(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bankId") bankId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body("status") status?: string,
  ) {
    if (!file?.buffer) {
      throw new BadRequestException("File Excel wajib diunggah pada field 'file'");
    }
    const bank = await this.banks.getBank(user, bankId);

    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(file.buffer, { type: "buffer" });
    } catch {
      throw new BadRequestException("File tidak dapat dibaca. Pastikan format .xlsx atau .xls");
    }

    const sheetName = workbook.SheetNames[0];
    const sheet = sheetName ? workbook.Sheets[sheetName] : undefined;
    if (!sheet) throw new BadRequestException("Workbook tidak memiliki sheet data");

    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
    if (rows.length === 0) {
      throw new BadRequestException("Tidak ada baris soal yang dapat diimpor");
    }

    const fallbackStatus =
      status && (QuestionStatus as Record<string, QuestionStatus>)[status.toUpperCase()]
        ? (QuestionStatus as Record<string, QuestionStatus>)[status.toUpperCase()]
        : QuestionStatus.DRAFT;

    const errors: ImportError[] = [];
    let imported = 0;

    for (let index = 0; index < rows.length; index += 1) {
      const rowNumber = index + 2; // baris 1 = header
      try {
        const payload = parseImportRow(rows[index], fallbackStatus);
        validateQuestion(payload);
        await this.banks.createQuestion(bank.id, payload);
        imported += 1;
      } catch (error) {
        errors.push({
          row: rowNumber,
          message: error instanceof Error ? error.message : "Baris tidak valid",
        });
      }
    }

    await this.audit.record({
      user,
      action: "question.import",
      entity: "QuestionBank",
      entityId: bank.id,
      after: { imported, failed: errors.length, fileName: file.originalname },
    });

    return {
      imported,
      failed: errors.length,
      total: rows.length,
      errors: errors.slice(0, 100),
    };
  }

  @Get(":bankId/questions/import/template")
  @RequirePermissions("question.manage")
  async template(
    @CurrentUser() user: AuthenticatedUser,
    @Param("bankId") bankId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.banks.getBank(user, bankId);

    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet(IMPORT_EXAMPLES, {
      header: IMPORT_HEADERS,
    });
    sheet["!cols"] = IMPORT_HEADERS.map((header) => ({
      wch: header.startsWith("opsi") || header.startsWith("kiri") || header.startsWith("kanan") ? 22 : header === "pertanyaan" ? 50 : 16,
    }));
    XLSX.utils.book_append_sheet(workbook, sheet, "Soal");
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;

    res.setHeader(
      "content-type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "content-disposition",
      `attachment; filename="template-import-soal.xlsx"`,
    );
    return new StreamableFile(buffer);
  }
}
