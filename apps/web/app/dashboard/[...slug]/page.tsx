import Link from "next/link";
import { titleFromSlug } from "@/lib/menu";

export default async function ComingSoonPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const title = titleFromSlug(slug);
  const breadcrumb = slug
    .map((part) =>
      part
        .split("-")
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(" "),
    )
    .join(" / ");

  return (
    <div className="mx-auto max-w-3xl">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="text-xs font-medium uppercase tracking-wider text-brand-600">
          {breadcrumb}
        </div>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">{title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Modul ini sudah terdaftar dalam struktur menu parity GarudaCBT dan sedang
          menunggu sprint implementasinya. Fondasi autentikasi, tenant, dan RBAC
          sudah aktif.
        </p>

        <div className="mt-6 rounded-xl bg-slate-50 p-5">
          <div className="text-sm font-semibold text-slate-800">Rencana sprint</div>
          <ul className="mt-2 space-y-1 text-sm text-slate-600">
            <li>• Sprint 3 — Master data akademik</li>
            <li>• Sprint 4–5 — Bank soal, paket, jadwal</li>
            <li>• Sprint 6–7 — Engine ujian + offline + pengawasan</li>
            <li>• Sprint 8–9 — Penilaian, analisis, laporan, cetak</li>
          </ul>
        </div>

        <div className="mt-6 flex gap-3">
          <Link
            href="/dashboard"
            className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Kembali ke Dashboard
          </Link>
          <a
            href="https://github.com/garudacbt/cbt"
            target="_blank"
            rel="noreferrer"
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Referensi GarudaCBT
          </a>
        </div>
      </div>
    </div>
  );
}
