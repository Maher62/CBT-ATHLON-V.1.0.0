import { BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "./types";

/**
 * Menentukan kampus aktif untuk operasi tulis.
 *
 * - Pengguna ber-scope kampus selalu terkunci ke kampusnya sendiri.
 * - Pengguna yayasan (campusId null) boleh memilih kampus, dan jika tidak
 *   memilih akan memakai kampus pertama pada yayasan tersebut.
 */
export async function resolveCampusId(
  prisma: PrismaService,
  user: AuthenticatedUser,
  requestedCampusId?: string | null,
): Promise<string> {
  if (user.campusId) return user.campusId;

  if (requestedCampusId) {
    const campus = await prisma.campus.findFirst({
      where: { id: requestedCampusId, foundationId: user.foundationId },
      select: { id: true },
    });
    if (!campus) {
      throw new BadRequestException("Kampus tidak ditemukan pada yayasan ini");
    }
    return campus.id;
  }

  const first = await prisma.campus.findFirst({
    where: { foundationId: user.foundationId },
    orderBy: { name: "asc" },
    select: { id: true },
  });
  if (!first) {
    throw new BadRequestException("Belum ada kampus pada yayasan ini");
  }
  return first.id;
}

/**
 * Filter kampus untuk query baca, mendukung filter opsional dari query string.
 */
export function campusScope(
  user: AuthenticatedUser,
  requestedCampusId?: string | null,
): { campusId?: string } {
  if (user.campusId) return { campusId: user.campusId };
  if (requestedCampusId) return { campusId: requestedCampusId };
  return {};
}

export function ensureFoundationCampus(
  user: AuthenticatedUser,
  campusId: string,
  entityCampusId: string,
) {
  // Placeholder untuk pemeriksaan eksplisit jika dibutuhkan di masa depan.
  return user && campusId === entityCampusId;
}
