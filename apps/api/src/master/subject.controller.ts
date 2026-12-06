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
import {
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import { AuditService } from "../common/audit/audit.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { ListQueryDto, pagination } from "../common/dto/list-query.dto";
import { campusScope, resolveCampusId } from "../common/tenant";
import { AuthenticatedUser } from "../common/types";
import { PrismaService } from "../prisma/prisma.service";

class CreateSubjectDto {
  @IsString()
  @MinLength(2)
  @MaxLength(20)
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  @IsOptional()
  @IsString()
  campusId?: string;
}

class UpdateSubjectDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(20)
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;
}

@Controller("master/subjects")
export class SubjectController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListQueryDto,
  ) {
    const { page, pageSize, skip, take } = pagination(query);
    const where = {
      campus: { foundationId: user.foundationId },
      ...campusScope(user, query.campusId),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: "insensitive" as const } },
              { name: { contains: query.search, mode: "insensitive" as const } },
              { category: { contains: query.search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.subject.findMany({
        where,
        orderBy: { name: "asc" },
        skip,
        take,
        include: {
          campus: { select: { id: true, name: true } },
          _count: { select: { classSubjects: true, questionBanks: true } },
        },
      }),
      this.prisma.subject.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  @Post()
  @RequirePermissions("master.manage")
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSubjectDto,
  ) {
    const campusId = await resolveCampusId(this.prisma, user, dto.campusId);
    const created = await this.prisma.subject.create({
      data: {
        campusId,
        code: dto.code,
        name: dto.name,
        category: dto.category,
      },
    });
    await this.audit.record({
      user,
      action: "subject.create",
      entity: "Subject",
      entityId: created.id,
      after: created,
    });
    return created;
  }

  @Patch(":id")
  @RequirePermissions("master.manage")
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateSubjectDto,
  ) {
    const existing = await this.prisma.subject.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
    });
    if (!existing) throw new NotFoundException("Mata pelajaran tidak ditemukan");

    const updated = await this.prisma.subject.update({
      where: { id },
      data: dto,
    });
    await this.audit.record({
      user,
      action: "subject.update",
      entity: "Subject",
      entityId: id,
      before: existing,
      after: updated,
    });
    return updated;
  }

  @Delete(":id")
  @RequirePermissions("master.manage")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const existing = await this.prisma.subject.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
      include: {
        _count: { select: { classSubjects: true, questionBanks: true } },
      },
    });
    if (!existing) throw new NotFoundException("Mata pelajaran tidak ditemukan");
    if (existing._count.classSubjects > 0 || existing._count.questionBanks > 0) {
      throw new BadRequestException(
        "Mata pelajaran masih dipakai kelas atau bank soal.",
      );
    }

    await this.prisma.subject.delete({ where: { id } });
    await this.audit.record({
      user,
      action: "subject.delete",
      entity: "Subject",
      entityId: id,
      before: existing,
    });
    return { ok: true };
  }
}
