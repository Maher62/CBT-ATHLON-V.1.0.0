import {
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

class CreateExtracurricularDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  coach?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  campusId?: string;
}

class UpdateExtracurricularDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  coach?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Controller("master/extracurriculars")
export class ExtracurricularController {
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
              { name: { contains: query.search, mode: "insensitive" as const } },
              { coach: { contains: query.search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.extracurricular.findMany({
        where,
        orderBy: { name: "asc" },
        skip,
        take,
        include: { campus: { select: { id: true, name: true } } },
      }),
      this.prisma.extracurricular.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  @Post()
  @RequirePermissions("master.manage")
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateExtracurricularDto,
  ) {
    const campusId = await resolveCampusId(this.prisma, user, dto.campusId);
    const created = await this.prisma.extracurricular.create({
      data: {
        campusId,
        name: dto.name,
        coach: dto.coach,
        description: dto.description,
        isActive: dto.isActive ?? true,
      },
    });
    await this.audit.record({
      user,
      action: "extracurricular.create",
      entity: "Extracurricular",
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
    @Body() dto: UpdateExtracurricularDto,
  ) {
    const existing = await this.prisma.extracurricular.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
    });
    if (!existing) throw new NotFoundException("Ekstrakurikuler tidak ditemukan");

    const updated = await this.prisma.extracurricular.update({
      where: { id },
      data: {
        name: dto.name,
        coach: dto.coach === null ? null : dto.coach,
        description: dto.description === null ? null : dto.description,
        isActive: dto.isActive,
      },
    });
    await this.audit.record({
      user,
      action: "extracurricular.update",
      entity: "Extracurricular",
      entityId: id,
      before: existing,
      after: updated,
    });
    return updated;
  }

  @Delete(":id")
  @RequirePermissions("master.manage")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const existing = await this.prisma.extracurricular.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
    });
    if (!existing) throw new NotFoundException("Ekstrakurikuler tidak ditemukan");

    await this.prisma.extracurricular.delete({ where: { id } });
    await this.audit.record({
      user,
      action: "extracurricular.delete",
      entity: "Extracurricular",
      entityId: id,
      before: existing,
    });
    return { ok: true };
  }
}
