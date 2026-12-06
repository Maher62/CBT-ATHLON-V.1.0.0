import {
  BadRequestException,
  Body,
  ConflictException,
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
  IsDateString,
  IsEmail,
  IsIn,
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

const GENDERS = ["MALE", "FEMALE"] as const;
const STUDENT_STATUSES = ["ACTIVE", "GRADUATED", "TRANSFERRED", "DROPPED"] as const;
const DEFAULT_PASSWORD = "Siswa123!";

class CreateStudentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(30)
  nis!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  nisn?: string;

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
  @MinLength(8)
  @MaxLength(72)
  password?: string;

  @IsOptional()
  @IsString()
  classId?: string;

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsOptional()
  @IsIn(GENDERS)
  gender?: (typeof GENDERS)[number];

  @IsOptional()
  @IsDateString()
  birthDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @IsOptional()
  @IsString()
  campusId?: string;
}

class UpdateStudentDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  nisn?: string | null;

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
  classId?: string | null;

  @IsOptional()
  @IsString()
  departmentId?: string | null;

  @IsOptional()
  @IsIn(GENDERS)
  gender?: (typeof GENDERS)[number] | null;

  @IsOptional()
  @IsDateString()
  birthDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string | null;

  @IsOptional()
  @IsIn(STUDENT_STATUSES)
  status?: (typeof STUDENT_STATUSES)[number];
}

