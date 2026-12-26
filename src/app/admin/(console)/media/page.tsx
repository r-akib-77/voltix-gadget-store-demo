import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/admin/AdminShell";
import { getSessionUser } from "@/lib/auth/session";
import { MediaLibrary } from "./MediaLibrary";

export const metadata: Metadata = { title: "Media" };
export const dynamic = "force-dynamic";

export default async function AdminMediaPage() {
  const user = await getSessionUser();
  if (!user) redirect("/admin/login");

  return (
    <>
      <PageHeader
        title="Media"
        description="Upload product imagery. Files are validated by content signature and served with immutable caching."
      />
      <MediaLibrary canDelete={user.role === "admin"} />
    </>
  );
}
