import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/AdminShell";
import { ProductForm } from "../ProductForm";

export const metadata: Metadata = { title: "New product" };
export const dynamic = "force-dynamic";

export default function NewProductPage() {
  return (
    <>
      <PageHeader
        title="New product"
        description="Create a catalogue entry. It appears on the storefront as soon as you save."
      />
      <ProductForm mode="create" />
    </>
  );
}
