export const API_URL =
  process.env.WEB_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export interface ApiEnvelope<T> {
  data: T;
  meta?: unknown;
  error?: { code: string; message: string; details?: unknown } | null;
}

export async function apiServer<T>(
  path: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  const json = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (!res.ok || !json || json.error) {
    const message = json?.error?.message ?? `Permintaan gagal (${res.status})`;
    throw new Error(message);
  }

  return json.data;
}
