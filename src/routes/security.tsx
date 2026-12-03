import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Copy, Download, KeyRound, LogOut, Network, ShieldCheck, ShieldOff } from "lucide-react";
import { Button, Callout, Card, ConfirmDialog, Field, Input, LoadingState, PageHeader, Pill } from "@/components/ui";
import { PasswordPrompt } from "@/components/password-prompt";
import { QrCode } from "@/components/qr-code";
import { useAuth } from "@/store/auth";
import { groupSecret, PASSWORD_MIN_LENGTH, security, type ConnectionInfo, type SecurityAccount } from "@/services/security";

export const Route = createFileRoute("/security")({ component: SecurityPage });

const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

function SecurityPage() {
  const [account, setAccount] = useState<SecurityAccount | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    security
      .account()
      .then((a) => {
        setAccount(a);
        setError(null);
      })
      .catch((e) => setError(errorText(e, "Could not load your account.")));
  }, []);
  useEffect(reload, [reload]);

  return (
    <div className="kf-scr">
      <PageHeader
        title="Security"
        subtitle="Your password, two-step sign-in, and the devices signed in to this dashboard."
      />
      {error ? <Callout tone="danger" className="mb-4">{error}</Callout> : null}
      <div className="grid items-start gap-5 xl:grid-cols-2">
        {account ? <TwoStepCard account={account} onChange={reload} /> : <Card><LoadingState variant="skeleton" skeleton="form" rows={3} /></Card>}
        <div className="grid gap-5">
          <PasswordCard changedAt={account?.passwordChangedAt ?? null} onChanged={reload} />
          <DevicesCard />
          <ConnectionCard />
        </div>
      </div>
    </div>
  );
}

function CardTitle({ icon, title, aside }: { icon: React.ReactNode; title: string; aside?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 font-display text-section">
        {icon}
        {title}
      </h2>
      {aside}
    </div>
  );
}

// --- Two-step sign-in ---

