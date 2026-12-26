import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/AdminShell";
import { getDb } from "@/db/client";
import { getProductById } from "@/lib/products/repository";
import { toAdminProduct } from "@/lib/admin/types";
import { ProductForm } from "../ProductForm";

export const metadata: Metadata = { title: "Edit product" };
export const dynamic = "force-dynamic";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = await getDb();
  const product = await getProductById(db, id);
  if (!product) notFound();

  return (
    <>
      <PageHeader
        title={product.name}
        description={
          <>
            Editing <span className="adm-mono text-[#cbd5e1]">{product.slug}</span>
          </>
        }
      />
      <ProductForm mode="edit" initial={toAdminProduct(product)} />
    </>
  );
}
