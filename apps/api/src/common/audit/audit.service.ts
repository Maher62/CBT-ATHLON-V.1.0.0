import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuthenticatedUser } from "../types";

export interface AuditInput {
  user: AuthenticatedUser;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: AuditInput): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          foundationId: input.user.foundationId,
          campusId: input.user.campusId,
          actorId: input.user.userId,
          action: input.action,
          entity: input.entity,
          entityId: input.entityId ?? null,
          before: this.toJson(input.before),
          after: this.toJson(input.after),
          ip: input.ip ?? null,
          userAgent: input.userAgent ?? null,
        },
      });
    } catch (error) {
      // Audit tidak boleh menggagalkan operasi utama; cukup catat di log proses.
      // eslint-disable-next-line no-console
      console.error("[audit] gagal mencatat log", error);
    }
  }

  private toJson(value: unknown): Prisma.InputJsonValue | undefined {
    if (value === undefined || value === null) return undefined;
    try {
      return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
    } catch {
      return undefined;
    }
  }
}
