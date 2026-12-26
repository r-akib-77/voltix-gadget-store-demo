import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/admin/AdminShell";
import { getSessionUser } from "@/lib/auth/session";
import { PasswordForm, SessionInfo } from "./SettingsForms";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/admin/login");

  return (
    <>
      <PageHeader title="Settings" description="Account details and credentials for the console." />
      <div className="grid max-w-4xl gap-4 lg:grid-cols-2">
        <section className="adm-card">
          <div className="border-b px-4 py-3" style={{ borderColor: "var(--adm-border-soft)" }}>
            <h2 className="text-sm font-semibold text-slate-100">Session</h2>
          </div>
          <SessionInfo user={user} />
        </section>

        <section className="adm-card">
          <div className="border-b px-4 py-3" style={{ borderColor: "var(--adm-border-soft)" }}>
            <h2 className="text-sm font-semibold text-slate-100">Change password</h2>
          </div>
          <div className="p-4">
            <PasswordForm />
          </div>
        </section>
      </div>
    </>
  );
}
