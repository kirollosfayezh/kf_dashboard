import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "@/store/auth";
import { Button, GradientButton, Input } from "@/components/ui";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const login = useAuth((s) => s.login);
  const loginWithCode = useAuth((s) => s.loginWithCode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  /** Set once the password is accepted and a code is still owed. */
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const backToPassword = (message: string | null = null) => {
    setChallenge(null);
    setCode("");
    setPassword("");
    setError(message);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    if (challenge) {
      const res = await loginWithCode(challenge, code);
      setSubmitting(false);
      if (res.ok) return;
      if (res.expired) backToPassword(res.error);
      else {
        setCode("");
        setError(res.error);
      }
      return;
    }

    const res = await login(email, password);
    setSubmitting(false);
    if (res.ok) return;
    if ("challenge" in res) {
      setChallenge(res.challenge);
      setPassword("");
    } else {
      setError(res.error);
    }
  };

  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden p-4 sm:p-6">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(70% 60% at 50% 0%, rgba(255,106,0,.14), transparent 60%), radial-gradient(60% 50% at 80% 100%, rgba(255,0,128,.1), transparent 60%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(var(--grid) 1px, transparent 1px), linear-gradient(90deg, var(--grid) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />
      <form
        onSubmit={onSubmit}
        className="relative w-full max-w-[420px] rounded-card border p-6 sm:p-9"
        style={{
          borderColor: "var(--border)",
          background: "var(--panel)",
          boxShadow: "0 40px 90px -50px rgba(0,0,0,.8)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="grid h-[38px] w-[38px] place-items-center rounded-control bg-brand"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 9l-3 3 3 3" />
              <path d="M16 9l3 3-3 3" />
            </svg>
          </div>
          <div>
            <div className="font-display text-section font-bold tracking-tight">KF Tech Solutions</div>
            <div className="font-mono text-label tracking-wider text-faint">
              CONTROL PANEL
            </div>
          </div>
        </div>

        {challenge ? (
          <>
            <h1 className="font-display mt-7 flex items-center gap-2 text-display font-bold tracking-tight">
              <ShieldCheck size={24} className="text-brand-2" /> Enter your code
            </h1>
            <p className="mt-2 text-body text-muted">
              Open your authenticator app and type the 6-digit code for KF Tech Solutions.
            </p>
            <div className="mt-6">
              <label htmlFor="login-code" className="mb-2 block text-caption font-semibold text-muted">
                6-digit code
              </label>
              <Input
                id="login-code"
                key="code"
                required
                autoFocus
                inputMode="text"
                autoComplete="one-time-code"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={24}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
                className="font-mono tracking-[.2em]"
              />
              <p className="mt-2 text-caption text-faint">
                Lost your phone? Type one of your recovery codes instead.
              </p>
            </div>
          </>
        ) : (
          <>
            <h1 className="font-display mt-7 text-display font-bold tracking-tight">Sign in</h1>
            <p className="mt-2 text-body text-muted">
              Manage content, analytics and enquiries for your site.
            </p>

            <div className="mt-6">
              <label htmlFor="login-email" className="mb-2 block text-caption font-semibold text-muted">
                Email
              </label>
              <Input
                id="login-email"
                type="email"
                required
                autoFocus
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@kftech.com"
              />
            </div>
            <div className="mt-[18px]">
              <label htmlFor="login-password" className="mb-2 block text-caption font-semibold text-muted">
                Password
              </label>
              <Input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
          </>
        )}

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-control border px-3.5 py-2.5 text-ui"
            style={{ background: "rgba(255,0,128,.12)", borderColor: "rgba(255,0,128,.3)", color: "#FF6A9E" }}
          >
            {error}
          </div>
        ) : null}

        <GradientButton type="submit" disabled={submitting} className="mt-5 w-full py-3.5 text-body">
          {challenge ? (submitting ? "Checking…" : "Confirm") : submitting ? "Signing in…" : "Sign in"}
        </GradientButton>
        {challenge ? (
          <Button variant="ghost" className="mt-2 w-full" disabled={submitting} onClick={() => backToPassword()}>
            Back to password
          </Button>
        ) : null}
      </form>
    </div>
  );
}
