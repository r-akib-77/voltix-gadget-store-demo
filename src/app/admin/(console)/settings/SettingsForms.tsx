"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/admin/api";
import type { AdminUser } from "@/lib/admin/types";
import { useAdminToast } from "@/components/admin/toast";

export function PasswordForm() {
  const toast = useAdminToast();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (newPassword.length < 10) {
      setError("New password must be at least 10 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The two new passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await api<{ ok: boolean }>("/api/admin/auth/password", {
        method: "PATCH",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update the password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label htmlFor="current-password" className="adm-label">
          Current password
        </label>
        <input
          id="current-password"
          type="password"
          autoComplete="current-password"
          required
          className="adm-input"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
        />
      </div>
      <div>
        <label htmlFor="new-password" className="adm-label">
          New password
        </label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          className="adm-input"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
        />
        <p className="adm-hint">Minimum 10 characters. Stored as PBKDF2-SHA256.</p>
      </div>
      <div>
        <label htmlFor="confirm-password" className="adm-label">
          Confirm new password
        </label>
        <input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          required
          className="adm-input"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
        />
      </div>

      {error ? (
        <p role="alert" className="adm-error">
          {error}
        </p>
      ) : null}

      <button type="submit" className="adm-btn adm-btn--primary" disabled={busy}>
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
        {busy ? "Updating…" : "Update password"}
      </button>
    </form>
  );
}

export function SessionInfo({ user }: { user: AdminUser }) {
  const [storage, setStorage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/uploads?limit=1")
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { data?: { storage?: string } } | null) => {
        if (!cancelled && body?.data?.storage) setStorage(body.data.storage);
      })
      .catch(() => {
        /* informational only */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <dl className="adm-divide text-sm">
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <dt className="text-[#94a3b8]">Signed in as</dt>
        <dd className="truncate font-medium text-slate-100">{user.email}</dd>
      </div>
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <dt className="text-[#94a3b8]">Role</dt>
        <dd className="adm-mono uppercase tracking-wide text-slate-100">{user.role}</dd>
      </div>
      <div className="flex items-center justify-between gap-4 px-4 py-3">
        <dt className="text-[#94a3b8]">Media storage</dt>
        <dd className="text-slate-100">
          {storage === "r2" ? "R2 bucket (UPLOADS)" : storage === "local" ? "Local filesystem" : "…"}
        </dd>
      </div>
    </dl>
  );
}
