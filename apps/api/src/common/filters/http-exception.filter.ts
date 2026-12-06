import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Response } from "express";

const CODE_BY_STATUS: Record<number, string> = {
  400: "VALIDATION_ERROR",
  401: "UNAUTHENTICATED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  429: "RATE_LIMITED",
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const prisma = this.mapPrismaError(exception);
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : (prisma?.status ?? HttpStatus.INTERNAL_SERVER_ERROR);

    let message = "Terjadi kesalahan pada server";
    let details: unknown;

    if (prisma) {
      message = prisma.message;
    } else if (exception instanceof HttpException) {
      const payload = exception.getResponse();
      if (typeof payload === "string") {
        message = payload;
      } else if (payload && typeof payload === "object") {
        const p = payload as Record<string, unknown>;
        message = Array.isArray(p.message)
          ? (p.message as string[]).join(", ")
          : String(p.message ?? exception.message);
        details = p.details;
      }
    } else {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }

    response.status(status).json({
      data: null,
      meta: null,
      error: {
        code: prisma?.code ?? CODE_BY_STATUS[status] ?? "INTERNAL_ERROR",
        message,
        details,
      },
    });
  }

  /**
   * Menerjemahkan error Prisma yang umum menjadi respons API yang ramah.
   */
  private mapPrismaError(
    exception: unknown,
  ): { status: number; code: string; message: string } | null {
    if (!exception || typeof exception !== "object") return null;
    const err = exception as { name?: string; code?: string; meta?: unknown };
    if (err.name !== "PrismaClientKnownRequestError") return null;

    switch (err.code) {
      case "P2002":
        return {
          status: HttpStatus.CONFLICT,
          code: "CONFLICT",
          message: "Data dengan nilai unik tersebut sudah ada",
        };
      case "P2003":
        return {
          status: HttpStatus.BAD_REQUEST,
          code: "VALIDATION_ERROR",
          message: "Data masih direferensikan oleh data lain",
        };
      case "P2025":
        return {
          status: HttpStatus.NOT_FOUND,
          code: "NOT_FOUND",
          message: "Data tidak ditemukan",
        };
      default:
        return null;
    }
  }
}
