import { useState } from "react";
import { Button, Input, Modal } from "@/components/ui";
import { ApiError } from "@/services/http";

/** True when the server refused an action because it wants the password typed again. */
export function needsPassword(e: unknown): boolean {
  return e instanceof ApiError && (e.code === "PASSWORD_REQUIRED" || e.code === "WRONG_PASSWORD");
}

/**
 * "Type your password to confirm" — shown before the few actions a stolen
 * session must not be able to take on its own (pointing the alerts at another
 * Telegram chat, wiping analytics, switching two-step sign-in off).
 *
 * `onSubmit` does the real request with the typed password; while it rejects,
 * the dialog stays open and shows why.
 */
export function PasswordPrompt(props: PasswordPromptProps) {
  // Mounted only while open: a password never outlives the dialog it was typed into.
  return props.open ? <PasswordPromptDialog {...props} /> : null;
}

type PasswordPromptProps = React.PropsWithChildren<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onSubmit: (password: string) => Promise<void>;
  onCancel: () => void;
}>;

function PasswordPromptDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  danger,
  onSubmit,
  onCancel,
  children,
}: PasswordPromptProps) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(password);
    } catch (err) {
      setPassword("");
      setError(err instanceof Error ? err.message : "That did not work. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => (busy ? undefined : onCancel())}
      dismissible={!busy}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} loading={busy} disabled={!password} onClick={() => void submit()}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="mt-4">
        <label className="block text-ui text-muted">
          Your dashboard password
          <Input
            className="mt-1.5"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
          />
        </label>
        {children}
        {/* Enter in either field submits. */}
        <button type="submit" hidden aria-hidden tabIndex={-1} />
        {error ? (
          <p className="mt-2 text-ui text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