@Controller("master/students")
export class StudentController {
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
              { fullName: { contains: query.search, mode: "insensitive" as const } },
              { nis: { contains: query.search, mode: "insensitive" as const } },
              { nisn: { contains: query.search, mode: "insensitive" as const } },
              { user: { email: { contains: query.search, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.student.findMany({
        where,
        orderBy: { fullName: "asc" },
        skip,
        take,
        include: {
          campus: { select: { id: true, name: true } },
          class: { select: { id: true, name: true } },
          department: { select: { id: true, name: true } },
          user: { select: { id: true, email: true, username: true, status: true } },
        },
      }),
      this.prisma.student.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  @Post()
  @RequirePermissions("master.manage")
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateStudentDto,
  ) {
    const campusId = await resolveCampusId(this.prisma, user, dto.campusId);
    await this.assertReferences(campusId, dto.classId, dto.departmentId);

    const duplicate = await this.prisma.student.findFirst({
      where: { campusId, nis: dto.nis },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException("NIS sudah dipakai pada kampus ini");
    }
    if (dto.email) {
      const emailTaken = await this.prisma.user.findUnique({
        where: { email: dto.email.toLowerCase() },
        select: { id: true },
      });
      if (emailTaken) throw new ConflictException("Email sudah dipakai akun lain");
    }

    const role = dto.email
      ? await this.prisma.role.findFirst({
          where: { foundationId: user.foundationId, code: "STUDENT" },
          select: { id: true },
        })
      : null;
    if (dto.email && !role) {
      throw new BadRequestException("Role STUDENT belum tersedia pada yayasan ini");
    }

    const password = dto.password ?? DEFAULT_PASSWORD;
    const created = await this.prisma.$transaction(async (tx) => {
      let userId: string | undefined;
      if (dto.email && role) {
        const account = await tx.user.create({
          data: {
            foundationId: user.foundationId,
            email: dto.email.toLowerCase(),
            username: dto.username?.trim() || dto.email.split("@")[0],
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
        userId = account.id;
      }

      return tx.student.create({
        data: {
          userId,
          campusId,
          fullName: dto.fullName,
          nis: dto.nis,
          nisn: dto.nisn,
          classId: dto.classId,
          departmentId: dto.departmentId,
          gender: dto.gender,
          birthDate: dto.birthDate ? new Date(dto.birthDate) : undefined,
          phone: dto.phone,
          address: dto.address,
        },
        include: {
          class: { select: { name: true } },
          department: { select: { name: true } },
          user: { select: { id: true, email: true, username: true } },
        },
      });
    });

    await this.audit.record({
      user,
      action: "student.create",
      entity: "Student",
      entityId: created.id,
      after: created,
    });
    return {
      ...created,
      defaultPassword: dto.email && !dto.password ? password : undefined,
    };
  }

  @Patch(":id")
  @RequirePermissions("master.manage")
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateStudentDto,
  ) {
    const existing = await this.prisma.student.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
      include: { user: true },
    });
    if (!existing) throw new NotFoundException("Siswa tidak ditemukan");

    await this.assertReferences(
      existing.campusId,
      dto.classId ?? undefined,
      dto.departmentId ?? undefined,
    );

    if (dto.email) {
      const emailTaken = await this.prisma.user.findFirst({
        where: {
          email: dto.email.toLowerCase(),
          id: existing.userId ? { not: existing.userId } : undefined,
        },
        select: { id: true },
      });
      if (emailTaken) throw new ConflictException("Email sudah dipakai akun lain");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      let userId = existing.userId;
      if (dto.email && !userId) {
        const role = await tx.role.findFirst({
          where: { foundationId: user.foundationId, code: "STUDENT" },
          select: { id: true },
        });
        if (!role) {
          throw new BadRequestException("Role STUDENT belum tersedia pada yayasan ini");
        }
        const account = await tx.user.create({
          data: {
            foundationId: user.foundationId,
            email: dto.email.toLowerCase(),
            username: dto.username?.trim() || dto.email.split("@")[0],
            fullName: dto.fullName ?? existing.fullName,
            passwordHash: bcrypt.hashSync(DEFAULT_PASSWORD, 10),
          },
        });
        await tx.membership.create({
          data: {
            userId: account.id,
            foundationId: user.foundationId,
            campusId: existing.campusId,
            roleId: role.id,
            scope: "CAMPUS",
          },
        });
        userId = account.id;
      } else if (userId) {
        await tx.user.update({
          where: { id: userId },
          data: {
            fullName: dto.fullName,
            email: dto.email?.toLowerCase(),
            username: dto.username,
          },
        });
      }

      return tx.student.update({
        where: { id },
        data: {
          userId,
          fullName: dto.fullName,
          nisn: dto.nisn === null ? null : dto.nisn,
          classId: dto.classId === null ? null : dto.classId,
          departmentId: dto.departmentId === null ? null : dto.departmentId,
          gender: dto.gender === null ? null : dto.gender,
          birthDate:
            dto.birthDate === null
              ? null
              : dto.birthDate
                ? new Date(dto.birthDate)
                : undefined,
          phone: dto.phone === null ? null : dto.phone,
          address: dto.address === null ? null : dto.address,
          status: dto.status,
        },
        include: {
          class: { select: { name: true } },
          department: { select: { name: true } },
          user: { select: { id: true, email: true, username: true } },
        },
      });
    });

    await this.audit.record({
      user,
      action: "student.update",
      entity: "Student",
      entityId: id,
      before: existing,
      after: updated,
    });
    return updated;
  }

  @Delete(":id")
  @RequirePermissions("master.manage")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const existing = await this.prisma.student.findFirst({
      where: {
        id,
        campus: { foundationId: user.foundationId },
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
      include: { _count: { select: { attempts: true, participants: true } } },
    });
    if (!existing) throw new NotFoundException("Siswa tidak ditemukan");
    if (existing._count.attempts > 0) {
      throw new BadRequestException(
        "Siswa sudah memiliki riwayat ujian. Nonaktifkan/arsipkan sebagai gantinya.",
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.student.delete({ where: { id } });
      if (existing.userId) {
        await tx.membership.deleteMany({
          where: { userId: existing.userId, campusId: existing.campusId },
        });
        const remaining = await tx.membership.count({
          where: { userId: existing.userId },
        });
        if (remaining === 0) {
          await tx.user.delete({ where: { id: existing.userId } });
        }
      }
    });

    await this.audit.record({
      user,
      action: "student.delete",
      entity: "Student",
      entityId: id,
      before: existing,
    });
    return { ok: true };
  }

  private async assertReferences(
    campusId: string,
    classId?: string,
    departmentId?: string,
  ) {
    if (classId) {
      const found = await this.prisma.class.findFirst({
        where: { id: classId, campusId },
        select: { id: true },
      });
      if (!found) throw new BadRequestException("Kelas tidak ditemukan pada kampus ini");
    }
    if (departmentId) {
      const found = await this.prisma.department.findFirst({
        where: { id: departmentId, campusId },
        select: { id: true },
      });
      if (!found) throw new BadRequestException("Jurusan tidak ditemukan pada kampus ini");
    }
  }
}
