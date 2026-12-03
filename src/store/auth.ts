import { create } from "zustand";
import { ApiError, apiRequest } from "@/services/http";
import { getToken, setToken } from "@/services/session";
import { disconnectSocket } from "@/services/socket";

export interface AdminUser {
  id: string;
  email: string;
  name: string | null;
  twoFactorEnabled?: boolean;
}

interface Session {
  token: string;
  user: AdminUser;
}

/** The password was right; with two-step sign-in on, a code is still owed. */
type LoginResponse = Session | { twoFactorRequired: true; challenge: string };

export type LoginResult =
  | { ok: true }
  /** Ask for the 6-digit code, then call `loginWithCode(challenge, code)`. */
  | { ok: false; challenge: string }
  | { ok: false; error: string };

export type CodeResult =
  | { ok: true }
  /** `expired`: the five minutes ran out — back to the password. */
  | { ok: false; error: string; expired: boolean };

interface AuthState {
  user: AdminUser | null;
  /** False until the stored token has been validated against `GET /admin/auth/me`. */
  bootstrapped: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<LoginResult>;
  /** The second step, for an account with two-step sign-in on. */
  loginWithCode: (challenge: string, code: string) => Promise<CodeResult>;
  /** Swaps in the new session a password change hands back. */
  adoptSession: (session: Session) => void;
  setUser: (patch: Partial<AdminUser>) => void;
  logout: () => void;
  /** Called by the 401 handler — drops the session without hitting the network. */
  clearSession: () => void;
  bootstrap: () => Promise<void>;
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  bootstrapped: false,
  error: null,

  login: async (email, password) => {
    try {
      const res = await apiRequest<LoginResponse>("/admin/auth/login", {
        method: "POST",
        body: { email: email.trim(), password },
        auth: false,
      });
      if ("twoFactorRequired" in res) {
        set({ error: null });
        return { ok: false, challenge: res.challenge };
      }
      setToken(res.token);
      set({ user: res.user, error: null, bootstrapped: true });
      return { ok: true };
    } catch (e) {
      const message = friendlyAuthError(e);
      set({ error: message });
      return { ok: false, error: message };
    }
  },

  loginWithCode: async (challenge, code) => {
    try {
      const res = await apiRequest<Session>("/admin/auth/login/2fa", {
        method: "POST",
        body: { challenge, code: code.trim() },
        auth: false,
      });
      setToken(res.token);
      set({ user: res.user, error: null, bootstrapped: true });
      return { ok: true };
    } catch (e) {
      // 401 here means the challenge itself is no longer good, not the code.
      const expired = e instanceof ApiError && e.status === 401;
      const error =
        e instanceof ApiError && e.status !== 0 && e.message
          ? e.message
          : "Can't reach the server. Check your connection and try again.";
      return { ok: false, error, expired };
    }
  },

  adoptSession: ({ token, user }) => {
    setToken(token);
    // The server dropped every open connection; the next screen reconnects with the new token.
    disconnectSocket();
    set({ user: { ...get().user, ...user }, error: null });
  },

  setUser: (patch) => {
    const user = get().user;
    if (user) set({ user: { ...user, ...patch } });
  },

  logout: () => {
    setToken(null);
    disconnectSocket();
    set({ user: null, error: null, bootstrapped: true });
  },

  clearSession: () => {
    if (!getToken() && !get().user) return;
    setToken(null);
    disconnectSocket();
    set({ user: null, bootstrapped: true });
  },

  bootstrap: async () => {
    const token = getToken();
    if (!token) {
      set({ user: null, bootstrapped: true });
      return;
    }
    try {
      const user = await apiRequest<AdminUser>("/admin/auth/me", { method: "GET" });
      set({ user, bootstrapped: true });
    } catch (e) {
      // An expired/invalid token is the normal case here; a network error means
      // the API is down — either way there's no usable session to restore.
      if (e instanceof ApiError && e.status === 401) setToken(null);
      set({ user: null, bootstrapped: true });
    }
  },
}));

function friendlyAuthError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 0) return "Can't reach the server. Is the API running?";
    if (e.status === 401) return "Incorrect email or password.";
    if (e.status === 400) return e.message || "Email and password are required.";
    if (e.status === 429) return e.message || "Too many attempts. Wait a few minutes and try again.";
    return e.message || "Sign-in failed. Please try again.";
  }
  return "Sign-in failed. Please try again.";
}
