import { Controller, Get, Query } from "@nestjs/common";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AuthenticatedUser } from "../common/types";
import { PrismaService } from "../prisma/prisma.service";

interface Option {
  value: string;
  label: string;
  meta?: Record<string, unknown>;
}

@Controller("master")
export class MasterController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("campuses")
  campuses(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.campus.findMany({
      where: {
        foundationId: user.foundationId,
        ...(user.campusId ? { id: user.campusId } : {}),
      },
      orderBy: { name: "asc" },
    });
  }

  @Get("roles")
  roles(@CurrentUser() user: AuthenticatedUser) {
    return this.prisma.role.findMany({
      where: { foundationId: user.foundationId },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, isSystem: true },
    });
  }

  /**
   * Satu endpoint untuk semua dropdown master data, agar form di web cukup
   * sekali fetch. Tenant otomatis dibatasi dari JWT.
   */
  @Get("options")
  async options(@CurrentUser() user: AuthenticatedUser): Promise<{
    campuses: Option[];
    classes: Option[];
    subjects: Option[];
    departments: Option[];
    teachers: Option[];
    academicYears: Option[];
    roles: Option[];
    questionBanks: Option[];
  }> {
    const scope = user.campusId
      ? { campusId: user.campusId }
      : { campus: { foundationId: user.foundationId } };

    const [
      campuses,
      classes,
      subjects,
      departments,
      teachers,
      academicYears,
      roles,
      questionBanks,
    ] = await Promise.all([
        this.prisma.campus.findMany({
          where: {
            foundationId: user.foundationId,
            ...(user.campusId ? { id: user.campusId } : {}),
          },
          orderBy: { name: "asc" },
        }),
        this.prisma.class.findMany({
          where: scope,
          orderBy: [{ level: "asc" }, { name: "asc" }],
        }),
        this.prisma.subject.findMany({
          where: scope,
          orderBy: { name: "asc" },
        }),
        this.prisma.department.findMany({
          where: scope,
          orderBy: { name: "asc" },
        }),
        this.prisma.teacher.findMany({
          where: scope,
          orderBy: { user: { fullName: "asc" } },
          include: { user: { select: { fullName: true } } },
        }),
        this.prisma.academicYear.findMany({
          where: scope,
          orderBy: { startDate: "desc" },
        }),
        this.prisma.role.findMany({
          where: { foundationId: user.foundationId },
          orderBy: { name: "asc" },
        }),
        this.prisma.questionBank.findMany({
          where: {
            campus: { foundationId: user.foundationId },
            ...(user.campusId ? { campusId: user.campusId } : {}),
            isActive: true,
          },
          orderBy: { title: "asc" },
          select: { id: true, code: true, title: true, subject: { select: { name: true } } },
        }),
      ]);

    return {
      campuses: campuses.map((c) => ({ value: c.id, label: `${c.name} (${c.code})` })),
      classes: classes.map((c) => ({
        value: c.id,
        label: c.name,
        meta: { level: c.level },
      })),
      subjects: subjects.map((s) => ({
        value: s.id,
        label: `${s.code} — ${s.name}`,
      })),
      departments: departments.map((d) => ({
        value: d.id,
        label: d.name,
        meta: { code: d.code },
      })),
      teachers: teachers.map((t) => ({
        value: t.id,
        label: t.user.fullName,
      })),
      academicYears: academicYears.map((y) => ({
        value: y.id,
        label: y.name,
        meta: { isActive: y.isActive },
      })),
      roles: roles.map((r) => ({
        value: r.id,
        label: r.name,
        meta: { code: r.code },
      })),
      questionBanks: questionBanks.map((b) => ({
        value: b.id,
        label: `${b.code} — ${b.title}`,
        meta: { subject: b.subject?.name ?? null },
      })),
    };
  }
}
