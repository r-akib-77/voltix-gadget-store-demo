"use client";

import { ImagePlus, Loader2, Save, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAdminToast } from "@/components/admin/toast";
import { ApiError, api } from "@/lib/admin/api";
import { slugify } from "@/lib/admin/format";
import { CATEGORY_OPTIONS, type AdminProduct, type MediaItem, type Paginated } from "@/lib/admin/types";

interface ProductFormProps {
  mode: "create" | "edit";
  initial?: AdminProduct;
}

interface FormState {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  price: string;
  originalPrice: string;
  rating: string;
  reviews: string;
  image: string;
  imageAlt: string;
  description: string;
  features: string;
  inStock: boolean;
  featured: boolean;
  bestseller: boolean;
  addedAt: string;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

function toFormState(product?: AdminProduct): FormState {
  if (!product) {
    return {
      id: "",
      slug: "",
      name: "",
      brand: "",
      category: CATEGORY_OPTIONS[0].value,
      price: "",
      originalPrice: "",
      rating: "4.5",
      reviews: "0",
      image: "",
      imageAlt: "",
      description: "",
      features: "",
      inStock: true,
      featured: false,
      bestseller: false,
      addedAt: todayIso(),
    };
  }
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    brand: product.brand,
    category: product.category,
    price: String(product.price),
    originalPrice: product.originalPrice == null ? "" : String(product.originalPrice),
    rating: String(product.rating),
    reviews: String(product.reviews),
    image: product.image,
    imageAlt: product.imageAlt,
    description: product.description,
    features: product.features.join("\n"),
    inStock: product.inStock,
    featured: product.featured,
    bestseller: product.bestseller,
    addedAt: product.addedAt,
  };
}

const SLUG_RE = /^[a-z0-9-]+$/;

