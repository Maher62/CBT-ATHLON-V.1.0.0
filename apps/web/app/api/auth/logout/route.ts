import { NextResponse, type NextRequest } from "next/server";
import { API_URL } from "@/lib/api";

export async function POST(request: NextRequest) {
  const token = request.cookies.get("access_token")?.value;

  if (token) {
    await fetch(`${API_URL}/auth/logout`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
    }).catch(() => undefined);
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.delete("access_token");
  response.cookies.delete("refresh_token");
  return response;
}
