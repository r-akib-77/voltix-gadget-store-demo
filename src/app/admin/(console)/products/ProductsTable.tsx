"use client";

import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  PackageSearch,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { useAdminToast } from "@/components/admin/toast";
import { ApiError, api } from "@/lib/admin/api";
import { discountPercent, formatBdt } from "@/lib/admin/format";
import { CATEGORY_OPTIONS, type AdminProduct, type Paginated } from "@/lib/admin/types";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "name", label: "Name A–Z" },
] as const;

export function ProductsTable({ canDelete }: { canDelete: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const toast = useAdminToast();

  const page = Number(searchParams.get("page") ?? "1") || 1;
  const search = searchParams.get("search") ?? "";
  const category = searchParams.get("category") ?? "";
  const sort = searchParams.get("sort") ?? "newest";

  const [searchInput, setSearchInput] = useState(search);
  const [data, setData] = useState<Paginated<AdminProduct> | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AdminProduct | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [, startTransition] = useTransition();

  const query = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", "10");
    if (search) params.set("search", search);
    if (category) params.set("category", category);
    if (sort) params.set("sort", sort);
    return params.toString();
  }, [page, search, category, sort]);

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailure(null);
    api<Paginated<AdminProduct>>(`/api/admin/products?${query}`, { signal: controller.signal })
      .then((result) => setData(result))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setFailure(error instanceof ApiError ? error.message : "Could not load products.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [query]);

  const setParams = useCallback(
    (changes: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(changes)) {
        if (value == null || value === "") params.delete(key);
        else params.set(key, value);
      }
      if (!("page" in changes)) params.delete("page");
      const next = params.toString();
      startTransition(() => router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false }));
    },
    [pathname, router, searchParams]
  );

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await api(`/api/admin/products/${encodeURIComponent(pendingDelete.id)}`, { method: "DELETE" });
      toast.success(`Deleted "${pendingDelete.name}".`);
      setPendingDelete(null);
      const isLastRowOnPage = data?.items.length === 1 && page > 1;
      if (isLastRowOnPage) setParams({ page: String(page - 1) });
      else setData((current) => (current ? { ...current, items: current.items.filter((p) => p.id !== pendingDelete.id) } : current));
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not delete the product.");
    } finally {
      setDeleting(false);
    }
  }

  const pagination = data?.pagination;
  const items = data?.items ?? [];

  return (
    <>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setParams({ search: searchInput.trim() || null });
          }}
          className="relative min-w-0 flex-1 sm:max-w-xs"
          role="search"
        >
          <label htmlFor="product-search" className="sr-only">
            Search products
          </label>
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]"
            aria-hidden
          />
          <input
            id="product-search"
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Name, brand or slug"
            className="adm-input pl-9"
          />
        </form>

        <label className="sr-only" htmlFor="product-category">
          Filter by category
        </label>
        <select
          id="product-category"
          className="adm-select sm:w-44"
          value={category}
          onChange={(event) => setParams({ category: event.target.value || null })}
        >
          <option value="">All categories</option>
          {CATEGORY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <label className="sr-only" htmlFor="product-sort">
          Sort products
        </label>
        <select
          id="product-sort"
          className="adm-select sm:w-44"
          value={sort}
          onChange={(event) => setParams({ sort: event.target.value })}
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <Link href="/admin/products/new" className="adm-btn adm-btn--primary sm:ml-auto">
          <Plus size={15} aria-hidden />
          New product
        </Link>
      </div>

      <div className="adm-card overflow-hidden">
        {loading ? (
          <div className="flex items-center gap-2 px-4 py-10 text-sm text-[#94a3b8]" role="status">
            <Loader2 size={15} className="animate-spin" aria-hidden />
            Loading products…
          </div>
        ) : failure ? (
          <div className="px-4 py-10 text-center">
            <p className="text-sm text-[#fca5a5]" role="alert">
              {failure}
            </p>
            <button type="button" className="adm-btn adm-btn--outline adm-btn--sm mt-3" onClick={() => router.refresh()}>
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <PackageSearch size={22} className="mx-auto text-[#64748b]" aria-hidden />
            <p className="mt-2 text-sm text-slate-200">No products match these filters.</p>
            <p className="mt-1 text-xs text-[#94a3b8]">
              {search || category ? "Try clearing the search or category." : "Add your first product to get started."}
            </p>
            <Link href="/admin/products/new" className="adm-btn adm-btn--primary adm-btn--sm mt-4">
              <Plus size={14} aria-hidden />
              New product
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto adm-scroll">
            <table className="adm-table">
              <caption className="sr-only">Catalogue products</caption>
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Category</th>
                  <th scope="col">Price</th>
                  <th scope="col">Stock</th>
                  <th scope="col">Flags</th>
                  <th scope="col" className="text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((product) => {
                  const off = discountPercent(product.price, product.originalPrice);
                  return (
                    <tr key={product.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={product.image}
                            alt=""
                            width={40}
                            height={40}
                            loading="lazy"
                            className="size-10 shrink-0 rounded-lg border object-cover"
                            style={{ borderColor: "var(--adm-border-soft)" }}
                          />
                          <div className="min-w-0">
                            <Link
                              href={`/admin/products/${encodeURIComponent(product.id)}`}
                              className="block truncate font-medium text-slate-100 hover:text-[#86efac]"
                            >
                              {product.name}
                            </Link>
                            <p className="adm-mono truncate text-xs text-[#94a3b8]">
                              {product.brand} · {product.slug}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="text-[#cbd5e1] capitalize">{product.category}</td>
                      <td>
                        <p className="adm-mono text-slate-100">{formatBdt(product.price)}</p>
                        {off != null ? (
                          <p className="adm-mono text-xs text-[#94a3b8] line-through">
                            {formatBdt(product.originalPrice ?? 0)}
                          </p>
                        ) : null}
                      </td>
                      <td>
                        <span className={`adm-chip ${product.inStock ? "adm-chip--accent" : "adm-chip--danger"}`}>
                          {product.inStock ? "In stock" : "Out of stock"}
                        </span>
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-1">
                          {product.featured ? <span className="adm-chip">Featured</span> : null}
                          {product.bestseller ? <span className="adm-chip">Bestseller</span> : null}
                          {!product.featured && !product.bestseller ? (
                            <span className="text-xs text-[#64748b]">—</span>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            href={`/admin/products/${encodeURIComponent(product.id)}`}
                            className="adm-btn adm-btn--ghost adm-btn--sm min-h-0 px-2 py-1.5"
                            aria-label={`Edit ${product.name}`}
                          >
                            <Pencil size={14} aria-hidden />
                          </Link>
                          {canDelete ? (
                            <button
                              type="button"
                              onClick={() => setPendingDelete(product)}
                              className="adm-btn adm-btn--ghost adm-btn--sm min-h-0 px-2 py-1.5"
                              style={{ color: "#fca5a5" }}
                              aria-label={`Delete ${product.name}`}
                            >
                              <Trash2 size={14} aria-hidden />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pagination && pagination.total > 0 ? (
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-[#94a3b8]"
            style={{ borderColor: "var(--adm-border-soft)" }}
          >
            <p className="adm-mono">
              {(pagination.page - 1) * pagination.limit + 1}–
              {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="adm-btn adm-btn--outline adm-btn--sm min-h-0 px-2 py-1.5"
                onClick={() => setParams({ page: String(pagination.page - 1) })}
                disabled={pagination.page <= 1 || loading}
                aria-label="Previous page"
              >
                <ChevronLeft size={14} aria-hidden />
              </button>
              <span className="adm-mono px-1">
                {pagination.page} / {pagination.totalPages}
              </span>
              <button
                type="button"
                className="adm-btn adm-btn--outline adm-btn--sm min-h-0 px-2 py-1.5"
                onClick={() => setParams({ page: String(pagination.page + 1) })}
                disabled={pagination.page >= pagination.totalPages || loading}
                aria-label="Next page"
              >
                <ChevronRight size={14} aria-hidden />
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <ConfirmDialog
        open={pendingDelete != null}
        title="Delete product?"
        description={
          <>
            <span className="font-medium text-slate-100">{pendingDelete?.name}</span> will be removed
            from the catalogue. Its product page will start returning 404. This cannot be undone.
          </>
        }
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
