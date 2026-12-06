import { cookies } from "next/headers";
import { apiServer } from "./api";

export interface SessionUser {
  id: string;
  foundationId: string;
  campusId: string | null;
  role: string;
  permissions: string[];
  fullName: string;
  email: string;
  username: string;
  status: string;
}

export async function getAccessToken(): Promise<string | null> {
  const store = await cookies();
  return store.get("access_token")?.value ?? null;
}

export async function getSession(): Promise<SessionUser | null> {
  const token = await getAccessToken();
  if (!token) return null;
  try {
    return await apiServer<SessionUser>("/auth/me", token);
  } catch {
    return null;
  }
}
