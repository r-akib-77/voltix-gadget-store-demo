import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/admin/AdminShell";
import { getSessionUser } from "@/lib/auth/session";
import { ProductsTable } from "./ProductsTable";

export const metadata: Metadata = { title: "Products" };
export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/admin/login");

  return (
    <>
      <PageHeader
        title="Products"
        description="Search, filter and maintain the catalogue. Changes go live immediately on the storefront."
      />
      <ProductsTable canDelete={user.role === "admin"} />
    </>
  );
}