function TwoStepCard({ account, onChange }: { account: SecurityAccount; onChange: () => void }) {
  const setUser = useAuth((s) => s.setUser);
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Shown once, straight after they are created. */
  const [codes, setCodes] = useState<string[] | null>(null);
  const [ask, setAsk] = useState<"off" | "codes" | null>(null);
  const [offCode, setOffCode] = useState("");

  const on = account.twoFactorEnabled === true;

  const begin = async () => {
    setBusy(true);
    setError(null);
    try {
      setSetup(await security.beginTwoStep());
      setCode("");
    } catch (e) {
      setError(errorText(e, "Could not start the setup."));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await security.enableTwoStep(code.trim());
      setCodes(res.recoveryCodes);
      setSetup(null);
      setCode("");
      setUser({ twoFactorEnabled: true });
      onChange();
    } catch (err) {
      setCode("");
      setError(errorText(err, "That code did not work."));
    } finally {
      setBusy(false);
    }
  };

  const switchOff = async (password: string) => {
    await security.disableTwoStep(password, offCode.trim());
    setAsk(null);
    setOffCode("");
    setCodes(null);
    setUser({ twoFactorEnabled: false });
    onChange();
  };

  const regenerate = async (password: string) => {
    const res = await security.newRecoveryCodes(password);
    setCodes(res.recoveryCodes);
    setAsk(null);
    onChange();
  };

  return (
    <Card>
      <CardTitle
        icon={<ShieldCheck size={18} className="text-brand-2" />}
        title="Two-step sign-in"
        aside={<Pill tone={on ? "success" : "warning"}>{on ? "On" : "Off"}</Pill>}
      />
      <p className="text-ui leading-[1.55] text-muted">
        After your password, the dashboard asks for a 6-digit code from an app on your phone. Someone who steals or guesses
        your password still cannot get in.
      </p>

      {error ? <Callout tone="danger" className="mt-4">{error}</Callout> : null}

      {codes ? (
        <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />
      ) : on ? (
        <div className="mt-4">
          <p className="text-ui text-muted">
            Recovery codes left: <span className="font-mono text-ink">{account.recoveryCodesLeft}</span> of 8. Each one signs
            you in once if you lose your phone.
          </p>
          {account.recoveryCodesLeft <= 2 ? (
            <Callout tone="warning" className="mt-3">You are almost out of recovery codes. Create a new set and save it.</Callout>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button icon={<KeyRound size={15} />} onClick={() => setAsk("codes")}>New recovery codes</Button>
            <Button variant="danger" icon={<ShieldOff size={15} />} onClick={() => setAsk("off")}>Switch off</Button>
          </div>
        </div>
      ) : setup ? (
        <form onSubmit={confirm} className="mt-4">
          <ol className="list-decimal space-y-1 pl-5 text-ui text-muted">
            <li>On your phone, open Google Authenticator, Microsoft Authenticator or Authy (all free).</li>
            <li>Add an account and scan this square.</li>
            <li>Type the 6-digit code the app shows.</li>
          </ol>
          <div className="mt-4 flex flex-wrap items-start gap-4">
            <QrCode value={setup.otpauthUrl} label="QR code for your authenticator app" />
            <div className="min-w-[200px] flex-1">
              <div className="text-caption font-semibold text-muted">Can't scan? Type this key in the app</div>
              <div className="mt-1.5 select-all break-all rounded-control border border-line bg-raised px-3 py-2 font-mono text-ui text-ink">
                {groupSecret(setup.secret)}
              </div>
              <Field label="6-digit code" htmlFor="two-step-code" className="mb-0 mt-4">
                <Input
                  id="two-step-code"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={12}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="123456"
                  className="font-mono tracking-[.2em]"
                />
              </Field>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" type="submit" loading={busy} disabled={code.trim().length < 6}>Switch on</Button>
            <Button variant="ghost" disabled={busy} onClick={() => { setSetup(null); setError(null); }}>Cancel</Button>
          </div>
        </form>
      ) : (
        <div className="mt-4">
          <Callout tone="warning">Two-step sign-in is off. Your password is the only thing protecting your leads and your site.</Callout>
          <Button variant="primary" className="mt-4" loading={busy} onClick={() => void begin()}>Set up two-step sign-in</Button>
        </div>
      )}

      <PasswordPrompt
        open={ask === "codes"}
        title="Create new recovery codes?"
        description="The old codes stop working. You will see the new ones once — save them."
        confirmLabel="Create codes"
        onSubmit={regenerate}
        onCancel={() => setAsk(null)}
      />
      <PasswordPrompt
        open={ask === "off"}
        title="Switch off two-step sign-in?"
        description="Your password alone will open the dashboard again. This is less safe."
        confirmLabel="Switch off"
        danger
        onSubmit={switchOff}
        onCancel={() => { setAsk(null); setOffCode(""); }}
      >
        <label className="mt-3 block text-ui text-muted">
          A code from your app, or a recovery code
          <Input
            className="mt-1.5 font-mono"
            autoComplete="one-time-code"
            spellCheck={false}
            maxLength={24}
            value={offCode}
            onChange={(e) => setOffCode(e.target.value)}
          />
        </label>
      </PasswordPrompt>
    </Card>
  );
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `KF Tech Solutions dashboard — recovery codes\nEach code signs you in once if you lose your phone.\n\n${codes.join("\n")}\n`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the codes are on screen to copy by hand */
    }
  };

  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.download = "kf-dashboard-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="mt-4">
      <Callout tone="warning" title="Save these recovery codes now">
        They are shown only this once. If you lose your phone, one of these codes signs you in. Keep them somewhere safe
        that is not this computer — printed, or in a password manager.
      </Callout>
      <ul className="mt-3 grid grid-cols-2 gap-2" aria-label="Recovery codes">
        {codes.map((c) => (
          <li key={c} className="select-all rounded-control border border-line bg-raised px-3 py-2 text-center font-mono text-ui text-ink">
            {c}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button icon={copied ? <Check size={15} /> : <Copy size={15} />} onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</Button>
        <Button icon={<Download size={15} />} onClick={download}>Download as a file</Button>
        <Button variant="primary" onClick={onDone}>I saved them</Button>
      </div>
    </div>
  );
}

// --- Password ---

function PasswordCard({ changedAt, onChanged }: { changedAt: string | null; onChanged: () => void }) {
  const adoptSession = useAuth((s) => s.adoptSession);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  const tooShort = next.length > 0 && next.length < PASSWORD_MIN_LENGTH;
  const mismatch = repeat.length > 0 && repeat !== next;
  const ready = !!current && next.length >= PASSWORD_MIN_LENGTH && repeat === next;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setMsg(null);
    try {
      adoptSession(await security.changePassword(current, next));
      setCurrent("");
      setNext("");
      setRepeat("");
      setMsg({ tone: "success", text: "Password changed. Every other device was signed out." });
      onChanged();
    } catch (err) {
      setCurrent("");
      setMsg({ tone: "danger", text: errorText(err, "Could not change the password.") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardTitle icon={<KeyRound size={18} className="text-brand-2" />} title="Password" />
      <p className="mb-4 text-ui leading-[1.55] text-muted">
        Use a long phrase you do not use anywhere else. Changing it signs out every other device.
        {changedAt ? ` Last changed ${new Date(changedAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}.` : ""}
      </p>
      <form onSubmit={submit}>
        <Field label="Current password" htmlFor="pw-current">
          <Input id="pw-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="New password" htmlFor="pw-new" error={tooShort ? `Use at least ${PASSWORD_MIN_LENGTH} characters.` : undefined} hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}>
          <Input id="pw-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} invalid={tooShort} />
        </Field>
        <Field label="New password again" htmlFor="pw-repeat" error={mismatch ? "The two passwords are not the same." : undefined}>
          <Input id="pw-repeat" type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} invalid={mismatch} />
        </Field>
        {msg ? <Callout tone={msg.tone} className="mb-3">{msg.text}</Callout> : null}
        <Button variant="primary" type="submit" loading={busy} disabled={!ready}>Change password</Button>
      </form>
    </Card>
  );
}

// --- Devices ---

function DevicesCard() {
  const logout = useAuth((s) => s.logout);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signOut = async () => {
    setConfirming(false);
    try {
      await security.signOutEverywhere();
      logout();
    } catch (e) {
      setError(errorText(e, "Could not sign out."));
    }
  };

  return (
    <Card>
      <CardTitle icon={<LogOut size={18} className="text-brand-2" />} title="Signed-in devices" />
      <p className="text-ui leading-[1.55] text-muted">
        A sign-in lasts one day, then asks for your password again. If you signed in on a device you no longer use, or
        think someone else got in, sign out everywhere — this device included.
      </p>
      {error ? <Callout tone="danger" className="mt-3">{error}</Callout> : null}
      <Button variant="danger" className="mt-4" icon={<LogOut size={15} />} onClick={() => setConfirming(true)}>
        Sign out all devices
      </Button>
      <ConfirmDialog
        open={confirming}
        title="Sign out all devices?"
        body="Every phone and computer signed in to this dashboard is signed out now, including this one. You will sign in again here."
        confirmLabel="Sign out everywhere"
        onConfirm={() => void signOut()}
        onCancel={() => setConfirming(false)}
      />
    </Card>
  );
}

// --- Connection check ---

function ConnectionCard() {
  const [info, setInfo] = useState<ConnectionInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    security.connection().then(setInfo).catch((e) => setError(errorText(e, "Could not run the check.")));
  }, []);

  const rows: [string, string][] = info
    ? [
        ["The server sees you as", info.ip ?? "unknown"],
        ["Proxy steps trusted", String(info.trustProxyHops)],
        ["Forwarded chain", info.forwardedFor ?? "none"],
        ["Direct connection from", info.remoteAddress ?? "unknown"],
        ...(info.cfConnectingIp ? ([["Cloudflare says", info.cfConnectingIp]] as [string, string][]) : []),
        ...(info.trueClientIp ? ([["True-Client-IP", info.trueClientIp]] as [string, string][]) : []),
      ]
    : [];

  return (
    <Card>
      <CardTitle icon={<Network size={18} className="text-brand-2" />} title="Connection check" />
      <p className="text-ui leading-[1.55] text-muted">
        Limits on sign-in attempts and form sends are counted per visitor address. The first line should be your own
        internet address — if it is not, the limits are counting a shared address and need adjusting.
      </p>
      {error ? <Callout tone="danger" className="mt-3">{error}</Callout> : null}
      {info ? (
        <dl className="mt-3 grid gap-x-4 gap-y-1.5 text-ui" style={{ gridTemplateColumns: "max-content minmax(0,1fr)" }}>
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="break-all font-mono text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      ) : !error ? (
        <LoadingState variant="skeleton" skeleton="form" rows={2} className="mt-3" />
      ) : null}
    </Card>
  );
}
