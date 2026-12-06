export interface JwtPayload {
  sub: string;
  foundationId: string;
  campusId: string | null;
  role: string;
  permissions: string[];
  type: "access" | "refresh";
}

export interface AuthenticatedUser {
  userId: string;
  foundationId: string;
  campusId: string | null;
  role: string;
  permissions: string[];
}

export interface AuthenticatedRequest {
  user: AuthenticatedUser;
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
}
