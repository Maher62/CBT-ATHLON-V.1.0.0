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

class CreateDepartmentDto {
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
  @MaxLength(300)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  campusId?: string;
}

class UpdateDepartmentDto {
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
  @MaxLength(300)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@Controller("master/departments")
export class DepartmentController {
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
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.department.findMany({
        where,
        orderBy: { name: "asc" },
        skip,
        take,
        include: {
          campus: { select: { id: true, name: true } },
          _count: { select: { students: true } },
        },
      }),
      this.prisma.department.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  @Post()
  @RequirePermissions("master.manage")
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateDepartmentDto,
  ) {
    const campusId = await resolveCampusId(this.prisma, user, dto.campusId);
    const created = await this.prisma.department.create({
      data: {
        campusId,
        code: dto.code,
        name: dto.name,
        description: dto.description,
        isActive: dto.isActive ?? true,
      },
    });
    await this.audit.record({
      user,
      action: "department.create",
      entity: "Department",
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
    @Body() dto: UpdateDepartmentDto,
  ) {
    const existing = await this.prisma.department.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
    });
    if (!existing) throw new NotFoundException("Jurusan tidak ditemukan");

    const updated = await this.prisma.department.update({
      where: { id },
      data: dto,
    });
    await this.audit.record({
      user,
      action: "department.update",
      entity: "Department",
      entityId: id,
      before: existing,
      after: updated,
    });
    return updated;
  }

  @Delete(":id")
  @RequirePermissions("master.manage")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const existing = await this.prisma.department.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
      include: { _count: { select: { students: true } } },
    });
    if (!existing) throw new NotFoundException("Jurusan tidak ditemukan");
    if (existing._count.students > 0) {
      throw new BadRequestException(
        "Jurusan masih memiliki siswa. Pindahkan siswa terlebih dahulu.",
      );
    }

    await this.prisma.department.delete({ where: { id } });
    await this.audit.record({
      user,
      action: "department.delete",
      entity: "Department",
      entityId: id,
      before: existing,
    });
    return { ok: true };
  }
}
