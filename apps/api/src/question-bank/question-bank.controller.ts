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
} from "@nestjs/common";
import { Prisma, QuestionScope } from "@prisma/client";
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import { AuditService } from "../common/audit/audit.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { ListQueryDto, pagination } from "../common/dto/list-query.dto";
import { resolveCampusId } from "../common/tenant";
import { AuthenticatedUser } from "../common/types";
import { PrismaService } from "../prisma/prisma.service";
import { QuestionBankService } from "./question-bank.service";

class CreateBankDto {
  @IsOptional()
  @IsString()
  @MaxLength(30)
  code?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  title!: string;

  @IsOptional()
  @IsString()
  subjectId?: string;

  @IsOptional()
  @IsEnum(QuestionScope)
  scope?: QuestionScope;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  campusId?: string;
}

class UpdateBankDto {
  @IsOptional()
  @IsString()
  @MaxLength(30)
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  title?: string;

  @IsOptional()
  @IsString()
  subjectId?: string;

  @IsOptional()
  @IsEnum(QuestionScope)
  scope?: QuestionScope;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

class BankListQueryDto extends ListQueryDto {
  @IsOptional()
  @IsString()
  subjectId?: string;
}

@Controller("question-banks")
export class QuestionBankController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly banks: QuestionBankService,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: BankListQueryDto,
  ) {
    const { page, pageSize, skip, take } = pagination(query);
    const where: Prisma.QuestionBankWhereInput = {
      AND: [
        this.banks.bankScope(user, query.campusId),
        query.subjectId ? { subjectId: query.subjectId } : {},
        query.search
          ? {
              OR: [
                { code: { contains: query.search, mode: "insensitive" } },
                { title: { contains: query.search, mode: "insensitive" } },
                { subject: { name: { contains: query.search, mode: "insensitive" } } },
              ],
            }
          : {},
      ],
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.questionBank.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        include: {
          subject: { select: { id: true, name: true, code: true } },
          campus: { select: { id: true, name: true } },
          createdBy: { select: { id: true, fullName: true } },
          _count: { select: { questions: true, examPackages: true } },
        },
      }),
      this.prisma.questionBank.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  @Get(":id")
  async detail(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.banks.getBank(user, id);
  }

  @Post()
  @RequirePermissions("question.manage")
  async create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateBankDto) {
    const campusId = await resolveCampusId(this.prisma, user, dto.campusId);
    if (dto.subjectId) {
      const subject = await this.prisma.subject.findFirst({
        where: {
          id: dto.subjectId,
          campus: { foundationId: user.foundationId },
          ...(user.campusId ? { campusId: user.campusId } : {}),
        },
        select: { id: true },
      });
      if (!subject) throw new BadRequestException("Mata pelajaran tidak ditemukan");
    }

    const code = dto.code?.trim() || `BANK-${Date.now().toString(36).toUpperCase()}`;
    const created = await this.prisma.questionBank.create({
      data: {
        campusId,
        createdById: user.userId,
        code,
        title: dto.title.trim(),
        subjectId: dto.subjectId ?? null,
        scope: user.campusId ? QuestionScope.CAMPUS : (dto.scope ?? QuestionScope.CAMPUS),
        isActive: dto.isActive ?? true,
      },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        campus: { select: { id: true, name: true } },
        _count: { select: { questions: true, examPackages: true } },
      },
    });

    await this.audit.record({
      user,
      action: "question-bank.create",
      entity: "QuestionBank",
      entityId: created.id,
      after: created,
    });
    return created;
  }

  @Patch(":id")
  @RequirePermissions("question.manage")
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateBankDto,
  ) {
    const existing = await this.banks.getBank(user, id);
    if (dto.scope === QuestionScope.FOUNDATION && user.campusId) {
      throw new BadRequestException(
        "Hanya admin yayasan yang dapat membuat bank soal lintas kampus",
      );
    }

    const updated = await this.prisma.questionBank.update({
      where: { id },
      data: {
        ...(dto.code !== undefined ? { code: dto.code.trim() } : {}),
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.subjectId !== undefined ? { subjectId: dto.subjectId || null } : {}),
        ...(dto.scope !== undefined ? { scope: dto.scope } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        campus: { select: { id: true, name: true } },
        _count: { select: { questions: true, examPackages: true } },
      },
    });

    await this.audit.record({
      user,
      action: "question-bank.update",
      entity: "QuestionBank",
      entityId: id,
      before: existing,
      after: updated,
    });
    return updated;
  }

  @Delete(":id")
  @RequirePermissions("question.manage")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const existing = await this.banks.getBank(user, id);
    if (existing._count.examPackages > 0) {
      throw new BadRequestException(
        "Bank soal masih dipakai paket ujian. Hapus atau pindahkan paket terlebih dahulu.",
      );
    }
    if (existing._count.questions > 0) {
      throw new BadRequestException(
        "Bank soal masih memiliki soal. Kosongkan soal terlebih dahulu.",
      );
    }

    await this.prisma.questionBank.delete({ where: { id } });
    await this.audit.record({
      user,
      action: "question-bank.delete",
      entity: "QuestionBank",
      entityId: id,
      before: existing,
    });
    return { ok: true };
  }

  @Get(":id/stats")
  async stats(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const bank = await this.banks.getBank(user, id);
    const grouped = await this.prisma.question.groupBy({
      by: ["type", "status"],
      where: { bankId: bank.id },
      _count: { _all: true },
      _sum: { score: true },
    });
    const totalScore = grouped.reduce((sum, row) => sum + (row._sum.score ?? 0), 0);
    return { bank: { id: bank.id, title: bank.title }, grouped, totalScore };
  }
}
