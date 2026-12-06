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
  IsInt,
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
import { campusScope, resolveCampusId } from "../common/tenant";
import { AuthenticatedUser } from "../common/types";
import { PrismaService } from "../prisma/prisma.service";

class CreateClassDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  name!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  level!: number;

  @IsOptional()
  @IsString()
  homeroomTeacherId?: string;

  @IsOptional()
  @IsString()
  campusId?: string;
}

class UpdateClassDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  name?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  level?: number;

  @IsOptional()
  @IsString()
  homeroomTeacherId?: string | null;
}

@Controller("master/classes")
export class ClassController {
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
      this.prisma.class.findMany({
        where,
        orderBy: [{ level: "asc" }, { name: "asc" }],
        skip,
        take,
        include: {
          campus: { select: { id: true, name: true } },
          homeroomTeacher: { select: { id: true, user: { select: { fullName: true } } } },
          _count: { select: { students: true } },
        },
      }),
      this.prisma.class.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  @Post()
  @RequirePermissions("master.manage")
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateClassDto,
  ) {
    const campusId = await resolveCampusId(this.prisma, user, dto.campusId);
    await this.assertTeacher(user, dto.homeroomTeacherId, campusId);

    const created = await this.prisma.class.create({
      data: {
        campusId,
        name: dto.name,
        level: dto.level,
        homeroomTeacherId: dto.homeroomTeacherId,
      },
      include: { homeroomTeacher: { select: { user: { select: { fullName: true } } } } },
    });
    await this.audit.record({
      user,
      action: "class.create",
      entity: "Class",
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
    @Body() dto: UpdateClassDto,
  ) {
    const existing = await this.prisma.class.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
    });
    if (!existing) throw new NotFoundException("Kelas tidak ditemukan");
    if (dto.homeroomTeacherId) {
      await this.assertTeacher(user, dto.homeroomTeacherId, existing.campusId);
    }

    const updated = await this.prisma.class.update({
      where: { id },
      data: {
        name: dto.name,
        level: dto.level,
        homeroomTeacherId:
          dto.homeroomTeacherId === null ? null : dto.homeroomTeacherId,
      },
    });
    await this.audit.record({
      user,
      action: "class.update",
      entity: "Class",
      entityId: id,
      before: existing,
      after: updated,
    });
    return updated;
  }

  @Delete(":id")
  @RequirePermissions("master.manage")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const existing = await this.prisma.class.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
      include: { _count: { select: { students: true } } },
    });
    if (!existing) throw new NotFoundException("Kelas tidak ditemukan");
    if (existing._count.students > 0) {
      throw new BadRequestException(
        "Kelas masih memiliki siswa. Pindahkan siswa terlebih dahulu.",
      );
    }

    await this.prisma.class.delete({ where: { id } });
    await this.audit.record({
      user,
      action: "class.delete",
      entity: "Class",
      entityId: id,
      before: existing,
    });
    return { ok: true };
  }

  private async assertTeacher(
    user: AuthenticatedUser,
    teacherId: string | undefined,
    campusId: string,
  ) {
    if (!teacherId) return;
    const teacher = await this.prisma.teacher.findFirst({
      where: {
        id: teacherId,
        campusId,
        campus: { foundationId: user.foundationId },
      },
      select: { id: true },
    });
    if (!teacher) {
      throw new BadRequestException("Wali kelas tidak ditemukan pada kampus ini");
    }
  }
}
