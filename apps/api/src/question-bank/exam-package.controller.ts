import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { PackageStatus, Prisma, QuestionStatus, QuestionType } from "@prisma/client";
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { Type } from "class-transformer";
import { AuditService } from "../common/audit/audit.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { ListQueryDto, pagination } from "../common/dto/list-query.dto";
import { AuthenticatedUser } from "../common/types";
import { PrismaService } from "../prisma/prisma.service";
import { QuestionBankService } from "./question-bank.service";

class CreatePackageDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsString()
  bankId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1440)
  durationMinutes!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1440)
  minDurationMinutes?: number;

  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @IsOptional()
  @IsBoolean()
  showResult?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  passingScore?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  maxAttempts?: number;
}

class UpdatePackageDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1440)
  durationMinutes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1440)
  minDurationMinutes?: number;

  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @IsOptional()
  @IsBoolean()
  showResult?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  passingScore?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  maxAttempts?: number;
}

class AddQuestionsDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  questionIds!: string[];
}

class AutoFillDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  count!: number;

  @IsOptional()
  @IsEnum(QuestionType)
  type?: QuestionType;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  difficulty?: number;

  @IsOptional()
  @IsBoolean()
  random?: boolean;
}

class PackageStatusDto {
  @IsEnum(PackageStatus)
  status!: PackageStatus;
}

class PackageListQueryDto extends ListQueryDto {
  @IsOptional()
  @IsEnum(PackageStatus)
  status?: PackageStatus;

  @IsOptional()
  @IsString()
  bankId?: string;
}

const packageInclude = {
  bank: { select: { id: true, title: true, code: true } },
  campus: { select: { id: true, name: true } },
  createdBy: { select: { id: true, fullName: true } },
  _count: { select: { packageQuestions: true, schedules: true } },
};

