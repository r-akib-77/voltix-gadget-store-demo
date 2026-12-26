"use client";

import {
  Check,
  Copy,
  ImageUp,
  Loader2,
  Search,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { useAdminToast } from "@/components/admin/toast";
import { ApiError, api } from "@/lib/admin/api";
import { formatBytes, formatDateTime } from "@/lib/admin/format";
import { MAX_FILE_BYTES, MAX_REQUEST_BYTES } from "@/lib/media/validate";
import type { MediaItem, Paginated } from "@/lib/admin/types";

const ACCEPTED = "image/jpeg,image/png,image/webp";
const ALLOWED_EXT = /\.(jpe?g|png|webp)$/i;

interface UploadState {
  name: string;
  status: "queued" | "uploading" | "done" | "error";
  message?: string;
}

export function MediaLibrary({ canDelete }: { canDelete: boolean }) {
  const toast = useAdminToast();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [pagination, setPagination] = useState<Paginated<MediaItem>["pagination"] | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [sort, setSort] = useState("newest");
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploads, setUploads] = useState<UploadState[]>([]);
  const [pendingDelete, setPendingDelete] = useState<MediaItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editingAlt, setEditingAlt] = useState<{ id: string; value: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  const query = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: "24", sort });
    if (search) params.set("search", search);
    return params.toString();
  }, [page, search, sort]);

  const load = useCallback(
    (signal?: AbortSignal) => {
      setLoading(true);
      setFailure(null);
      return api<Paginated<MediaItem>>(`/api/admin/uploads?${query}`, { signal })
        .then((result) => {
          setItems(result.items);
          setPagination(result.pagination);
        })
        .catch((error: unknown) => {
          if (signal?.aborted) return;
          setFailure(error instanceof ApiError ? error.message : "Could not load the media library.");
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        });
    },
    [query]
  );

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const uploadFiles = useCallback(
    async (fileList: File[]) => {
      if (fileList.length === 0) return;

      const images = fileList.filter((file) => ACCEPTED.split(",").includes(file.type) || ALLOWED_EXT.test(file.name));
      const rejected = fileList.length - images.length;
      if (rejected > 0) {
        toast.error(`${rejected} file${rejected === 1 ? "" : "s"} skipped: only JPEG, PNG and WebP are allowed.`);
      }
      if (images.length === 0) return;

      const tooBig = images.filter((file) => file.size > MAX_FILE_BYTES);
      if (tooBig.length > 0) {
        toast.error(`${tooBig[0].name} exceeds the 5 MB per-image limit.`);
        return;
      }

      // Send in batches so the 10 MB per-request cap is never exceeded.
      const batches: File[][] = [];
      let current: File[] = [];
      let currentBytes = 0;
      for (const file of images) {
        if (current.length > 0 && (current.length >= 5 || currentBytes + file.size > MAX_REQUEST_BYTES)) {
          batches.push(current);
          current = [];
          currentBytes = 0;
        }
        current.push(file);
        currentBytes += file.size;
      }
      if (current.length > 0) batches.push(current);

      setUploads(images.map((file) => ({ name: file.name, status: "queued" as const })));

      for (const batch of batches) {
        setUploads((current) =>
          current.map((entry) =>
            batch.some((file) => file.name === entry.name) ? { ...entry, status: "uploading" } : entry
          )
        );
        const body = new FormData();
        for (const file of batch) body.append("file", file);
        try {
          const result = await api<{ items: MediaItem[]; storage: string }>("/api/admin/uploads", {
            method: "POST",
            body,
          });
          setUploads((current) =>
            current.map((entry) =>
              batch.some((file) => file.name === entry.name) ? { ...entry, status: "done" as const } : entry
            )
          );
          toast.success(
            `Uploaded ${result.items.length} image${result.items.length === 1 ? "" : "s"} to ${
              result.storage === "r2" ? "R2" : "local storage"
            }.`
          );
        } catch (error) {
          const message = error instanceof ApiError ? error.message : "Upload failed.";
          setUploads((current) =>
            current.map((entry) =>
              batch.some((file) => file.name === entry.name)
                ? { ...entry, status: "error" as const, message }
                : entry
            )
          );
          toast.error(message);
        }
      }

      setPage(1);
      await load();
      window.setTimeout(() => setUploads([]), 4000);
    },
    [load, toast]
  );

  function onDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    void uploadFiles(Array.from(event.dataTransfer.files));
  }

  async function copyPath(item: MediaItem) {
    try {
      await navigator.clipboard.writeText(item.path);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      toast.error("Clipboard access was blocked by the browser.");
    }
  }

  async function saveAlt(item: MediaItem) {
    if (!editingAlt || editingAlt.id !== item.id) return;
    const value = editingAlt.value.trim();
    try {
      await api(`/api/admin/uploads/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ alt: value }),
      });
      setItems((current) => current.map((row) => (row.id === item.id ? { ...row, alt: value } : row)));
      setEditingAlt(null);
      toast.success("Alt text saved.");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not save alt text.");
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await api(`/api/admin/uploads/${encodeURIComponent(pendingDelete.id)}`, { method: "DELETE" });
      toast.success("Image deleted.");
      setPendingDelete(null);
      if (items.length === 1 && page > 1) setPage(page - 1);
      else await load();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not delete the image.");
    } finally {
      setDeleting(false);
    }
  }

  const totalLabel = pagination ? `${pagination.total} image${pagination.total === 1 ? "" : "s"}` : "…";

  return (
    <>
      <div
        onDragEnter={(event) => {
          event.preventDefault();
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          event.preventDefault();
          dragDepth.current -= 1;
          if (dragDepth.current <= 0) setDragging(false);
        }}
        onDrop={onDrop}
        className="adm-card relative mb-4 px-4 py-6 text-center transition-colors"
        style={{
          borderStyle: "dashed",
          borderColor: dragging ? "var(--adm-accent)" : "var(--adm-border)",
          background: dragging ? "color-mix(in srgb, #22c55e 8%, var(--adm-surface))" : undefined,
        }}
      >
        <UploadCloud size={22} className="mx-auto text-[#94a3b8]" aria-hidden />
        <p className="mt-2 text-sm text-slate-200">
          Drag images here, or{" "}
          <button
            type="button"
            className="cursor-pointer font-medium text-[#86efac] underline underline-offset-2"
            onClick={() => fileInputRef.current?.click()}
          >
            browse files
          </button>
        </p>
        <p className="mt-1 text-xs text-[#94a3b8]">
          JPEG, PNG or WebP · max 5 MB each · up to 10 MB per upload
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED}
          multiple
          className="sr-only"
          onChange={(event) => {
            void uploadFiles(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />

        {uploads.length > 0 ? (
          <ul className="mx-auto mt-4 max-w-md space-y-1 text-left" aria-live="polite">
            {uploads.map((entry) => (
              <li key={entry.name} className="flex items-center gap-2 text-xs">
                {entry.status === "done" ? (
                  <Check size={13} className="shrink-0 text-[#22c55e]" aria-hidden />
                ) : entry.status === "error" ? (
                  <X size={13} className="shrink-0 text-[#ef4444]" aria-hidden />
                ) : (
                  <Loader2 size={13} className="shrink-0 animate-spin text-[#94a3b8]" aria-hidden />
                )}
                <span className="min-w-0 flex-1 truncate text-[#cbd5e1]">{entry.name}</span>
                <span className="shrink-0 text-[#64748b]">
                  {entry.status === "queued"
                    ? "queued"
                    : entry.status === "uploading"
                      ? "uploading…"
                      : entry.status === "done"
                        ? "done"
                        : (entry.message ?? "failed")}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <form
          role="search"
          className="relative min-w-0 flex-1 sm:max-w-xs"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setSearch(searchInput.trim());
          }}
        >
          <label htmlFor="media-search" className="sr-only">
            Search media
          </label>
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]"
            aria-hidden
          />
          <input
            id="media-search"
            type="search"
            className="adm-input pl-9"
            placeholder="Filename or alt text"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
        </form>

        <label className="sr-only" htmlFor="media-sort">
          Sort media
        </label>
        <select
          id="media-sort"
          className="adm-select sm:w-44"
          value={sort}
          onChange={(event) => {
            setPage(1);
            setSort(event.target.value);
          }}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="largest">Largest first</option>
          <option value="name">Name A–Z</option>
        </select>

        <p className="adm-mono text-xs text-[#94a3b8] sm:ml-auto">{totalLabel}</p>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: 12 }).map((_, index) => (
            <div key={index} className="adm-skeleton aspect-square rounded-xl" />
          ))}
        </div>
      ) : failure ? (
        <div className="adm-card px-4 py-10 text-center">
          <p className="text-sm text-[#fca5a5]" role="alert">{failure}</p>
          <button type="button" className="adm-btn adm-btn--outline adm-btn--sm mt-3" onClick={() => void load()}>
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="adm-card px-4 py-12 text-center">
          <ImageUp size={22} className="mx-auto text-[#64748b]" aria-hidden />
          <p className="mt-2 text-sm text-slate-200">
            {search ? "No images match that search." : "The media library is empty."}
          </p>
          <p className="mt-1 text-xs text-[#94a3b8]">
            {search ? "Try a different filename." : "Drop images above to get started."}
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {items.map((item) => (
            <li key={item.id} className="adm-card group flex flex-col overflow-hidden">
              <div
                className="relative aspect-square overflow-hidden"
                style={{ background: "var(--adm-bg)" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.path}
                  alt={item.alt || item.originalName}
                  loading="lazy"
                  className="size-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-1 bg-black/55 p-1.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  <button
                    type="button"
                    onClick={() => void copyPath(item)}
                    className="adm-btn adm-btn--ghost adm-btn--sm min-h-0 px-1.5 py-1 text-white"
                    aria-label={`Copy path for ${item.originalName}`}
                    title="Copy path"
                  >
                    {copiedId === item.id ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}
                  </button>
                  {canDelete ? (
                    <button
                      type="button"
                      onClick={() => setPendingDelete(item)}
                      className="adm-btn adm-btn--ghost adm-btn--sm min-h-0 px-1.5 py-1 text-white"
                      aria-label={`Delete ${item.originalName}`}
                      title="Delete"
                    >
                      <Trash2 size={13} aria-hidden />
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-1 p-2.5">
                <p className="truncate text-xs font-medium text-slate-200" title={item.originalName}>
                  {item.originalName}
                </p>
                <p className="adm-mono truncate text-[11px] text-[#94a3b8]">
                  {formatBytes(item.size)}
                  {item.width && item.height ? ` · ${item.width}×${item.height}` : ""}
                </p>
                <p className="text-[11px] text-[#64748b]">{formatDateTime(item.createdAt)}</p>

                {editingAlt?.id === item.id ? (
                  <div className="mt-1 flex gap-1">
                    <label htmlFor={`alt-${item.id}`} className="sr-only">
                      Alt text for {item.originalName}
                    </label>
                    <input
                      id={`alt-${item.id}`}
                      className="adm-input min-h-0 px-2 py-1 text-xs"
                      value={editingAlt.value}
                      maxLength={300}
                      autoFocus
                      onChange={(event) => setEditingAlt({ id: item.id, value: event.target.value })}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void saveAlt(item);
                        }
                        if (event.key === "Escape") setEditingAlt(null);
                      }}
                    />
                    <button
                      type="button"
                      className="adm-btn adm-btn--primary adm-btn--sm min-h-0 px-2 py-1"
                      onClick={() => void saveAlt(item)}
                      aria-label="Save alt text"
                    >
                      <Check size={13} aria-hidden />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingAlt({ id: item.id, value: item.alt })}
                    className="mt-1 truncate rounded border border-dashed px-1.5 py-1 text-left text-[11px] text-[#94a3b8] transition-colors hover:border-[#22c55e] hover:text-[#86efac]"
                    style={{ borderColor: "var(--adm-border-soft)" }}
                  >
                    {item.alt || "Add alt text"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {pagination && pagination.totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-center gap-2">
          <button
            type="button"
            className="adm-btn adm-btn--outline adm-btn--sm"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={page <= 1}
          >
            Previous
          </button>
          <span className="adm-mono text-xs text-[#94a3b8]">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            className="adm-btn adm-btn--outline adm-btn--sm"
            onClick={() => setPage((current) => Math.min(pagination.totalPages, current + 1))}
            disabled={page >= pagination.totalPages}
          >
            Next
          </button>
        </div>
      ) : null}

      <ConfirmDialog
        open={pendingDelete != null}
        title="Delete image?"
        description={
          <>
            <span className="font-medium text-slate-100">{pendingDelete?.originalName}</span> will be
            deleted from storage. Products still pointing at{" "}
            <span className="adm-mono text-xs">{pendingDelete?.path}</span> will show the placeholder
            image.
          </>
        }
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
