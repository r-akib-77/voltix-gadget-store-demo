import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgePercent,
  Boxes,
  Image as ImageIcon,
  PackageX,
  Star,
} from "lucide-react";
import { PageHeader } from "@/components/admin/AdminShell";
import { getDb } from "@/db/client";
import { getAdminStats } from "@/lib/products/repository";
import { listRecentActivity } from "@/lib/media/repository";
import { formatBytes, timeAgo } from "@/lib/admin/format";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const ACTION_TONE: Record<string, string> = {
  create: "#86efac",
  update: "#93c5fd",
  delete: "#fca5a5",
};

export default async function AdminDashboardPage() {
  const db = await getDb();
  const [stats, recent] = await Promise.all([getAdminStats(db), listRecentActivity(db, 12)]);

  const kpis = [
    {
      label: "Products",
      value: stats.productCount,
      hint: "in catalogue",
      icon: Boxes,
      href: "/admin/products",
    },
    {
      label: "Featured",
      value: stats.featuredCount,
      hint: "on the homepage",
      icon: Star,
      href: "/admin/products?featured=1",
    },
    {
      label: "Out of stock",
      value: stats.outOfStock,
      hint: "need restocking",
      icon: PackageX,
      href: "/admin/products",
    },
    {
      label: "Discounted",
      value: stats.discounted,
      hint: "below original price",
      icon: BadgePercent,
      href: "/admin/products",
    },
    {
      label: "Media",
      value: stats.mediaCount,
      hint: `${formatBytes(stats.mediaBytes)} stored`,
      icon: ImageIcon,
      href: "/admin/media",
    },
  ];

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Catalogue health, media library and the latest console activity."
        actions={
          <>
            <Link href="/admin/products/new" className="adm-btn adm-btn--primary">
              New product
            </Link>
            <Link href="/admin/media" className="adm-btn adm-btn--outline">
              Media library
            </Link>
          </>
        }
      />

      <section aria-label="Key metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.label}
              href={kpi.href}
              className="adm-card group p-4 transition-colors hover:border-[#475569]"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#94a3b8]">
                  {kpi.label}
                </p>
                <Icon size={16} className="text-[#64748b]" aria-hidden />
              </div>
              <p className="adm-mono mt-2 text-2xl font-semibold text-slate-50">{kpi.value}</p>
              <p className="mt-0.5 text-xs text-[#94a3b8]">{kpi.hint}</p>
            </Link>
          );
        })}
      </section>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <section className="adm-card lg:col-span-2">
          <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: "var(--adm-border-soft)" }}>
            <h2 className="text-sm font-semibold text-slate-100">Recent activity</h2>
            <span className="adm-mono text-xs text-[#94a3b8]">{recent.length} events</span>
          </div>
          {recent.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm text-[#94a3b8]">No activity recorded yet.</p>
              <p className="mt-1 text-xs text-[#64748b]">
                Creating or editing a product logs an entry here.
              </p>
            </div>
          ) : (
            <ul className="adm-divide">
              {recent.map((entry) => (
                <li key={entry.id} className="flex items-start gap-3 px-4 py-3">
                  <span
                    className="mt-1.5 size-1.5 shrink-0 rounded-full"
                    style={{ background: ACTION_TONE[entry.action] ?? "#94a3b8" }}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-slate-200">
                      {entry.summary || `${entry.action} ${entry.entity}`}
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748b]">
                      {entry.actorEmail ?? "system"} · {entry.entity}
                      {entry.entityId ? ` · ${entry.entityId}` : ""}
                    </p>
                  </div>
                  <time className="adm-mono shrink-0 text-xs text-[#94a3b8]">
                    {timeAgo(entry.createdAt)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="adm-card flex flex-col">
          <div className="border-b px-4 py-3" style={{ borderColor: "var(--adm-border-soft)" }}>
            <h2 className="text-sm font-semibold text-slate-100">Quick actions</h2>
          </div>
          <div className="adm-divide flex-1">
            {[
              { href: "/admin/products/new", label: "Create a product", hint: "Add an item to the catalogue" },
              { href: "/admin/media", label: "Upload images", hint: "Drag files into the library" },
              { href: "/admin/products", label: "Manage inventory", hint: "Search, edit, restock" },
              { href: "/admin/settings", label: "Account settings", hint: "Change your password" },
            ].map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#232d44]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-100">{action.label}</p>
                  <p className="text-xs text-[#94a3b8]">{action.hint}</p>
                </div>
                <ArrowRight size={15} className="shrink-0 text-[#64748b]" aria-hidden />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