@Controller("exam-packages")
export class ExamPackageController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly banks: QuestionBankService,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PackageListQueryDto,
  ) {
    const { page, pageSize, skip, take } = pagination(query);
    const where: Prisma.ExamPackageWhereInput = {
      campus: { foundationId: user.foundationId },
      ...(user.campusId ? { campusId: user.campusId } : {}),
      ...(query.campusId ? { campusId: query.campusId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.bankId ? { bankId: query.bankId } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { bank: { title: { contains: query.search, mode: "insensitive" } } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.examPackage.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        include: packageInclude,
      }),
      this.prisma.examPackage.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  @Get(":id")
  async detail(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const examPackage = await this.prisma.examPackage.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
      include: {
        ...packageInclude,
        packageQuestions: {
          orderBy: { sortOrder: "asc" },
          include: {
            question: {
              include: {
                options: { orderBy: { sortOrder: "asc" } },
                matches: { orderBy: { sortOrder: "asc" } },
                media: true,
              },
            },
          },
        },
      },
    });
    if (!examPackage) throw new NotFoundException("Paket ujian tidak ditemukan");
    return examPackage;
  }

  @Post()
  @RequirePermissions("exam.manage")
  async create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePackageDto) {
    const bank = await this.banks.getBank(user, dto.bankId);
    const created = await this.prisma.examPackage.create({
      data: {
        campusId: bank.campusId,
        bankId: bank.id,
        createdById: user.userId,
        name: dto.name.trim(),
        description: dto.description ?? null,
        durationMinutes: dto.durationMinutes,
        minDurationMinutes: dto.minDurationMinutes ?? 0,
        shuffleQuestions: dto.shuffleQuestions ?? true,
        shuffleOptions: dto.shuffleOptions ?? true,
        showResult: dto.showResult ?? false,
        passingScore: dto.passingScore ?? null,
        maxAttempts: dto.maxAttempts ?? 1,
      },
      include: packageInclude,
    });

    await this.audit.record({
      user,
      action: "exam-package.create",
      entity: "ExamPackage",
      entityId: created.id,
      after: created,
    });
    return created;
  }

  @Patch(":id")
  @RequirePermissions("exam.manage")
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdatePackageDto,
  ) {
    const existing = await this.requirePackage(user, id);
    if (
      dto.minDurationMinutes !== undefined &&
      existing.durationMinutes < dto.minDurationMinutes
    ) {
      throw new BadRequestException("Durasi minimal tidak boleh melebihi durasi ujian");
    }

    const updated = await this.prisma.examPackage.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.durationMinutes !== undefined ? { durationMinutes: dto.durationMinutes } : {}),
        ...(dto.minDurationMinutes !== undefined
          ? { minDurationMinutes: dto.minDurationMinutes }
          : {}),
        ...(dto.shuffleQuestions !== undefined
          ? { shuffleQuestions: dto.shuffleQuestions }
          : {}),
        ...(dto.shuffleOptions !== undefined ? { shuffleOptions: dto.shuffleOptions } : {}),
        ...(dto.showResult !== undefined ? { showResult: dto.showResult } : {}),
        ...(dto.passingScore !== undefined ? { passingScore: dto.passingScore } : {}),
        ...(dto.maxAttempts !== undefined ? { maxAttempts: dto.maxAttempts } : {}),
      },
      include: packageInclude,
    });

    await this.audit.record({
      user,
      action: "exam-package.update",
      entity: "ExamPackage",
      entityId: id,
      before: existing,
      after: updated,
    });
    return updated;
  }

  @Delete(":id")
  @RequirePermissions("exam.manage")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const existing = await this.requirePackage(user, id);
    if (existing._count.schedules > 0) {
      throw new BadRequestException(
        "Paket masih dipakai jadwal ujian. Hapus jadwal terlebih dahulu.",
      );
    }

    await this.prisma.examPackage.delete({ where: { id } });
    await this.audit.record({
      user,
      action: "exam-package.delete",
      entity: "ExamPackage",
      entityId: id,
      before: existing,
    });
    return { ok: true };
  }

  @Post(":id/questions")
  @RequirePermissions("exam.manage")
  async addQuestions(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: AddQuestionsDto,
  ) {
    const examPackage = await this.requirePackage(user, id);
    const uniqueIds = [...new Set(dto.questionIds)];

    const questions = await this.prisma.question.findMany({
      where: { id: { in: uniqueIds }, bankId: examPackage.bankId },
      select: { id: true, score: true },
    });
    if (questions.length !== uniqueIds.length) {
      throw new BadRequestException(
        "Beberapa soal tidak ditemukan pada bank soal paket ini",
      );
    }

    const last = await this.prisma.examPackageQuestion.findFirst({
      where: { packageId: id },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    let nextOrder = (last?.sortOrder ?? -1) + 1;

    await this.prisma.$transaction(
      questions.map((question) =>
        this.prisma.examPackageQuestion.upsert({
          where: {
            packageId_questionId: { packageId: id, questionId: question.id },
          },
          update: {},
          create: {
            packageId: id,
            questionId: question.id,
            sortOrder: nextOrder++,
            score: question.score,
          },
        }),
      ),
    );

    await this.audit.record({
      user,
      action: "exam-package.add-questions",
      entity: "ExamPackage",
      entityId: id,
      after: { questionIds: uniqueIds },
    });
    return { added: uniqueIds.length };
  }

  @Post(":id/auto-fill")
  @RequirePermissions("exam.manage")
  async autoFill(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: AutoFillDto,
  ) {
    const examPackage = await this.requirePackage(user, id);
    const existing = await this.prisma.examPackageQuestion.findMany({
      where: { packageId: id },
      select: { questionId: true },
    });
    const excluded = existing.map((row) => row.questionId);

    const candidates = await this.prisma.question.findMany({
      where: {
        bankId: examPackage.bankId,
        status: QuestionStatus.PUBLISHED,
        ...(dto.type ? { type: dto.type } : {}),
        ...(dto.difficulty ? { difficulty: dto.difficulty } : {}),
        ...(excluded.length ? { id: { notIn: excluded } } : {}),
      },
      select: { id: true, score: true },
      take: dto.count,
      orderBy: dto.random === false ? { createdAt: "asc" } : { createdAt: "desc" },
    });

    if (candidates.length === 0) {
      throw new BadRequestException(
        "Tidak ada soal berstatus PUBLISHED yang cocok dan belum masuk paket",
      );
    }

    const last = await this.prisma.examPackageQuestion.findFirst({
      where: { packageId: id },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    let nextOrder = (last?.sortOrder ?? -1) + 1;

    await this.prisma.$transaction(
      candidates.map((question) =>
        this.prisma.examPackageQuestion.create({
          data: {
            packageId: id,
            questionId: question.id,
            sortOrder: nextOrder++,
            score: question.score,
          },
        }),
      ),
    );

    await this.audit.record({
      user,
      action: "exam-package.auto-fill",
      entity: "ExamPackage",
      entityId: id,
      after: { requested: dto.count, added: candidates.length },
    });
    return { added: candidates.length, questionIds: candidates.map((row) => row.id) };
  }

  @Delete(":id/questions/:questionId")
  @RequirePermissions("exam.manage")
  async removeQuestion(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Param("questionId") questionId: string,
  ) {
    await this.requirePackage(user, id);
    const existing = await this.prisma.examPackageQuestion.findUnique({
      where: { packageId_questionId: { packageId: id, questionId } },
    });
    if (!existing) throw new NotFoundException("Soal tidak ada pada paket ini");

    await this.prisma.examPackageQuestion.delete({ where: { id: existing.id } });
    await this.audit.record({
      user,
      action: "exam-package.remove-question",
      entity: "ExamPackage",
      entityId: id,
      before: { questionId },
    });
    return { ok: true };
  }

  @Post(":id/status")
  @RequirePermissions("exam.manage")
  async changeStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: PackageStatusDto,
  ) {
    const existing = await this.requirePackage(user, id);
    if (
      dto.status === PackageStatus.READY &&
      existing._count.packageQuestions === 0
    ) {
      throw new BadRequestException(
        "Paket harus memiliki minimal satu soal sebelum ditandai siap",
      );
    }

    const updated = await this.prisma.examPackage.update({
      where: { id },
      data: { status: dto.status },
      include: packageInclude,
    });
    await this.audit.record({
      user,
      action: "exam-package.status",
      entity: "ExamPackage",
      entityId: id,
      before: { status: existing.status },
      after: { status: updated.status },
    });
    return updated;
  }

  private async requirePackage(user: AuthenticatedUser, id: string) {
    const examPackage = await this.prisma.examPackage.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
      include: packageInclude,
    });
    if (!examPackage) throw new NotFoundException("Paket ujian tidak ditemukan");
    return examPackage;
  }
}
