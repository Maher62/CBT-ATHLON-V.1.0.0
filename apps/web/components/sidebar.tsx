"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { MENU_GROUPS } from "@/lib/menu";

export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <div className="text-sm font-bold text-slate-900">CBT Multi-Kampus</div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700"
        >
          {open ? "Tutup" : "Menu"}
        </button>
      </div>

      {open ? (
        <button
          type="button"
          aria-label="Tutup menu"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform overflow-y-auto bg-brand-900 text-white transition-transform lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="border-b border-white/10 px-5 py-5">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-lg font-black text-brand-700">
              ✓
            </span>
            <div>
              <div className="text-sm font-bold leading-tight">CBT Multi-Kampus</div>
              <div className="text-[11px] text-brand-100/70">Yayasan Demo</div>
            </div>
          </div>
        </div>

        <nav className="space-y-5 px-3 py-5">
          {MENU_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-brand-100/50">
                {group.title}
              </div>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const active =
                    pathname === item.href ||
                    (item.href !== "/dashboard" && pathname.startsWith(item.href));
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className={`block rounded-lg px-3 py-2 text-sm transition ${
                          active
                            ? "bg-white text-brand-800 font-semibold"
                            : "text-brand-50/85 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="px-5 py-5 text-[11px] leading-relaxed text-brand-100/50">
          Parity GarudaCBT · Sprint 2
        </div>
      </aside>
    </>
  );
}
