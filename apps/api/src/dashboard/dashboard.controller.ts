import { Controller, Get } from "@nestjs/common";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AuthenticatedUser } from "../common/types";
import { PrismaService } from "../prisma/prisma.service";

@Controller("dashboard")
export class DashboardController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("summary")
  async summary(@CurrentUser() user: AuthenticatedUser) {
    const campusFilter = user.campusId ? { campusId: user.campusId } : {};
    const scheduleCampusFilter = user.campusId
      ? { campusId: user.campusId }
      : { campus: { foundationId: user.foundationId } };

    const [
      students,
      teachers,
      questionBanks,
      questions,
      schedules,
      attemptsInProgress,
      submitted,
    ] = await Promise.all([
      this.prisma.student.count({ where: campusFilter }),
      this.prisma.teacher.count({ where: campusFilter }),
      this.prisma.questionBank.count({ where: campusFilter }),
      this.prisma.question.count({
        where: { bank: { campus: { foundationId: user.foundationId } } },
      }),
      this.prisma.examSchedule.count({ where: scheduleCampusFilter }),
      this.prisma.examAttempt.count({
        where: { status: "IN_PROGRESS", schedule: scheduleCampusFilter },
      }),
      this.prisma.examAttempt.count({
        where: {
          status: { in: ["SUBMITTED", "GRADING", "GRADED"] },
          schedule: scheduleCampusFilter,
        },
      }),
    ]);

    return {
      students,
      teachers,
      questionBanks,
      questions,
      schedules,
      attemptsInProgress,
      submitted,
    };
  }

  @Get("recent-activity")
  async recentActivity(@CurrentUser() user: AuthenticatedUser) {
    const logs = await this.prisma.auditLog.findMany({
      where: {
        foundationId: user.foundationId,
        ...(user.campusId ? { campusId: user.campusId } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    return logs;
  }
}
