import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-slate-950">
      <div className="mx-auto grid min-h-screen max-w-6xl lg:grid-cols-2">
        <section className="relative hidden overflow-hidden bg-gradient-to-br from-brand-900 via-brand-700 to-brand-500 p-12 text-white lg:flex lg:flex-col lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-2 text-sm font-medium backdrop-blur">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-white text-brand-700">
                ✓
              </span>
              CBT Multi-Kampus
            </div>
            <h1 className="mt-10 text-4xl font-bold leading-tight">
              Ujian berbasis komputer yang siap dipakai lintas kampus.
            </h1>
            <p className="mt-4 max-w-md text-brand-100">
              Parity fitur GarudaCBT, ditambah isolasi data yayasan–kampus, mode offline,
              timer server, dan pengawasan realtime.
            </p>
            <ul className="mt-8 space-y-3 text-sm text-brand-50">
              <li>• 5 tipe soal, bank soal berbobot, analisis butir</li>
              <li>• Offline-first PWA + sinkronisasi jawaban</li>
              <li>• Cloudflare Tunnel + Zero Trust Access</li>
            </ul>
          </div>
          <p className="text-xs text-white/60">
            Sprint 2 — Master data akademik
          </p>
        </section>

        <section className="flex items-center justify-center bg-slate-100 p-6 sm:p-12">
          <div className="w-full max-w-md">
            <div className="mb-8 lg:hidden">
              <div className="text-2xl font-bold text-slate-900">CBT Multi-Kampus</div>
              <p className="mt-1 text-sm text-slate-500">Masuk untuk melanjutkan</p>
            </div>
            <Suspense fallback={<div className="text-sm text-slate-500">Memuat…</div>}>
              <LoginForm />
            </Suspense>
          </div>
        </section>
      </div>
    </main>
  );
}
