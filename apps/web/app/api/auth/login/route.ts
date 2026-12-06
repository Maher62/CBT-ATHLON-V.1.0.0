import { NextResponse, type NextRequest } from "next/server";
import { API_URL } from "@/lib/api";

interface LoginBody {
  identifier?: string;
  password?: string;
}

export async function POST(request: NextRequest) {
  let body: LoginBody;
  try {
    body = (await request.json()) as LoginBody;
  } catch {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Body tidak valid" } },
      { status: 400 },
    );
  }

  if (!body.identifier || !body.password) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Identifier dan password wajib diisi" } },
      { status: 400 },
    );
  }

  const upstream = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier: body.identifier, password: body.password }),
    cache: "no-store",
  });

  const json = (await upstream.json().catch(() => null)) as
    | {
        data?: {
          accessToken: string;
          refreshToken: string;
          user: Record<string, unknown>;
        };
        error?: { code: string; message: string };
      }
    | null;

  if (!upstream.ok || !json?.data) {
    return NextResponse.json(
      json ?? { error: { code: "UPSTREAM_ERROR", message: "Gagal menghubungi server" } },
      { status: upstream.status },
    );
  }

  const response = NextResponse.json({ user: json.data.user });
  const isProd = process.env.NODE_ENV === "production";

  response.cookies.set("access_token", json.data.accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 60 * 15,
  });
  response.cookies.set("refresh_token", json.data.refreshToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  return response;
}
