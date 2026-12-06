export function proxyUrl(path: string): string {
  return `/api/proxy${path}`;
}

/**
 * Memanggil API melalui proxy route yang menempelkan token httpOnly.
 * Otomatis membuka envelope `{ data, meta, error }` milik API.
 */
export async function proxyRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { ...(init?.headers as Record<string, string>) };
  if (!(init?.body instanceof FormData) && !headers["content-type"]) {
    headers["content-type"] = "application/json";
  }

  const response = await fetch(proxyUrl(path), {
    ...init,
    headers,
    cache: "no-store",
  });

  if (response.status === 401 && typeof window !== "undefined") {
    window.location.href = "/login";
    throw new Error("Sesi berakhir");
  }

  const json = (await response.json().catch(() => null)) as
    | { data?: T; error?: { message?: string } }
    | null;

  if (!response.ok || !json || json.error) {
    throw new Error(json?.error?.message ?? `Permintaan gagal (${response.status})`);
  }

  return json.data as T;
}

export interface LookupOption {
  value: string;
  label: string;
  meta?: Record<string, unknown>;
}

export type MasterOptions = Record<string, LookupOption[]>;
