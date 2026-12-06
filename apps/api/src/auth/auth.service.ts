import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import bcrypt from "bcryptjs";
import { PrismaService } from "../prisma/prisma.service";
import { JwtPayload } from "../common/types";
import { LoginDto } from "./dto/login.dto";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: dto.identifier }, { username: dto.identifier }],
      },
      include: {
        memberships: {
          where: { isActive: true },
          include: {
            role: {
              include: {
                rolePermissions: { include: { permission: true } },
              },
            },
          },
        },
      },
    });

    if (!user || !bcrypt.compareSync(dto.password, user.passwordHash)) {
      throw new UnauthorizedException("Kredensial salah");
    }
    if (user.status !== "ACTIVE") {
      throw new ForbiddenException("Akun tidak aktif");
    }
    if (user.memberships.length === 0) {
      throw new ForbiddenException("Akun tidak memiliki akses kampus");
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return this.issueTokens(user.id);
  }

  async refresh(refreshToken: string) {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.config.get<string>("JWT_REFRESH_SECRET"),
      });
    } catch {
      throw new UnauthorizedException("Refresh token tidak valid");
    }
    if (payload.type !== "refresh") {
      throw new UnauthorizedException("Tipe token salah");
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user?.refreshTokenHash) {
      throw new UnauthorizedException("Sesi tidak ditemukan");
    }
    if (!bcrypt.compareSync(refreshToken, user.refreshTokenHash)) {
      // Token reuse terdeteksi: cabut sesi.
      await this.prisma.user.update({
        where: { id: user.id },
        data: { refreshTokenHash: null },
      });
      throw new UnauthorizedException("Sesi tidak valid, silakan login ulang");
    }

    return this.issueTokens(user.id);
  }

  async logout(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshTokenHash: null },
    });
    return { ok: true };
  }

  async me(userId: string) {
    const profile = await this.loadProfile(userId);
    return profile;
  }

  private async issueTokens(userId: string) {
    const profile = await this.loadProfile(userId);

    const base = {
      sub: profile.id,
      foundationId: profile.foundationId,
      campusId: profile.campusId,
      role: profile.role,
      permissions: profile.permissions,
    };

    const accessToken = await this.jwt.signAsync(
      { ...base, type: "access" } satisfies JwtPayload,
      {
        secret: this.config.get<string>("JWT_ACCESS_SECRET"),
        expiresIn: this.config.get<string>("JWT_ACCESS_TTL", "15m") as never,
      },
    );
    const refreshToken = await this.jwt.signAsync(
      { ...base, type: "refresh" } satisfies JwtPayload,
      {
        secret: this.config.get<string>("JWT_REFRESH_SECRET"),
        expiresIn: this.config.get<string>("JWT_REFRESH_TTL", "7d") as never,
      },
    );

    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshTokenHash: bcrypt.hashSync(refreshToken, 10) },
    });

    return { accessToken, refreshToken, user: profile };
  }

  private async loadProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberships: {
          where: { isActive: true },
          include: {
            role: {
              include: {
                rolePermissions: { include: { permission: true } },
              },
            },
          },
        },
      },
    });

    if (!user) throw new UnauthorizedException("Pengguna tidak ditemukan");

    const membership = user.memberships[0];
    if (!membership) throw new ForbiddenException("Akun tidak memiliki akses kampus");

    return {
      id: user.id,
      foundationId: user.foundationId,
      campusId: membership.campusId,
      role: membership.role.code,
      permissions: membership.role.rolePermissions.map((rp) => rp.permission.code),
      fullName: user.fullName,
      email: user.email,
      username: user.username,
      status: user.status,
    };
  }
}
