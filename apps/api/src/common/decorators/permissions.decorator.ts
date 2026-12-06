import { SetMetadata } from "@nestjs/common";

export const PERMISSIONS_KEY = "permissions";

/**
 * Menandai endpoint dengan daftar permission yang dibutuhkan.
 * Semua permission harus dimiliki (AND).
 *
 * Contoh:
 *   @RequirePermissions("master.manage")
 */
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
