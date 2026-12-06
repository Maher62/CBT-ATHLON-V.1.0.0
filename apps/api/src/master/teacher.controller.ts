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
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import bcrypt from "bcryptjs";
import { AuditService } from "../common/audit/audit.service";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { ListQueryDto, pagination } from "../common/dto/list-query.dto";
import { campusScope, resolveCampusId } from "../common/tenant";
import { AuthenticatedUser } from "../common/types";
import { PrismaService } from "../prisma/prisma.service";

const DEFAULT_PASSWORD = "Guru123!";

class CreateTeacherDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  username?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  nip?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsString()
  campusId?: string;
}

class UpdateTeacherDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  username?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  nip?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;
}

@Controller("master/teachers")
export class TeacherController {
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
              { nip: { contains: query.search, mode: "insensitive" as const } },
              { user: { fullName: { contains: query.search, mode: "insensitive" as const } } },
              { user: { email: { contains: query.search, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.teacher.findMany({
        where,
        orderBy: { user: { fullName: "asc" } },
        skip,
        take,
        include: {
          campus: { select: { id: true, name: true } },
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              username: true,
              status: true,
            },
          },
          _count: {
            select: { classSubjects: true, homeroomClasses: true },
          },
        },
      }),
      this.prisma.teacher.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  @Post()
  @RequirePermissions("master.manage")
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTeacherDto,
  ) {
    const campusId = await resolveCampusId(this.prisma, user, dto.campusId);
    const role = await this.prisma.role.findFirst({
      where: { foundationId: user.foundationId, code: "TEACHER" },
      select: { id: true },
    });
    if (!role) {
      throw new BadRequestException("Role TEACHER belum tersedia pada yayasan ini");
    }

    const username = dto.username?.trim() || dto.email.split("@")[0];
    const password = dto.password ?? DEFAULT_PASSWORD;

    const created = await this.prisma.$transaction(async (tx) => {
      const account = await tx.user.create({
        data: {
          foundationId: user.foundationId,
          email: dto.email.toLowerCase(),
          username,
          fullName: dto.fullName,
          passwordHash: bcrypt.hashSync(password, 10),
        },
      });

      await tx.membership.create({
        data: {
          userId: account.id,
          foundationId: user.foundationId,
          campusId,
          roleId: role.id,
          scope: "CAMPUS",
        },
      });

      return tx.teacher.create({
        data: {
          userId: account.id,
          campusId,
          nip: dto.nip,
          phone: dto.phone,
        },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              username: true,
              status: true,
            },
          },
        },
      });
    });

    await this.audit.record({
      user,
      action: "teacher.create",
      entity: "Teacher",
      entityId: created.id,
      after: { ...created, password: undefined },
    });
    return { ...created, defaultPassword: dto.password ? undefined : password };
  }

  @Patch(":id")
  @RequirePermissions("master.manage")
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateTeacherDto,
  ) {
    const existing = await this.prisma.teacher.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
      include: { user: true },
    });
    if (!existing) throw new NotFoundException("Guru tidak ditemukan");

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: {
          fullName: dto.fullName,
          email: dto.email?.toLowerCase(),
          username: dto.username,
        },
      });
      return tx.teacher.update({
        where: { id },
        data: {
          nip: dto.nip === null ? null : dto.nip,
          phone: dto.phone === null ? null : dto.phone,
        },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              username: true,
              status: true,
            },
          },
        },
      });
    });

    await this.audit.record({
      user,
      action: "teacher.update",
      entity: "Teacher",
      entityId: id,
      before: existing,
      after: updated,
    });
    return updated;
  }

  @Delete(":id")
  @RequirePermissions("master.manage")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const existing = await this.prisma.teacher.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
      include: {
        _count: { select: { classSubjects: true, homeroomClasses: true } },
      },
    });
    if (!existing) throw new NotFoundException("Guru tidak ditemukan");
    if (existing._count.classSubjects > 0 || existing._count.homeroomClasses > 0) {
      throw new BadRequestException(
        "Guru masih terhubung ke kelas/mapel. Lepaskan relasinya terlebih dahulu.",
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.teacher.delete({ where: { id } });
      await tx.membership.deleteMany({
        where: { userId: existing.userId, campusId: existing.campusId },
      });
      const remaining = await tx.membership.count({
        where: { userId: existing.userId },
      });
      if (remaining === 0) {
        await tx.user.delete({ where: { id: existing.userId } });
      }
    });

    await this.audit.record({
      user,
      action: "teacher.delete",
      entity: "Teacher",
      entityId: id,
      before: existing,
    });
    return { ok: true };
  }
}
