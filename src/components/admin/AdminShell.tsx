"use client";

import {
  ExternalLink,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  X,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { AdminUser } from "@/lib/admin/types";
import { AdminToastProvider } from "@/components/admin/toast";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/products", label: "Products", icon: Package, exact: false },
  { href: "/admin/media", label: "Media", icon: ImageIcon, exact: false },
  { href: "/admin/settings", label: "Settings", icon: Settings, exact: false },
] as const;

function isActive(pathname: string, href: string, exact: boolean) {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminShell({ user, children }: { user: AdminUser; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  async function signOut() {
    setSigningOut(true);
    try {
      await fetch("/api/admin/auth", { method: "DELETE" });
    } finally {
      router.replace("/admin/login");
      router.refresh();
    }
  }

  const initials = (user.name || user.email)
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <AdminToastProvider>
      <div className="flex min-h-dvh flex-col lg:flex-row">
        <a
          href="#admin-main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-[#22c55e] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#052e16]"
        >
          Skip to content
        </a>

        {/* Mobile top bar */}
        <header className="adm-header sticky top-0 z-40 flex items-center justify-between gap-3 px-4 py-3 lg:hidden">
          <Link href="/admin" className="flex items-center gap-2 text-sm font-semibold text-slate-50">
            <span className="grid size-7 place-items-center rounded-lg bg-[#22c55e] text-[#052e16]">
              <Zap size={15} aria-hidden />
            </span>
            Voltix Admin
          </Link>
          <button
            type="button"
            className="adm-btn adm-btn--ghost adm-btn--sm"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="admin-sidebar"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          >
            {menuOpen ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />}
          </button>
        </header>

        {/* Sidebar */}
        <aside
          id="admin-sidebar"
          className={`adm-card z-40 flex w-full shrink-0 flex-col rounded-none border-y border-r-0 lg:sticky lg:top-0 lg:h-dvh lg:w-64 lg:border-y-0 lg:border-r ${
            menuOpen ? "flex" : "hidden lg:flex"
          }`}
          style={{ borderColor: "var(--adm-border-soft)" }}
        >
          <div className="flex items-center gap-2.5 px-4 py-5">
            <span className="grid size-8 place-items-center rounded-lg bg-[#22c55e] text-[#052e16]">
              <Zap size={17} aria-hidden />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-slate-50">Voltix</p>
              <p className="adm-mono text-[11px] uppercase tracking-[0.14em] text-[#94a3b8]">
                Admin
              </p>
            </div>
          </div>

          <nav aria-label="Admin navigation" className="flex flex-1 flex-col gap-1 px-3 py-1">
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = isActive(pathname, item.href, item.exact);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="adm-nav-link"
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={17} aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto space-y-3 border-t px-3 py-4" style={{ borderColor: "var(--adm-border-soft)" }}>
            <Link
              href="/"
              target="_blank"
              rel="noreferrer"
              className="adm-nav-link text-xs"
            >
              <ExternalLink size={15} aria-hidden />
              View storefront
            </Link>
            <div className="flex items-center gap-2.5 rounded-lg border px-2.5 py-2" style={{ borderColor: "var(--adm-border-soft)" }}>
              <span
                className="adm-mono grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold"
                style={{ background: "color-mix(in srgb, #22c55e 18%, transparent)", color: "#bbf7d0" }}
                aria-hidden
              >
                {initials || "A"}
              </span>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-sm font-medium text-slate-100">{user.name}</p>
                <p className="truncate text-xs text-[#94a3b8]">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={signOut}
                disabled={signingOut}
                className="adm-btn adm-btn--ghost adm-btn--sm min-h-0 px-2 py-1.5"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut size={15} aria-hidden />
              </button>
            </div>
          </div>
        </aside>

        <main id="admin-main" className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </AdminToastProvider>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="adm-title">{title}</h1>
        {description ? <p className="adm-subtitle mt-1">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