export function ProductForm({ mode, initial }: ProductFormProps) {
  const router = useRouter();
  const toast = useAdminToast();
  const [form, setForm] = useState<FormState>(() => toFormState(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [slugLocked, setSlugLocked] = useState(mode === "edit");
  const [pickerOpen, setPickerOpen] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  // Auto-derive id + slug from the name until the user edits them.
  function onNameChange(name: string) {
    setForm((current) => {
      const derived = slugify(name);
      return {
        ...current,
        name,
        id: mode === "create" && current.id === slugify(current.name) ? derived : current.id,
        slug: mode === "create" && !slugLocked ? derived : current.slug,
      };
    });
  }

  function validate(): Record<string, string> {
    const next: Record<string, string> = {};
    if (mode === "create") {
      if (!SLUG_RE.test(form.id)) next.id = "Lowercase letters, numbers and hyphens only.";
      if (!SLUG_RE.test(form.slug)) next.slug = "Lowercase letters, numbers and hyphens only.";
    } else if (!SLUG_RE.test(form.slug)) {
      next.slug = "Lowercase letters, numbers and hyphens only.";
    }
    if (!form.name.trim()) next.name = "Name is required.";
    if (!form.brand.trim()) next.brand = "Brand is required.";
    const price = Number(form.price);
    if (!Number.isInteger(price) || price < 0) next.price = "Enter a whole number (BDT).";
    if (form.originalPrice) {
      const original = Number(form.originalPrice);
      if (!Number.isInteger(original) || original < 0) next.originalPrice = "Enter a whole number (BDT).";
      else if (original > 0 && original <= price) next.originalPrice = "Must be greater than the price.";
    }
    const rating = Number(form.rating);
    if (Number.isNaN(rating) || rating < 0 || rating > 5) next.rating = "Rating must be between 0 and 5.";
    const reviews = Number(form.reviews);
    if (!Number.isInteger(reviews) || reviews < 0) next.reviews = "Enter a whole number.";
    if (!form.image.trim()) next.image = "Pick an image from the media library.";
    else if (!/^(https?:\/\/|\/)/.test(form.image.trim())) next.image = "Use a full URL or a /uploads/ path.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.addedAt)) next.addedAt = "Use YYYY-MM-DD.";
    return next;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      toast.error("Fix the highlighted fields before saving.");
      return;
    }

    const features = form.features
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const payload = {
      slug: form.slug.trim(),
      name: form.name.trim(),
      brand: form.brand.trim(),
      category: form.category,
      price: Number(form.price),
      originalPrice: form.originalPrice ? Number(form.originalPrice) : undefined,
      rating: Number(form.rating),
      reviews: Number(form.reviews),
      image: form.image.trim(),
      imageAlt: form.imageAlt.trim(),
      description: form.description.trim(),
      features,
      inStock: form.inStock,
      featured: form.featured,
      bestseller: form.bestseller,
      addedAt: form.addedAt,
    };

    setSaving(true);
    try {
      if (mode === "create") {
        await api("/api/admin/products", {
          method: "POST",
          body: JSON.stringify({ ...payload, id: form.id.trim() }),
        });
        toast.success(`Created "${payload.name}".`);
      } else {
        await api(`/api/admin/products/${encodeURIComponent(initial!.id)}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success("Changes saved.");
      }
      router.push("/admin/products");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === "VALIDATION_ERROR" && Array.isArray(error.details)) {
          const mapped: Record<string, string> = {};
          for (const issue of error.details as Array<{ path?: string; message?: string }>) {
            if (issue.path) mapped[issue.path.split(".")[0]] = issue.message ?? "Invalid value.";
          }
          setErrors(mapped);
        }
        toast.error(error.message);
      } else {
        toast.error("Could not save the product.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <form onSubmit={onSubmit} className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <section className="adm-card p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-100">Basics</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="field-name" className="adm-label">Name</label>
                <input
                  id="field-name"
                  className="adm-input"
                  value={form.name}
                  onChange={(event) => onNameChange(event.target.value)}
                  aria-invalid={errors.name ? true : undefined}
                  required
                />
                {errors.name ? <p className="adm-error">{errors.name}</p> : null}
              </div>

              <div>
                <label htmlFor="field-brand" className="adm-label">Brand</label>
                <input
                  id="field-brand"
                  className="adm-input"
                  value={form.brand}
                  onChange={(event) => set("brand", event.target.value)}
                  aria-invalid={errors.brand ? true : undefined}
                  required
                />
                {errors.brand ? <p className="adm-error">{errors.brand}</p> : null}
              </div>

              <div>
                <label htmlFor="field-category" className="adm-label">Category</label>
                <select
                  id="field-category"
                  className="adm-select"
                  value={form.category}
                  onChange={(event) => set("category", event.target.value)}
                >
                  {CATEGORY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="field-id" className="adm-label">Product id</label>
                <input
                  id="field-id"
                  className="adm-input adm-mono"
                  value={form.id}
                  onChange={(event) => set("id", event.target.value)}
                  disabled={mode === "edit"}
                  aria-invalid={errors.id ? true : undefined}
                  required
                />
                <p className="adm-hint">
                  {mode === "edit" ? "Immutable after creation." : "Used in admin URLs. Auto-filled from the name."}
                </p>
                {errors.id ? <p className="adm-error">{errors.id}</p> : null}
              </div>

              <div>
                <label htmlFor="field-slug" className="adm-label">Storefront slug</label>
                <input
                  id="field-slug"
                  className="adm-input adm-mono"
                  value={form.slug}
                  onChange={(event) => {
                    setSlugLocked(true);
                    set("slug", event.target.value);
                  }}
                  aria-invalid={errors.slug ? true : undefined}
                  required
                />
                <p className="adm-hint">Public URL: /product/{form.slug || "…"}</p>
                {errors.slug ? <p className="adm-error">{errors.slug}</p> : null}
              </div>
            </div>
          </section>

          <section className="adm-card p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-100">Pricing & rating</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="field-price" className="adm-label">Price (৳)</label>
                <input
                  id="field-price"
                  className="adm-input adm-mono"
                  inputMode="numeric"
                  value={form.price}
                  onChange={(event) => set("price", event.target.value.replace(/[^\d]/g, ""))}
                  aria-invalid={errors.price ? true : undefined}
                  required
                />
                {errors.price ? <p className="adm-error">{errors.price}</p> : null}
              </div>
              <div>
                <label htmlFor="field-original" className="adm-label">Original (৳)</label>
                <input
                  id="field-original"
                  className="adm-input adm-mono"
                  inputMode="numeric"
                  value={form.originalPrice}
                  onChange={(event) => set("originalPrice", event.target.value.replace(/[^\d]/g, ""))}
                  placeholder="optional"
                  aria-invalid={errors.originalPrice ? true : undefined}
                />
                {errors.originalPrice ? <p className="adm-error">{errors.originalPrice}</p> : null}
              </div>
              <div>
                <label htmlFor="field-rating" className="adm-label">Rating</label>
                <input
                  id="field-rating"
                  className="adm-input adm-mono"
                  inputMode="decimal"
                  value={form.rating}
                  onChange={(event) => set("rating", event.target.value)}
                  aria-invalid={errors.rating ? true : undefined}
                />
                {errors.rating ? <p className="adm-error">{errors.rating}</p> : null}
              </div>
              <div>
                <label htmlFor="field-reviews" className="adm-label">Reviews</label>
                <input
                  id="field-reviews"
                  className="adm-input adm-mono"
                  inputMode="numeric"
                  value={form.reviews}
                  onChange={(event) => set("reviews", event.target.value.replace(/[^\d]/g, ""))}
                  aria-invalid={errors.reviews ? true : undefined}
                />
                {errors.reviews ? <p className="adm-error">{errors.reviews}</p> : null}
              </div>
            </div>
          </section>

          <section className="adm-card p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-100">Content</h2>
            <div className="grid gap-3">
              <div>
                <label htmlFor="field-description" className="adm-label">Description</label>
                <textarea
                  id="field-description"
                  className="adm-textarea"
                  rows={5}
                  maxLength={2000}
                  value={form.description}
                  onChange={(event) => set("description", event.target.value)}
                />
                <p className="adm-hint">{form.description.length}/2000 characters</p>
              </div>
              <div>
                <label htmlFor="field-features" className="adm-label">Feature bullets</label>
                <textarea
                  id="field-features"
                  className="adm-textarea adm-mono"
                  rows={5}
                  value={form.features}
                  onChange={(event) => set("features", event.target.value)}
                  placeholder={"One per line\n6.7\" LTPO display\n5000 mAh battery"}
                />
                <p className="adm-hint">One bullet per line. Blank lines are ignored.</p>
              </div>
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="adm-card p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-100">Image</h2>
            <div
              className="relative mb-3 aspect-square w-full overflow-hidden rounded-lg border"
              style={{ borderColor: "var(--adm-border-soft)", background: "var(--adm-bg)" }}
            >
              {form.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.image} alt="" className="size-full object-cover" />
              ) : (
                <div className="grid size-full place-items-center text-[#64748b]">
                  <ImagePlus size={22} aria-hidden />
                </div>
              )}
            </div>
            <div>
              <label htmlFor="field-image" className="adm-label">Image URL or /uploads path</label>
              <input
                id="field-image"
                className="adm-input adm-mono text-xs"
                value={form.image}
                onChange={(event) => set("image", event.target.value)}
                placeholder="/uploads/…  or  https://…"
                aria-invalid={errors.image ? true : undefined}
              />
              {errors.image ? <p className="adm-error">{errors.image}</p> : null}
            </div>
            <button
              type="button"
              className="adm-btn adm-btn--outline adm-btn--sm mt-2 w-full"
              onClick={() => setPickerOpen(true)}
            >
              <ImagePlus size={14} aria-hidden />
              Choose from media
            </button>
            <div className="mt-3">
              <label htmlFor="field-image-alt" className="adm-label">Alt text</label>
              <input
                id="field-image-alt"
                className="adm-input"
                value={form.imageAlt}
                onChange={(event) => set("imageAlt", event.target.value)}
                maxLength={500}
                placeholder="Describe the image for screen readers"
              />
            </div>
          </section>

          <section className="adm-card p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-100">Visibility</h2>
            <div className="space-y-2.5">
              {(
                [
                  ["inStock", "In stock"],
                  ["featured", "Featured on homepage"],
                  ["bestseller", "Mark as bestseller"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    className="adm-checkbox"
                    checked={form[key]}
                    onChange={(event) => set(key, event.target.checked)}
                  />
                  {label}
                </label>
              ))}
            </div>
            <div className="mt-4">
              <label htmlFor="field-added" className="adm-label">Added date</label>
              <input
                id="field-added"
                type="date"
                className="adm-input adm-mono"
                value={form.addedAt}
                onChange={(event) => set("addedAt", event.target.value)}
                aria-invalid={errors.addedAt ? true : undefined}
              />
              {errors.addedAt ? <p className="adm-error">{errors.addedAt}</p> : null}
            </div>
          </section>

          <div className="flex flex-col gap-2">
            <button type="submit" className="adm-btn adm-btn--primary w-full" disabled={saving}>
              {saving ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Save size={16} aria-hidden />}
              {saving ? "Saving…" : mode === "create" ? "Create product" : "Save changes"}
            </button>
            <Link href="/admin/products" className="adm-btn adm-btn--ghost w-full">
              Cancel
            </Link>
          </div>
        </div>
      </form>

      <MediaPickerDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(item) => {
          set("image", item.path);
          if (!form.imageAlt && item.alt) set("imageAlt", item.alt);
          setPickerOpen(false);
        }}
      />
    </>
  );
}

function MediaPickerDialog({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (item: MediaItem) => void;
}) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api<Paginated<MediaItem>>("/api/admin/uploads?limit=48", { signal: controller.signal })
      .then((result) => setItems(result.items))
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof ApiError ? err.message : "Could not load media.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open]);

  const heading = useMemo(() => "Choose an image", []);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-4">
      <div className="adm-scrim absolute inset-0" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={heading}
        className="adm-card relative flex max-h-[85dvh] w-full max-w-3xl flex-col shadow-2xl"
      >
        <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: "var(--adm-border-soft)" }}>
          <h2 className="text-sm font-semibold text-slate-100">{heading}</h2>
          <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm min-h-0 px-2 py-1.5" onClick={onClose} aria-label="Close">
            <X size={15} aria-hidden />
          </button>
        </div>
        <div className="adm-scroll flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {Array.from({ length: 8 }).map((_, index) => (
                <div key={index} className="adm-skeleton aspect-square" />
              ))}
            </div>
          ) : error ? (
            <p className="text-sm text-[#fca5a5]" role="alert">{error}</p>
          ) : items.length === 0 ? (
            <div className="py-8 text-center">
              <Trash2 size={20} className="mx-auto text-[#64748b]" aria-hidden />
              <p className="mt-2 text-sm text-[#94a3b8]">No media uploaded yet.</p>
              <Link href="/admin/media" className="adm-btn adm-btn--outline adm-btn--sm mt-3">
                Open media library
              </Link>
            </div>
          ) : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    className="group w-full overflow-hidden rounded-lg border text-left transition-colors hover:border-[#22c55e]"
                    style={{ borderColor: "var(--adm-border-soft)" }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.path} alt={item.alt} loading="lazy" className="aspect-square w-full object-cover" />
                    <span className="block truncate px-2 py-1.5 text-[11px] text-[#94a3b8]">
                      {item.originalName}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
