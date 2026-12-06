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
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { ListQueryDto, pagination } from "../common/dto/list-query.dto";
import { AuditService } from "../common/audit/audit.service";
import { campusScope, resolveCampusId } from "../common/tenant";
import { AuthenticatedUser } from "../common/types";
import { PrismaService } from "../prisma/prisma.service";

class CreateAcademicYearDto {
  @IsString()
  @MinLength(4)
  @MaxLength(40)
  name!: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  campusId?: string;
}

class UpdateAcademicYearDto {
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(40)
  name?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Controller("master/academic-years")
export class AcademicYearController {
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
        ? { name: { contains: query.search, mode: "insensitive" as const } }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.academicYear.findMany({
        where,
        orderBy: [{ startDate: "desc" }, { name: "desc" }],
        skip,
        take,
        include: {
          campus: { select: { id: true, name: true } },
          semesters: { orderBy: { term: "asc" } },
          _count: { select: { classSubjects: true } },
        },
      }),
      this.prisma.academicYear.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  @Post()
  @RequirePermissions("master.manage")
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAcademicYearDto,
  ) {
    if (new Date(dto.endDate) <= new Date(dto.startDate)) {
      throw new BadRequestException("Tanggal selesai harus setelah tanggal mulai");
    }
    const campusId = await resolveCampusId(this.prisma, user, dto.campusId);

    const created = await this.prisma.$transaction(async (tx) => {
      if (dto.isActive) {
        await tx.academicYear.updateMany({
          where: { campusId, isActive: true },
          data: { isActive: false },
        });
      }
      const academicYear = await tx.academicYear.create({
        data: {
          foundationId: user.foundationId,
          campusId,
          name: dto.name,
          startDate: new Date(dto.startDate),
          endDate: new Date(dto.endDate),
          isActive: dto.isActive ?? false,
          semesters: {
            create: [
              { name: "Ganjil", term: 1, isActive: true },
              { name: "Genap", term: 2, isActive: false },
            ],
          },
        },
        include: { semesters: true, campus: { select: { name: true } } },
      });
      return academicYear;
    });

    await this.audit.record({
      user,
      action: "academic_year.create",
      entity: "AcademicYear",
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
    @Body() dto: UpdateAcademicYearDto,
  ) {
    const existing = await this.prisma.academicYear.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
    });
    if (!existing) throw new NotFoundException("Tahun pelajaran tidak ditemukan");

    const startDate = dto.startDate ? new Date(dto.startDate) : existing.startDate;
    const endDate = dto.endDate ? new Date(dto.endDate) : existing.endDate;
    if (endDate <= startDate) {
      throw new BadRequestException("Tanggal selesai harus setelah tanggal mulai");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.isActive) {
        await tx.academicYear.updateMany({
          where: { campusId: existing.campusId, isActive: true, id: { not: id } },
          data: { isActive: false },
        });
      }
      return tx.academicYear.update({
        where: { id },
        data: {
          name: dto.name,
          startDate: dto.startDate ? startDate : undefined,
          endDate: dto.endDate ? endDate : undefined,
          isActive: dto.isActive,
        },
        include: { semesters: true },
      });
    });

    await this.audit.record({
      user,
      action: "academic_year.update",
      entity: "AcademicYear",
      entityId: id,
      before: existing,
      after: updated,
    });
    return updated;
  }

  @Delete(":id")
  @RequirePermissions("master.manage")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const existing = await this.prisma.academicYear.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
      include: { _count: { select: { classSubjects: true } } },
    });
    if (!existing) throw new NotFoundException("Tahun pelajaran tidak ditemukan");
    if (existing._count.classSubjects > 0) {
      throw new BadRequestException(
        "Tahun pelajaran masih dipakai kelas/mapel. Hapus relasinya terlebih dahulu.",
      );
    }

    await this.prisma.academicYear.delete({ where: { id } });
    await this.audit.record({
      user,
      action: "academic_year.delete",
      entity: "AcademicYear",
      entityId: id,
      before: existing,
    });
    return { ok: true };
  }
}
