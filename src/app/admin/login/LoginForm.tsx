"use client";

import { Loader2, LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiError, api } from "@/lib/admin/api";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api<{ user: { id: string } }>("/api/admin/auth", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      router.replace("/admin");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "RATE_LIMITED") {
          setError("Too many sign-in attempts. Wait 15 minutes and try again.");
        } else if (err.code === "UNAUTHORIZED") {
          setError("Incorrect email or password.");
        } else if (err.code === "VALIDATION_ERROR") {
          setError("Enter a valid email address and your password.");
        } else {
          setError(err.message);
        }
      } else {
        setError("Could not reach the server. Check your connection and try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="adm-card space-y-4 p-6"
      aria-describedby={error ? "login-error" : undefined}
    >
      <div className="flex items-center gap-2">
        <LockKeyhole size={16} className="text-[#94a3b8]" aria-hidden />
        <h1 className="text-base font-semibold text-slate-50">Sign in to the console</h1>
      </div>

      <div>
        <label htmlFor="login-email" className="adm-label">
          Email
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="adm-input"
          placeholder="admin@voltix.local"
          aria-invalid={error ? true : undefined}
        />
      </div>

      <div>
        <label htmlFor="login-password" className="adm-label">
          Password
        </label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="adm-input"
          placeholder="••••••••••••"
          aria-invalid={error ? true : undefined}
        />
      </div>

      {error ? (
        <p
          id="login-error"
          role="alert"
          className="rounded-lg border px-3 py-2 text-sm"
          style={{
            borderColor: "color-mix(in srgb, #ef4444 40%, transparent)",
            background: "color-mix(in srgb, #ef4444 12%, transparent)",
            color: "#fca5a5",
          }}
        >
          {error}
        </p>
      ) : null}

      <button type="submit" className="adm-btn adm-btn--primary w-full" disabled={busy}>
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
        {busy ? "Signing in…" : "Sign in"}
      </button>

      <p className="text-xs leading-relaxed text-[#94a3b8]">
        Sessions last 8 hours. Repeated failed attempts are rate-limited for 15 minutes.
      </p>
    </form>
  );
}
